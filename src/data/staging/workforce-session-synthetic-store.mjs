import {DatabaseSync} from "node:sqlite";
import {isAbsolute,resolve,relative} from "node:path";
import {tmpdir} from "node:os";
const HASH=/^[a-f0-9]{64}$/;
const validHash=x=>typeof x==="string"&&HASH.test(x);
const validRecord=r=>r&&validHash(r.family)&&Number.isSafeInteger(r.issuedAt)&&Number.isSafeInteger(r.idleUntil)&&Number.isSafeInteger(r.absoluteUntil)&&r.issuedAt<r.idleUntil&&r.idleUntil<=r.absoluteUntil&&r.revoked===false;
// Offline reference adapter only. The caller must use a synthetic temp directory.
// No production path, network connection, AWS client, or SQL Server migration is included.
export function openSyntheticWorkforceSessionStore(filename,{syntheticOnly=false}={}){
  const rel=typeof filename==="string"?relative(resolve(tmpdir()),resolve(filename)):"";
  if(syntheticOnly!==true||typeof filename!=="string"||!isAbsolute(filename)||!rel||rel.startsWith("..")||!/^np-workforce-fixture-[A-Za-z0-9_-]+[\\/]sessions\.sqlite$/.test(rel))throw new TypeError("Synthetic temporary fixture path required");
  const db=new DatabaseSync(filename);
  db.exec("PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL; PRAGMA synchronous=FULL;");
  db.exec(`CREATE TABLE IF NOT EXISTS exchange_ledger (digest TEXT PRIMARY KEY, retain_until INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS session_family (digest TEXT PRIMARY KEY, absolute_until INTEGER NOT NULL, revoked INTEGER NOT NULL DEFAULT 0 CHECK(revoked IN (0,1)));
CREATE TABLE IF NOT EXISTS session_handle (digest TEXT PRIMARY KEY, family TEXT NOT NULL REFERENCES session_family(digest), active INTEGER NOT NULL CHECK(active IN (0,1)), payload TEXT NOT NULL);
CREATE UNIQUE INDEX IF NOT EXISTS one_active_handle ON session_handle(family) WHERE active=1;`);
  function atomic(f){db.exec("BEGIN IMMEDIATE");try{const result=f();if(result!==true){db.exec("ROLLBACK");return false;}db.exec("COMMIT");return true;}catch(e){try{db.exec("ROLLBACK");}catch{}throw e;}}
  function readRow(k){return db.prepare("SELECT h.payload,h.family,f.revoked,f.absolute_until FROM session_handle h JOIN session_family f ON f.digest=h.family WHERE h.digest=? AND h.active=1 AND f.revoked=0").get(k);}
  return Object.freeze({
    async consumeAndInsert(exchange,key,r,retainUntil){
      if(!validHash(exchange)||!validHash(key)||!validRecord(r)||!Number.isSafeInteger(retainUntil)||retainUntil<=r.issuedAt)return false;
      return atomic(()=>{
        if(db.prepare("SELECT 1 FROM exchange_ledger WHERE digest=?").get(exchange)||db.prepare("SELECT 1 FROM session_family WHERE digest=?").get(r.family)||db.prepare("SELECT 1 FROM session_handle WHERE digest=?").get(key))return false;
        db.prepare("INSERT INTO exchange_ledger VALUES (?,?)").run(exchange,retainUntil);
        db.prepare("INSERT INTO session_family VALUES (?,?,0)").run(r.family,r.absoluteUntil);
        db.prepare("INSERT INTO session_handle VALUES (?,?,1,?)").run(key,r.family,JSON.stringify(r));return true;
      });
    },
    async read(key){if(!validHash(key))return null;const row=readRow(key);return row?JSON.parse(row.payload):null;},
    async rotate(key,old,next,r,now){
      if(!validHash(key)||!validHash(next)||!validRecord(old)||!validRecord(r)||!Number.isSafeInteger(now)||r.family!==old.family||r.issuedAt!==old.issuedAt||r.role!==old.role||r.approvalVersion!==old.approvalVersion||JSON.stringify(r.binding)!==JSON.stringify(old.binding)||r.absoluteUntil>old.absoluteUntil||r.idleUntil<=now)return false;
      return atomic(()=>{
        const row=readRow(key);
        if(!row||row.payload!==JSON.stringify(old)||now>=old.idleUntil||now>=old.absoluteUntil||db.prepare("SELECT 1 FROM session_handle WHERE digest=?").get(next))return false;
        db.prepare("UPDATE session_handle SET active=0 WHERE digest=?").run(key);
        db.prepare("UPDATE session_family SET absolute_until=? WHERE digest=?").run(r.absoluteUntil,r.family);
        db.prepare("INSERT INTO session_handle VALUES (?,?,1,?)").run(next,r.family,JSON.stringify(r));return true;
      });
    },
    async revokeFamilyByHandle(key){
      if(!validHash(key))return false;
      return atomic(()=>{
        const row=db.prepare("SELECT family FROM session_handle WHERE digest=?").get(key);
        if(!row)return false;
        db.prepare("UPDATE session_family SET revoked=1 WHERE digest=?").run(row.family);
        db.prepare("UPDATE session_handle SET active=0 WHERE family=?").run(row.family);return true;
      });
    },
    close(){db.close();}
  });
}
