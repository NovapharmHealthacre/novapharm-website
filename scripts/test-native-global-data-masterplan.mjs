import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url));
test("native bundled global planning register matches canonical bytes",()=>{
 const base=read("docs/intelligence/global-data-masterplan-20261202.json");
 assert.deepEqual(read("native/novapharm-intelligence-ios/App/GlobalDataMasterplan.json"),base);
 assert.deepEqual(read("native/novapharm-intelligence-android/app/src/main/assets/global-data-masterplan.json"),base);
 const f=JSON.parse(base);assert.equal(f.markets.length,250);assert.equal(f.sources.length,160);assert.equal(f.domains.length,30);
 assert.equal(f.productionAccepted,false);assert.ok(f.sources.every(s=>s.admission==="not-admitted"));
});

test("native Atlas local directory copies are canonical reference metadata, not analytical admission",()=>{
 const base=read("apps/portal/data/atlas-geographic-directory.json");
 assert.deepEqual(read("native/novapharm-intelligence-ios/App/AtlasGeographicDirectory.json"),base);
 assert.deepEqual(read("native/novapharm-intelligence-android/app/src/main/assets/atlas-geographic-directory.json"),base);
 const d=JSON.parse(base); assert.equal(d.cities.length,18); assert.equal(d.facilities.length,3);
 assert.equal(new Set(d.cities.map(c=>c.id)).size,d.cities.length);
 assert.equal(new Set(d.facilities.map(f=>f.id)).size,d.facilities.length);
 for(const f of d.facilities){assert.ok(d.cities.some(c=>c.id===f.city));assert.equal(new URL(f.source).protocol,"https:");assert.ok(Number.isFinite(f.lat)&&Math.abs(f.lat)<=90&&Number.isFinite(f.lon)&&Math.abs(f.lon)<=180);}
 const ios=read("native/novapharm-intelligence-ios/App/AtlasV3View.swift").toString();
 const android=read("native/novapharm-intelligence-android/app/src/main/java/com/novapharm/intelligence/research/NovaAtlasV3Screen.kt").toString();
 for(const source of [ios,android]){assert.match(source,/Select an institution/);assert.match(source,/institution analytics not admitted/);assert.match(source,/facilityID = ""/);assert.doesNotMatch(source,/navigator\.geolocation|requestLocationUpdates|requestLocation\(/);}
 assert.match(ios,/institutions.first\(where: \{ \$0.id == facilityID \}\)/);
 assert.match(android,/institutions\(\).firstOrNull \{ it.optString\("id"\) == facilityID \}/);
});
