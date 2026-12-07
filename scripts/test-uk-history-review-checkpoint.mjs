import test from "node:test";
import assert from "node:assert/strict";
import {buildHistoryInventory,UK_HISTORY_SOURCES} from "../src/core/uk-historical-source-inventory.mjs";
import {advanceHistoryReviewCheckpoint} from "../src/core/uk-history-review-checkpoint.mjs";
const sourceId="nhsbsa.epd",packageName=UK_HISTORY_SOURCES.find(x=>x.sourceId===sourceId).packageName;
const id=n=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const row=(n,name,extra={})=>({id:id(n),name,format:"CSV",state:"active",url:"https://example.invalid/"+n,...extra});
const at=n=>"2026-12-"+String(n).padStart(2,"0")+"T00:00:00.000Z";
const snap=(n,resources)=>buildHistoryInventory(sourceId,{success:true,result:{name:packageName,resources}},{checkedAt:at(n),metadataSha256:"a".repeat(64)});
test("initial backfill creates a persistent review event for every resource including unclassified and quality-held",()=>{
 const c=advanceHistoryReviewCheckpoint(null,snap(7,[row(1,"Aug 2026"),row(2,"Sep 2026"),row(3,"undated")]));
 assert.equal(c.newEventCount,3);assert.equal(c.pending.length,3);
 assert.deepEqual(c.pending.map(x=>x.classification),["dated-candidate","quality-hold","unclassified"]);
 assert.ok(c.pending.every(x=>!x.canIngest&&!x.canPublish));assert.equal(c.canPublish,false);
});
test("unchanged poll retains unresolved work, including JSON disk roundtrip",()=>{
 const rows=[row(1,"Aug 2026")],p=advanceHistoryReviewCheckpoint(null,snap(7,rows));
 const c=advanceHistoryReviewCheckpoint(JSON.parse(JSON.stringify(p)),snap(8,rows));
 assert.equal(c.newEventCount,0);assert.deepEqual(c.pending,p.pending);
});
test("revision and missing events accumulate rather than overwrite existing review",()=>{
 const p=advanceHistoryReviewCheckpoint(null,snap(7,[row(1,"Aug 2026"),row(2,"Jul 2026")]));
 const c=advanceHistoryReviewCheckpoint(p,snap(8,[row(1,"Aug 2026",{sha256:"b".repeat(64)}),row(3,"Sep 2026")]));
 assert.equal(c.newEventCount,3);assert.equal(c.pending.length,5);
 assert.deepEqual(c.pending.slice(2).map(x=>x.action),["changed-resource-review","new-resource-review","missing-resource-review"]);
 assert.equal(new Set(c.pending.map(x=>x.eventId)).size,5);
});
test("reappearing resources never erase possible withdrawal history",()=>{
 const p=advanceHistoryReviewCheckpoint(null,snap(7,[row(1,"Aug 2026"),row(2,"Jul 2026")]));
 const c=advanceHistoryReviewCheckpoint(p,snap(8,[row(1,"Aug 2026")]));
 const d=advanceHistoryReviewCheckpoint(c,snap(9,[row(1,"Aug 2026"),row(2,"Jul 2026")]));
 assert.equal(d.newEventCount,1);assert.deepEqual(d.pending.slice(-2).map(x=>x.action),["missing-resource-review","new-resource-review"]);
});
test("reject changed event identity, premature publication, duplicate or rollback",()=>{
 const rows=[row(1,"Aug 2026")],p=advanceHistoryReviewCheckpoint(null,snap(7,rows)),c=snap(8,rows);
 assert.throws(()=>advanceHistoryReviewCheckpoint({...p,pending:[{...p.pending[0],period:"2026-07"}]},c));
 assert.throws(()=>advanceHistoryReviewCheckpoint({...p,pending:[{...p.pending[0],canPublish:true}]},c));
 assert.throws(()=>advanceHistoryReviewCheckpoint({...p,pending:[p.pending[0],p.pending[0]]},c));
 assert.throws(()=>advanceHistoryReviewCheckpoint({...p,canIngest:true},c));
 assert.throws(()=>advanceHistoryReviewCheckpoint(p,p.snapshot));
});
