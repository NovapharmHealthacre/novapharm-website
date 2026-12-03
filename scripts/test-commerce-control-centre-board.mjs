import assert from "node:assert/strict";
import { readBoardCommerceEvidence } from "../src/core/commerce-control-centre-board.mjs";
const now = "2026-12-03T06:00:00Z";
const board = {accessType:"board",accessScopes:["board"],userId:"synthetic-board"};
const admin = {accessType:"admin",accessScopes:["admin"],userId:"synthetic-admin"};
let reads=0;
const reader=async()=>{reads++;return {catalogue:{observedAt:now,complete:true,totals:{nutraxin:19,connective:395,esco:373}}};};
const tests = [
 ["board allowed",async()=>{const r=await readBoardCommerceEvidence("executive.command-centre",board,reader,now);assert.equal(r.sources.catalogue.status,"fresh");assert.equal(r.productionAuthorized,false);}],
 ["admin allowed",async()=>{const r=await readBoardCommerceEvidence("executive.command-centre",admin,reader,now);assert.equal(r.sources.catalogue.status,"fresh");}],
 ["customer denied before read",async()=>{const n=reads;await assert.rejects(readBoardCommerceEvidence("executive.command-centre",{...board,accessType:"customer",accessScopes:["customer","board"]},reader,now),{statusCode:403});assert.equal(reads,n);}],
 ["employee denied before read",async()=>{const n=reads;await assert.rejects(readBoardCommerceEvidence("executive.command-centre",{...board,accessType:"employee",accessScopes:["employee"]},reader,now),{statusCode:403});assert.equal(reads,n);}],
 ["missing identity denied",async()=>{await assert.rejects(readBoardCommerceEvidence("executive.command-centre",{...board,userId:""},reader,now),{statusCode:403});}],
 ["scope mismatch denied",async()=>{await assert.rejects(readBoardCommerceEvidence("executive.command-centre",{...board,accessScopes:["admin"]},reader,now),{statusCode:403});}],
 ["other module denied",async()=>{await assert.rejects(readBoardCommerceEvidence("customer.orders",board,reader,now),{statusCode:403});}],
 ["provider error redacted",async()=>{const r=await readBoardCommerceEvidence("executive.command-centre",board,async()=>{throw Error("private-provider-detail");},now);assert.equal(r.coverage,null);assert.equal(r.completeEvidence,false);assert.ok(!JSON.stringify(r).includes("private-provider-detail"));}],
 ["missing provider fails closed",async()=>{const r=await readBoardCommerceEvidence("executive.command-centre",board,undefined,now);assert.equal(r.financialReconciled,null);assert.equal(r.productionAuthorized,false);}]
];
for(const [name,fn] of tests){try{await fn();}catch(e){throw Error(name+": "+e.message);}}
console.log("Board evidence boundary tests passed:",tests.length);
