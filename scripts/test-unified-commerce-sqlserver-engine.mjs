import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { randomBytes, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { setTimeout as delay } from "node:timers/promises";
import sql from "mssql";
import { createUnifiedCommerceReviewLedger } from "../src/core/unified-commerce-review-ledger.mjs";

// Synthetic CI only. No external credentials, target database or production imports.
assert.equal(process.env.GITHUB_ACTIONS, "true");
assert.equal(process.env.RUNNER_ENVIRONMENT, "github-hosted");
const name = "np-commerce-sql-" + randomUUID();
const image = "mcr.microsoft.com/mssql/server:2022-CU27-GDR1-ubuntu-22.04@sha256:cf8f0ab2ebe61feec2eed2629061a07d247f791c2a8ddda74a4ac9f06a291718";
const adminPassword = "Np9!" + randomBytes(24).toString("hex");
const runtimePassword = "Np8!" + randomBytes(24).toString("hex");
const database = "np_commerce_ci";
let master, admin, runtime, port, started = false, now = 1796200000000, failAudit = false;
function docker(args, extraEnv = {}) {
  const result = spawnSync("docker", args, {encoding:"utf8",timeout:180000,env:{...process.env,...extraEnv}});
  if (result.status !== 0) throw Error("Disposable SQL container command failed: " + args[0]);
  return result.stdout.trim();
}
const config = (user,password,db) => ({server:"127.0.0.1",port,user,password,database:db,
  connectionTimeout:3000,requestTimeout:10000,options:{encrypt:true,trustServerCertificate:true,abortTransactionOnError:true}});
async function connect(user,password,db) {
  const pool = new sql.ConnectionPool(config(user,password,db));
  try { return await pool.connect(); } catch (e) { await pool.close(); throw e; }
}
function statement(tx, query, params) {
  const req = new sql.Request(tx);
  let index = 0;
  const bound = query.replace(/\?/g, () => {
    const key = "p" + index;
    req.input(key, sql.NVarChar(4000), params[index++]);
    return "@" + key;
  });
  assert.equal(index,params.length);
  return req.query(bound);
}
function ledger() {
  return createUnifiedCommerceReviewLedger({clock:()=>now,transaction:async work=>{
    const tx = new sql.Transaction(runtime);
    await tx.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);
    try {
      const result = await work({
        one:async(q,p)=>(await statement(tx,q,p)).recordset?.[0],
        run:async(q,p)=>{
          if(failAudit && q.startsWith("INSERT INTO commerce_review_intent_audit_candidates")) throw Error("synthetic audit failure");
          return {changes:(await statement(tx,q,p)).rowsAffected[0]};
        }
      });
      await tx.commit();
      return result;
    } catch(e) {
      try { await tx.rollback(); } catch { /* SQL Server may already have rolled back */ }
      throw e;
    }
  }});
}
const customer={customerId:"CUS_TEST-0001",status:"active",channel:"business",emailVerified:true,businessApproved:true,accessScopes:["customer"]};
const sku="NUT-UK-VD3-T120";
const authority={customer,basket:{idempotencyKey:"17cce49f-f6b7-452f-8f69-ed448075add0",lines:[{sku,quantity:2}]},
  offers:[{sku,collection:"nutraxin",customerId:customer.customerId,productClass:"consumer",entitled:true,rightsVerified:true,saleStatus:"approved",
    allowedChannels:["business","personal"],market:"GB",minQuantity:1,maxQuantity:10,currency:"GBP",unitPriceMinor:1250,priceApproved:true,
    availableToPromiseVerified:true,availableQuantity:30,fulfilmentVerified:true,revision:"nut-1",expiresAt:now+600000}],
  release:{productionAccepted:true,quoteRequestsEnabled:true,bindingOrdersEnabled:true,regulatedSalesApproved:false,taxVerified:true,fulfilmentVerified:true,
    paymentsVerified:true,inventoryReservationVerified:true,revision:"release-1"}};
try {
  docker(["run","--rm","-d","--name",name,"--publish","127.0.0.1::1433","--memory","4g","--cpus","2",
    "--env","ACCEPT_EULA=Y","--env","MSSQL_PID=Express","--env","MSSQL_SA_PASSWORD",image],{MSSQL_SA_PASSWORD:adminPassword});
  started=true;
  const mapping=docker(["port",name,"1433/tcp"]);
  assert.match(mapping,/^127\.0\.0\.1:\d+$/);
  port=Number(mapping.split(":")[1]);
  for(let i=0;i<30;i++){
    try{master=await connect("sa",adminPassword,"master");break;}catch{await delay(2000);}
  }
  assert.ok(master,"Disposable SQL Server did not start");
  assert.match((await master.request().query("SELECT CAST(SERVERPROPERTY('Edition') AS nvarchar(128)) AS edition")).recordset[0].edition,/Express/i);
  await master.request().query("CREATE DATABASE "+database);
  await master.request().query("CREATE LOGIN np_commerce_ci_runtime WITH PASSWORD='"+runtimePassword+"'");
  admin=await connect("sa",adminPassword,database);
  const schema=await readFile(new URL("../database/candidates/unified-commerce-review-ledger.azure.sql",import.meta.url),"utf8");
  for(let i=0;i<2;i++)for(const batch of schema.split(/^\s*GO\s*$/gim).filter(b=>b.trim()))await admin.request().batch(batch);
  await admin.request().batch("CREATE USER np_commerce_ci_runtime FOR LOGIN np_commerce_ci_runtime; GRANT SELECT,INSERT ON dbo.commerce_review_intent_candidates TO np_commerce_ci_runtime; GRANT UPDATE ON dbo.commerce_review_intent_candidates(intent_id) TO np_commerce_ci_runtime; GRANT SELECT,INSERT ON dbo.commerce_review_intent_audit_candidates TO np_commerce_ci_runtime;");
  runtime=await connect("np_commerce_ci_runtime",runtimePassword,database);
  await assert.rejects(runtime.request().query("CREATE TABLE dbo.forbidden(id int)"),/permission|denied/i);
  let l=ledger();
  assert.equal((await l.recordIntent(authority)).state,"blocked");
  const review=await l.saveReview(authority);
  assert.equal(review.state,"review_persisted");
  assert.equal(review.expiresAt,now+300000);
  now+=500;
  assert.equal((await l.saveReview(authority)).expiresAt,review.expiresAt);
  failAudit=true;
  assert.equal((await l.recordIntent(authority)).reason,"intent_persistence_unconfirmed");
  assert.equal((await runtime.request().query("SELECT intent_id FROM dbo.commerce_review_intent_candidates")).recordset[0].intent_id,null);
  failAudit=false;
  const committed=await l.recordIntent(authority);
  assert.equal(committed.state,"non_binding_intent_recorded");
  assert.equal(committed.replayed,false);
  await runtime.close();runtime=null;
  runtime=await connect("np_commerce_ci_runtime",runtimePassword,database);
  l=ledger();
  assert.deepEqual(await l.recordIntent(authority),{...committed,replayed:true});
  const changed={...authority,offers:[{...authority.offers[0],unitPriceMinor:2000}]};
  assert.equal((await l.recordIntent(changed)).state,"blocked");
  const other={...authority,customer:{...customer,customerId:"CUS_TEST-9999"},offers:authority.offers.map(o=>({...o,customerId:"CUS_TEST-9999"}))};
  assert.equal((await l.recordIntent(other)).state,"blocked");
  now=review.expiresAt;
  assert.equal((await l.recordIntent(authority)).state,"blocked");
  assert.equal((await runtime.request().query("SELECT COUNT(*) AS n FROM dbo.commerce_review_intent_audit_candidates")).recordset[0].n,1);
  assert.equal((await runtime.request().query("SELECT COUNT(*) AS n FROM dbo.commerce_review_intent_candidates")).recordset[0].n,1);
  await assert.rejects(runtime.request().query("DELETE FROM dbo.commerce_review_intent_audit_candidates"),/permission|denied/i);
  await assert.rejects(runtime.request().query("UPDATE dbo.commerce_review_intent_candidates SET fingerprint=REPLICATE('0',64)"),/permission|denied/i);
  for(const k of ["bindingOrderCreated","paymentStarted","stockReserved","invoiceCreated"])assert.equal(committed[k],false);
  // Concurrent callers use separate SERIALIZABLE transactions on the same pool.
  // SQL Server may choose a deadlock victim: a blocked response is not a success.
  // Replaying after the race must recover one immutable non-binding intent.
  const concurrent = {...authority,basket:{...authority.basket,idempotencyKey:randomUUID()},
    offers:authority.offers.map(o=>({...o,expiresAt:now+600000}))};
  const reviews=await Promise.all([ledger().saveReview(concurrent),ledger().saveReview(concurrent)]);
  assert.ok(reviews.some(x=>x.state==="review_persisted"),"At least one concurrent review must persist");
  for(const x of reviews)assert.ok(x.state==="review_persisted"||(x.state==="blocked"&&x.reason==="review_persistence_unconfirmed"));
  const saved=await ledger().saveReview(concurrent);
  assert.equal(saved.state,"review_persisted");
  assert.equal(saved.replayed,true);
  const intents=await Promise.all([ledger().recordIntent(concurrent),ledger().recordIntent(concurrent)]);
  assert.ok(intents.some(x=>x.state==="non_binding_intent_recorded"),"At least one concurrent intent must commit");
  const replay=await ledger().recordIntent(concurrent);
  assert.equal(replay.state,"non_binding_intent_recorded");
  assert.equal(replay.replayed,true);
  for(const x of intents){
    assert.ok(x.state==="non_binding_intent_recorded"||(x.state==="blocked"&&x.reason==="intent_persistence_unconfirmed"));
    if(x.state==="non_binding_intent_recorded")assert.equal(x.intentId,replay.intentId);
  }
  assert.equal(intents.filter(x=>x.state==="non_binding_intent_recorded"&&!x.replayed).length,1);
  assert.equal((await runtime.request().query("SELECT COUNT(*) AS n FROM dbo.commerce_review_intent_audit_candidates")).recordset[0].n,2);
  assert.equal((await runtime.request().query("SELECT COUNT(*) AS n FROM dbo.commerce_review_intent_candidates")).recordset[0].n,2);
  for(const k of ["bindingOrderCreated","paymentStarted","stockReserved","invoiceCreated"])assert.equal(replay[k],false);
  console.log("Concurrent review and intent contention, unique durable commit and replay passed (synthetic only).");
  console.log("SQL Express candidate schema, transaction rollback, reconnect replay, expiry, tenant/authority and DML restrictions passed (synthetic only).");
}finally{
  for(const p of [runtime,admin,master])if(p)await p.close().catch(()=>{});
  if(started)docker(["rm","-f",name]);
}
