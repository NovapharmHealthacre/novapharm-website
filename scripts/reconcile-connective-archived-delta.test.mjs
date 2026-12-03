import test from 'node:test';
import assert from 'node:assert/strict';
import {reconcileArchivedBulk} from './reconcile-connective-archived-delta.mjs';

function fixture(){
 const products=Array.from({length:395},(_,i)=>({
  ean:String(i).padStart(13,'0'),brand:'TEST',name:'P'+i,pack:'30 tablets',
  classificationReview:i>=385?'medicine_class_review':'routine_class_review'
 }));
 const ids=products.slice(0,73).map(p=>p.ean);
 const source={schema:'novapharm-connective-source-references-v1',products};
 const readiness={schema:'novapharm.connective.catalogue-wide-release-readiness.v1',
  records:products.map(p=>({gtin:p.ean,name:p.name,brand:p.brand,pack:p.pack,
   officialProductFamilyUrl:'https://example.test/'+p.ean,supplierReference:'https://example.test/product/'+p.ean}))};
 const manifest={schema:'novapharm.retail-owner-release.v1',approval:'granted',approvedGtins:ids};
 const catalogue=products.slice(0,73).map(p=>({ean:p.ean,publicListingApproved:true,
   identityConfirmed:true,imageRightsConfirmed:true}));
 const archive={schema:'novapharm.connective.bulk-evidence-review.v1',
  status:'READ_ONLY_NOT_PAYMENT_APPROVAL',
  records:products.map((p,i)=>({gtin:p.ean,brand:p.brand,name:p.name,pack:p.pack,
   publicationApproved:i<71,
   review:i<71?'EXISTING_MANIFEST_APPROVAL':
    i>=385?'REGULATED_HOLD':i<136?'MANUFACTURER_LABEL_CANDIDATE_REVIEW':'MANUFACTURER_LINK_REVIEW',
   manufacturerCandidates:i>=73&&i<136?[{url:'https://example.test/label',
    gtinMentioned:true,ingredients:'Aqua',directions:'Apply as directed',
    warnings:'Avoid contact with eyes'}]:[]}))};
 return {source,readiness,manifest,catalogue,archive};
}
test('bulk delta consumes all 395, excludes two newly approved and never admits checkout',()=>{
 const f=fixture(),r=reconcileArchivedBulk(...Object.values(f));
 assert.deepEqual(r.summary,{ALREADY_CATALOGUE_APPROVED:73,PARTIAL_LABEL_CANDIDATE:63,
  MANUFACTURER_SOURCE_FOLLOWUP:249,REGULATORY_HOLD:10});
 assert.equal(r.remainingConsumerReviews,312);
 assert.equal(r.rows.filter(p=>p.paymentAdmittedByThisReview).length,0);
 assert.equal(r.noWebsiteRefetch,true);
 assert(r.rows[73].missing.includes('exact_current_UK_pack_label'));
 assert.equal(r.rows[385].disposition,'REGULATORY_HOLD');
});
test('archived approvals, identities and regulatory holds fail closed',()=>{
 const f=fixture();
 f.archive.records[10].gtin='9999999999999';
 assert.throws(()=>reconcileArchivedBulk(...Object.values(f)),/identity|duplicate|Unknown|mismatch|Prior approval must never be revoked/);
 const g=fixture();g.source.products[0].classificationReview='medicine_class_review';
 assert.throws(()=>reconcileArchivedBulk(...Object.values(g)),/Regulated/);
});
test('navigation and marketing warnings do not qualify as label evidence',()=>{
 const f=fixture();f.archive.records[73].manufacturerCandidates[0].warnings='Vitamins & Health Food Supplements More Less';
 const r=reconcileArchivedBulk(...Object.values(f));
 assert.equal(r.rows[73].labelSignals.fields.warningCandidate,false);
 assert(r.rows[73].missing.includes('verified_product_warning'));
});

test('bulk evidence progressively tracks 79 approved products without revisiting 395 manufacturer sites',()=>{
  const f=fixture();
  const six=f.source.products.slice(73,79);
  for(const p of six){f.manifest.approvedGtins.push(p.ean);f.catalogue.push({ean:p.ean,publicListingApproved:true,identityConfirmed:true,imageRightsConfirmed:true});}
  const r=reconcileArchivedBulk(...Object.values(f));
  assert.equal(r.summary.ALREADY_CATALOGUE_APPROVED,79);
  assert.equal(r.summary.PARTIAL_LABEL_CANDIDATE,57);
  assert.equal(r.remainingConsumerReviews,306);
  assert.equal(r.summary.REGULATORY_HOLD,10);
  assert.equal(r.rows.filter(p=>p.paymentAdmittedByThisReview).length,0);
});
