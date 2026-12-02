// Reuse a prior full manufacturer scan; do not fetch any websites or grant sale authority.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const expectedSchema='novapharm.connective.catalogue-wide-release-readiness.v1';
const nonempty=v=>typeof v==='string'&&v.trim().length>0;
const counts=rows=>rows.reduce((o,r)=>(o[r.disposition]=(o[r.disposition]??0)+1,o),{});
function index(rows,id,label){
  assert(Array.isArray(rows)&&rows.length===395,label+' must contain exactly 395 rows');
  const m=new Map();
  for(const row of rows){
    const key=row[id];
    assert(typeof key==='string'&&/^[0-9]{13}$/.test(key)&&!m.has(key),label+' duplicate or malformed GTIN');
    m.set(key,row);
  }
  return m;
}
function labelSignals(record){
  const candidates=(record.manufacturerCandidates??[]).filter(c=>!c.error&&nonempty(c.url));
  const best=candidates.map(c=>{
    const warning=c.warnings??'';
    const warningLooksLikeNavigation=/More Less|Vitamins & Health Food Supplements|Medicines & Treatments/i.test(warning);
    const warningLooksLikeMarketing=/promotes the development|helps to prevent dehydration|customer reviews|subscribe and save/i.test(warning);
    const keys=['ingredients','directions','nutritionCandidate','responsibleBusinessCandidate'];
    const observed=Object.fromEntries(keys.map(k=>[k,nonempty(c[k])]));
    observed.warningCandidate=nonempty(warning)&&!warningLooksLikeNavigation&&!warningLooksLikeMarketing;
    return {url:c.url,gtinMentioned:c.gtinMentioned===true,fields:observed,
      fieldCount:Object.values(observed).filter(Boolean).length,
      warningNeedsHumanReview:nonempty(warning)&&!observed.warningCandidate};
  }).sort((a,b)=>b.fieldCount-a.fieldCount||Number(b.gtinMentioned)-Number(a.gtinMentioned));
  return best[0]??null;
}
export function reconcileArchivedBulk(source,readiness,manifest,catalogue,archive){
  assert(source?.schema==='novapharm-connective-source-references-v1','Source register wrong schema');
  assert(readiness?.schema===expectedSchema,'Reviewed catalogue wrong schema');
  assert(manifest?.schema==='novapharm.retail-owner-release.v1'&&manifest.approval==='granted','Manifest not authorised');
  assert(archive?.schema==='novapharm.connective.bulk-evidence-review.v1'&&archive.status==='READ_ONLY_NOT_PAYMENT_APPROVAL','Missing read-only evidence');
  const sources=index(source.products,'ean','supplier');
  const reviewed=index(readiness.records,'gtin','reviewed');
  const historic=index(archive.records,'gtin','archive');
  const approved=new Set(manifest.approvedGtins);
  assert(approved.size>=73&&approved.size<=385&&approved.size===manifest.approvedGtins.length,'Expected a bounded, unique reviewed non-medicinal release');
  assert(Array.isArray(catalogue)&&catalogue.length===approved.size,'Public catalogue count mismatch');
  assert([...approved].every(g=>sources.has(g)),'Unknown approved product');
  assert(catalogue.every(p=>approved.has(p.ean)&&p.publicListingApproved===true&&p.identityConfirmed===true&&p.imageRightsConfirmed===true),'Approved public catalogue mismatch');
  assert([...historic.values()].filter(p=>p.publicationApproved).every(p=>approved.has(p.gtin)),'Prior approval must never be revoked');
  const rows=[];
  for(const p of source.products){
    const r=reviewed.get(p.ean),h=historic.get(p.ean);
    assert(r&&h&&r.name===p.name&&r.brand===p.brand&&r.pack===p.pack,'Exact supplier identity mismatch: '+p.ean);
    assert(h.name===p.name&&h.brand===p.brand&&h.pack===p.pack,'Archived supplier identity drift: '+p.ean);
    const regulated=p.classificationReview==='medicine_class_review',listed=approved.has(p.ean);
    assert(!regulated||!listed,'Regulated hold cannot be approved for retail');
    const best=labelSignals(h);
    const missing=[];
    let disposition;
    if(regulated)disposition='REGULATORY_HOLD';
    else if(listed)disposition='ALREADY_CATALOGUE_APPROVED';
    else {
      disposition=h.review==='MANUFACTURER_LABEL_CANDIDATE_REVIEW'?'PARTIAL_LABEL_CANDIDATE':'MANUFACTURER_SOURCE_FOLLOWUP';
      if(!best?.fields.ingredients)missing.push('manufacturer_ingredients');
      if(!best?.fields.directions)missing.push('manufacturer_directions');
      if(!best?.fields.warningCandidate)missing.push('verified_product_warning');
      if(!best?.fields.responsibleBusinessCandidate)missing.push('labelled_responsible_business');
      missing.push('exact_current_UK_pack_label','confirmed_UK_classification_and_VAT','final_image_and_publication_evidence','payment_admission_and_live_checkout');
      if(!best?.gtinMentioned)missing.push('independent_exact_GTIN_link');
    }
    rows.push({gtin:p.ean,brand:p.brand,name:p.name,pack:p.pack,disposition,
      manufacturerFamilyUrl:r.officialProductFamilyUrl??null,
      supplierUrl:r.supplierReference??null,
      priorReview:h.review,
      labelSignals:!regulated&&!listed?best:null,
      missing,
      currentUKPackVerified:listed?null:false,
      paymentAdmittedByThisReview:false});
  }
  const summary=counts(rows);
  const remainingConsumerReviews=385-approved.size;
  assert(rows.length===395&&summary.ALREADY_CATALOGUE_APPROVED===approved.size&&summary.REGULATORY_HOLD===10&&
    (summary.PARTIAL_LABEL_CANDIDATE??0)+(summary.MANUFACTURER_SOURCE_FOLLOWUP??0)===remainingConsumerReviews,'Unexpected release totals');
  return {schema:'novapharm.connective.reused-evidence-bulk-delta.v1',
    basis:`archived 2026-11-30 manufacturer scan; current GitHub source and ${approved.size}-GTIN manifest`,
    status:'TRIAGE_ONLY_NO_NEW_PRODUCT_OR_PAYMENT_APPROVAL',
    reusedScanRunId:46467959631,
    total:395,summary,remainingConsumerReviews,
    noWebsiteRefetch:true,awsLedgerChecked:false,
    rows};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(resolve(process.argv[1])).href){
  const priorFlag=process.argv.indexOf('--prior'),outFlag=process.argv.indexOf('--out');
  assert(priorFlag>=0&&outFlag>=0&&process.argv[priorFlag+1]&&process.argv[outFlag+1],
    'Usage: node scripts/reconcile-connective-archived-delta.mjs --prior scan.json --out delta.json');
  const load=p=>JSON.parse(readFileSync(p,'utf8'));
  const report=reconcileArchivedBulk(load('src/content/connective-source-references.json'),
    load('docs/retail/connective-395-release-readiness-20261129.json'),
    load('config/retail/approved-connective-checkout-release-20261126.json'),
    load('src/content/approved-consumer-catalogue.json'),load(process.argv[priorFlag+1]));
  const path=resolve(process.argv[outFlag+1]);mkdirSync(dirname(path),{recursive:true});
  writeFileSync(path,JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({total:report.total,summary:report.summary,remaining:report.remainingConsumerReviews,
    websiteRefetch:false,customerPaymentOfferAdmitted:false}));
}
