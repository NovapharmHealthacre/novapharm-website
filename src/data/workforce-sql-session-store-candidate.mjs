// Source-only adapter. No connection, credentials, schema migration or route activation.
// Provider must supply atomic transaction(work) with parameterised one/run,
// and hold the same SQL Server transaction throughout each callback.
const hex = x => typeof x === "string" && /^[a-f0-9]{64}$/.test(x);
const time = x => Number.isSafeInteger(x) && x >= 0;
const role = x => ["NovaPharm.Admin","NovaPharm.Board","NovaPharm.Employee"].includes(x);
const record = r => r && hex(r.family) && Array.isArray(r.binding) && r.binding.length===5 &&
  r.binding.every(v=>typeof v==="string"&&v.length>0&&v.length<=512) && role(r.role) &&
  typeof r.approvalVersion==="string" && r.approvalVersion.length>0 && r.approvalVersion.length<=256 &&
  time(r.issuedAt) && time(r.idleUntil) && time(r.absoluteUntil) && r.issuedAt<r.idleUntil &&
  r.idleUntil<=r.absoluteUntil && r.absoluteUntil-r.issuedAt<=28800 && r.revoked===false;
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
export function createWorkforceSqlSessionStoreCandidate({provider}={}) {
  if(typeof provider?.transaction!=="function")throw new TypeError("Trusted SQL transaction provider required");
  async function atomic(work) {
    return provider.transaction(async tx=>{
      const lock=await tx.one("DECLARE @rc int; EXEC @rc = sys.sp_getapplock @Resource=N'np-workforce-session-candidate-v1', @LockMode='Exclusive', @LockOwner='Transaction', @LockTimeout=5000; SELECT @rc AS result;",[]);
      if(!Number.isInteger(lock?.result)||lock.result<0)throw new Error("Session store transaction lock unavailable");
      return work(tx);
    });
  }
  async function changed(tx,sql,params){
    const r=await tx.run(sql,params);if(r?.changes!==1)throw new Error("Session store unexpected affected-row count");
  }
  const readRow=(tx,k)=>tx.one("SELECT h.payload, h.family FROM dbo.workforce_session_handle h JOIN dbo.workforce_session_family f ON f.digest=h.family WHERE h.digest=? AND h.active=1 AND f.revoked=0",[k]);
  const parse=row=>{if(!row)return null;const r=JSON.parse(row.payload);return record(r)&&r.family===row.family?r:null;};
  return Object.freeze({
    async consumeAndInsert(exchange,key,r,retainUntil){
      if(!hex(exchange)||!hex(key)||!record(r)||!time(retainUntil)||retainUntil<=r.issuedAt)return false;
      return atomic(async tx=>{
        if(await tx.one("SELECT digest FROM dbo.workforce_exchange_ledger WHERE digest=?",[exchange])||
           await tx.one("SELECT digest FROM dbo.workforce_session_family WHERE digest=?",[r.family])||
           await tx.one("SELECT digest FROM dbo.workforce_session_handle WHERE digest=?",[key]))return false;
        await changed(tx,"INSERT INTO dbo.workforce_exchange_ledger(digest,retain_until) VALUES(?,?)",[exchange,retainUntil]);
        await changed(tx,"INSERT INTO dbo.workforce_session_family(digest,absolute_until,revoked) VALUES(?,?,0)",[r.family,r.absoluteUntil]);
        await changed(tx,"INSERT INTO dbo.workforce_session_handle(digest,family,active,payload) VALUES(?,?,1,?)",[key,r.family,JSON.stringify(r)]);
        return true;
      });
    },
    async read(key){if(!hex(key))return null;return atomic(async tx=>parse(await readRow(tx,key)));},
    async rotate(key,old,next,r,now){
      if(!hex(key)||!hex(next)||!record(old)||!record(r)||!time(now)||r.family!==old.family||
         r.issuedAt!==old.issuedAt||r.role!==old.role||r.approvalVersion!==old.approvalVersion||
         !same(r.binding,old.binding)||r.absoluteUntil>old.absoluteUntil||r.idleUntil<=now)return false;
      return atomic(async tx=>{
        const current=parse(await readRow(tx,key));
        if(!current||!same(current,old)||now>=old.idleUntil||now>=old.absoluteUntil||
           await tx.one("SELECT digest FROM dbo.workforce_session_handle WHERE digest=?",[next]))return false;
        await changed(tx,"UPDATE dbo.workforce_session_handle SET active=0 WHERE digest=? AND active=1",[key]);
        await changed(tx,"UPDATE dbo.workforce_session_family SET absolute_until=? WHERE digest=? AND revoked=0",[r.absoluteUntil,r.family]);
        await changed(tx,"INSERT INTO dbo.workforce_session_handle(digest,family,active,payload) VALUES(?,?,1,?)",[next,r.family,JSON.stringify(r)]);
        return true;
      });
    },
    async revokeFamilyByHandle(key){
      if(!hex(key))return false;
      return atomic(async tx=>{
        const row=await tx.one("SELECT family FROM dbo.workforce_session_handle WHERE digest=?",[key]);if(!row)return false;
        await changed(tx,"UPDATE dbo.workforce_session_family SET revoked=1 WHERE digest=?",[row.family]);
        await tx.run("UPDATE dbo.workforce_session_handle SET active=0 WHERE family=? AND active=1",[row.family]);
        return true;
      });
    }
  });
}
