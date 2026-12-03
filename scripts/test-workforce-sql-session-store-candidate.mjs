import assert from "node:assert/strict";
import {spawnSync} from "node:child_process";
import {randomBytes,randomUUID} from "node:crypto";
import {readFile} from "node:fs/promises";
import {setTimeout as delay} from "node:timers/promises";
import sql from "mssql";
import {createWorkforceSqlSessionStoreCandidate as make} from "../src/data/workforce-sql-session-store-candidate.mjs";
assert.equal(process.env.GITHUB_ACTIONS,"true");assert.equal(process.env.RUNNER_ENVIRONMENT,"github-hosted");
const name="np-workforce-sql-"+randomUUID(),pwd="Np9!"+randomBytes(24).toString("hex"),rpwd="Np8!"+randomBytes(24).toString("hex");
const image="mcr.microsoft.com/mssql/server:2022-CU27-GDR1-ubuntu-22.04@sha256:cf8f0ab2ebe61feec2eed2629061a07d247f791c2a8ddda74a4ac9f06a291718";
function docker(args,env={}){const r=spawnSync("docker",args,{encoding:"utf8",timeout:180000,env:{...process.env,...env}});if(r.status!==0)throw Error("Disposable Docker command failed");return r.stdout.trim();}
let admin,pool,pool2,port;
const cfg=(user,password,database)=>({server:"127.0.0.1",port,user,password,database,connectionTimeout:3000,requestTimeout:15000,options:{encrypt:true,trustServerCertificate:true}});
function provider(p){return {async transaction(work){const t=new sql.Transaction(p);await t.begin(sql.ISOLATION_LEVEL.SERIALIZABLE);const q=async(source,params)=>{let i=0;const req=new sql.Request(t);params.forEach((v,n)=>req.input("p"+n,v));return req.query(source.replace(/\?/g,()=>"@p"+i++));};try{const result=await work({one:async(s,a)=>(await q(s,a)).recordset?.[0]??null,run:async(s,a)=>({changes:(await q(s,a)).rowsAffected.reduce((a,b)=>a+b,0)})});await t.commit();return result;}catch(e){try{await t.rollback();}catch{}throw e;}}};}
const h=c=>c.repeat(64),row={family:h("a"),binding:["tenant","object","issuer","subject","provider"],role:"NovaPharm.Admin",approvalVersion:"v1",issuedAt:100,idleUntil:200,absoluteUntil:400,revoked:false};
try{
 docker(["run","--rm","-d","--name",name,"--publish","127.0.0.1::1433","--memory","4g","--cpus","2","--env","ACCEPT_EULA=Y","--env","MSSQL_PID=Express","--env","MSSQL_SA_PASSWORD",image],{MSSQL_SA_PASSWORD:pwd});
 const mapping=docker(["port",name,"1433/tcp"]);assert.match(mapping,/^127\.0\.0\.1:\d+$/);port=Number(mapping.split(":")[1]);
 for(let i=0;i<30;i++){try{admin=await new sql.ConnectionPool(cfg("sa",pwd,"master")).connect();break;}catch{await delay(2000);}}
 assert.ok(admin);
 await admin.request().query("CREATE DATABASE np_workforce_ci; CREATE LOGIN np_workforce_ci_runtime WITH PASSWORD='"+rpwd+"'");
 await admin.request().query("USE np_workforce_ci; "+await readFile("deployment/aws/workforce-session-schema-candidate.sql","utf8"));
 await admin.request().query("USE np_workforce_ci; CREATE USER np_workforce_ci_runtime FOR LOGIN np_workforce_ci_runtime; GRANT SELECT, INSERT ON dbo.workforce_exchange_ledger TO np_workforce_ci_runtime; GRANT SELECT, INSERT, UPDATE ON dbo.workforce_session_family TO np_workforce_ci_runtime; GRANT SELECT, INSERT, UPDATE ON dbo.workforce_session_handle TO np_workforce_ci_runtime;");
 pool=await new sql.ConnectionPool(cfg("np_workforce_ci_runtime",rpwd,"np_workforce_ci")).connect();
 pool2=await new sql.ConnectionPool(cfg("np_workforce_ci_runtime",rpwd,"np_workforce_ci")).connect();
 const a=make({provider:provider(pool)}),b=make({provider:provider(pool2)});
 assert.deepEqual((await Promise.all([a.consumeAndInsert(h("b"),h("c"),row,500),b.consumeAndInsert(h("b"),h("c"),row,500)])).sort(),[false,true]);
 assert.deepEqual(await b.read(h("c")),row);
 const next={...row,idleUntil:250};
 const rotated=await Promise.all([a.rotate(h("c"),row,h("d"),next,150),b.rotate(h("c"),row,h("e"),next,150)]);
 assert.equal(rotated.filter(Boolean).length,1);assert.equal(await a.read(h("c")),null);
 const winner=rotated[0]?h("d"):h("e");assert.deepEqual(await b.read(winner),next);
 await pool2.close();pool2=await new sql.ConnectionPool(cfg("np_workforce_ci_runtime",rpwd,"np_workforce_ci")).connect();
 const reopened=make({provider:provider(pool2)});assert.deepEqual(await reopened.read(winner),next);
 assert.equal(await a.revokeFamilyByHandle(h("c")),true);assert.equal(await reopened.read(winner),null);
 assert.equal(await reopened.consumeAndInsert(h("b"),h("f"),{...row,family:h("1")},500),false);
 await assert.rejects(pool.request().query("CREATE TABLE dbo.denied_ddl(id int)"));
 const {verifyComposedRuntime}=await import("./workforce-runtime-composition-fixture.mjs");
 await verifyComposedRuntime(provider(pool),provider(pool2));
 console.log("Disposable SQL candidate replay, cross-connection rotation, reopening, revocation and DDL denial passed");
}finally{for(const p of [pool,pool2,admin])if(p)await p.close().catch(()=>{});try{docker(["rm","-f",name]);}catch{}}
