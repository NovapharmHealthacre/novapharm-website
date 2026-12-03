import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const read=p=>JSON.parse(readFileSync(p,'utf8'));
const assert=(ok,msg)=>{if(!ok)throw Error(msg)};
const host='https://novapharmhealthcare.com';
export function evaluate(reg, gtins, labels, retail, sitemap){
 const owner=reg.ownerOperatingReference;
 assert(owner&&owner.confirmedOn==='2026-12-03'&&owner.targetPacks===912&&owner.ownerDeclaredUnitsPerSku===1000&&owner.ownerDeclaredTotalUnits===19000,'owner baseline mismatch');
 assert(owner.inventoryBasis==='owner_declaration_not_independent_count','owner stock not independently counted');
 assert(owner.dispatchWorkingDays.min===1&&owner.dispatchWorkingDays.max===2&&owner.standardDeliveryPence===449,'owner delivery baseline mismatch');
 assert(owner.paidAds===false&&owner.emailsAuthorized===false&&owner.bundles===false&&owner.discounts==='existing_approved_only','owner commercial scope mismatch');
 assert(owner.reviewDocumentsReceived===false&&owner.printedOperatorAddress===null&&owner.designatedReviewer===null&&owner.productEvidenceBasis==='website_or_catalogue_only','review evidence not supplied');
 assert(owner.marketAcceptance.GB===false&&owner.marketAcceptance.NI===false,'owner attestation cannot establish jurisdiction acceptance');
 const expected=new Map(gtins.products.map(p=>[p.sku,p]));
 assert(gtins.products.length===19&&expected.size===19,'expected exactly 19 unique source SKUs');
 assert(reg.products.length===19&&new Set(reg.products.map(p=>p.sku)).size===19,'19 unique evidence rows required');
 assert(new Set(reg.products.map(p=>p.gtin)).size===19,'duplicate GTIN');
 const labelMap=new Map(labels.products.map(p=>[p.sku,p])),retailMap=new Map(retail.products.map(p=>[p.sku,p]));
 assert(labelMap.size===19&&retailMap.size===19,'catalogue coverage mismatch');
 const canonical=new Set([...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map(m=>m[1]));
 const rows=reg.products.map(p=>{
  const g=expected.get(p.sku),l=labelMap.get(p.sku),r=retailMap.get(p.sku);
  assert(g&&l&&r&&p.gtin===g.gtin13&&p.slug===g.slug&&p.slug===l.slug&&p.slug===r.slug&&p.pack===g.pack,'exact identity mismatch: '+p.sku);
  assert(/^[0-9]{13}$/.test(p.gtin),'invalid GTIN');
  const sum=[...p.gtin.slice(0,12)].reduce((a,n,i)=>a+Number(n)*(i%2?3:1),0);
  assert((10-sum%10)%10===Number(p.gtin[12]),'GTIN checksum failed');
  assert(p.review==='hold'&&p.exactPackEvidence===null&&p.reviewerAcceptance===null&&p.commercialPromotionAccepted===false,'this evidence-only snapshot cannot grant acceptance');
  assert(p.ownerReviewAttested===true&&p.ownerEvidenceResponse==='website_or_catalogue_only'&&p.marketAcceptance.GB===false&&p.marketAcceptance.NI===false,'owner declaration cannot grant product market acceptance');
  assert(typeof p.primaryGap==='string'&&p.primaryGap.trim().length>0,'missing evidence gap');
  const u=host+'/products/nutraxin/'+p.slug+'/';
  assert(canonical.has(u),'canonical absent from source sitemap: '+p.sku);
  const url=new URL(u);url.searchParams.set('utm_source','linkedin');url.searchParams.set('utm_medium','organic_social');url.searchParams.set('utm_campaign','project_912');url.searchParams.set('utm_content',p.sku.toLowerCase());
  return {sku:p.sku,gtin:p.gtin,name:p.name,pack:p.pack,evidence:p.review,gap:p.primaryGap,canonical:u,sourceSitemap:true,merchantIssue:p.merchantIssue,productPricePence:r.retail_price_pence,plannedPacks:48,ownerDeclaredUnits:owner.ownerDeclaredUnitsPerSku,ownerReviewAttested:p.ownerReviewAttested,marketAcceptance:p.marketAcceptance,promotionAccepted:false,preparedLinkNotForDistribution:url.href};
 });
 for(const slug of ['', 'magnesium/','vitamin-c/','vitamin-d/','multivitamins/','collagen/'])assert(canonical.has(host+'/products/nutraxin/'+slug),'missing category '+slug);
 assert(reg.paidAds===false&&reg.targetPacks===912,'programme boundary mismatch');
 return {asOf:reg.asOf,ownerOperatingReference:owner,rows,sourceDiscoveryRoutes:25,fullyAccepted:0,promotionAccepted:0,merchantIssues:rows.filter(p=>p.merchantIssue).length,programmeTarget:912,requiredPacksPerDay:912/reg.daysRemaining,publicationAuthorized:false,liveIndexingVerified:false};
}
export function run(){return evaluate(read('docs/products/project-912-regulatory-growth-register.json'),read('assets/data/nutraxin-gtin-uk.json'),read('docs/products/nutraxin-label-review-20261111.json'),read('assets/data/nutraxin-retail-catalogue.json'),readFileSync('sitemap.xml','utf8'))}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)console.log(JSON.stringify(run(),null,2));
