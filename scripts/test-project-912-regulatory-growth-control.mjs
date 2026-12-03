import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {evaluate,run} from './project-912-regulatory-growth-control.mjs';
const read=p=>JSON.parse(readFileSync(p,'utf8'));
function inputs(){return [read('docs/products/project-912-regulatory-growth-register.json'),read('assets/data/nutraxin-gtin-uk.json'),read('docs/products/nutraxin-label-review-20261111.json'),read('assets/data/nutraxin-retail-catalogue.json'),readFileSync('sitemap.xml','utf8')]}
test('19 exact identities, 25 discovery routes, no implied approval',()=>{const x=run();assert.equal(x.rows.length,19);assert.equal(x.sourceDiscoveryRoutes,25);assert.equal(x.fullyAccepted,0);assert.equal(x.publicationAuthorized,false);assert.equal(x.merchantIssues,2);assert.equal(x.rows.reduce((a,p)=>a+p.plannedPacks,0),912);assert.equal(new Set(x.rows.map(p=>p.preparedLinkNotForDistribution)).size,19)});
test('duplicate evidence row rejected',()=>{const a=inputs();a[0].products[1]=a[0].products[0];assert.throws(()=>evaluate(...a),/unique/)});
test('wrong GTIN rejected',()=>{const a=inputs();a[0].products[0].gtin='0000000000000';assert.throws(()=>evaluate(...a),/identity/)});
test('fabricated approval rejected',()=>{const a=inputs();a[0].products[0].review='accepted';assert.throws(()=>evaluate(...a),/cannot grant/)});
test('promotion bypass rejected',()=>{const a=inputs();a[0].products[0].commercialPromotionAccepted=true;assert.throws(()=>evaluate(...a),/cannot grant/)});
test('missing sitemap route rejected',()=>{const a=inputs();a[4]=a[4].replace('<loc>https://novapharmhealthcare.com/products/nutraxin/'+a[0].products[0].slug+'/</loc>','');assert.throws(()=>evaluate(...a),/canonical absent/)});
