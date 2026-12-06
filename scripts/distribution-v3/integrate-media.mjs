import assert from 'node:assert/strict';
import {readFileSync as read,writeFileSync as write,mkdirSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {parseFragment,serialize} from 'parse5';
import sharp from 'sharp';
const out=process.argv[2];assert.ok(out);
const dir='scripts/distribution-v3',file=n=>join(dir,n), hash=b=>createHash('sha256').update(b).digest('hex');
const json=p=>JSON.parse(read(p,'utf8'));const put=(p,o)=>write(p,JSON.stringify(o,null,2)+'\n');
const original=json(file('media-register.json')),stock=json('creative-assets/image-asset-register.json').assets;
const owner=json('creative-assets/asset-register.json').assets;
const warehouse='assets/media/about/novapharm-warehouse-original.jpg';
const ownerRecord=owner.find(x=>x.path===warehouse);assert.match(ownerRecord?.licence||'',/approved.*corporate use, including Distribution hero/i);
const logo='assets/brand/novapharm-distribution-logo.svg';
assert.equal(hash(read(logo)),'28bf14552ad480c4e1fd62c23c8ef22af924826f5238d27d2b8cdc05ebc618c3','Official Distribution master changed; review before proceeding');
// These are substitutes, not the original third-party scenes. All come from existing
// exact-byte corporate stock records. Never relabel a delivery vehicle as a port or cold room.
const mapping={'photo-03':'hospital-supply-logistics','photo-04':'hospital-supply-logistics','photo-05':'hospital-supply-logistics','photo-06':'hospital-supply-logistics','photo-07':'respiratory-manufacturing','photo-08':'hospital-supply-logistics','photo-09':'hospital-supply-logistics','photo-10':'cardiovascular-quality-control','photo-11':'licensed-generics-packaging','photo-12':'oncology-vial-handling','photo-13':'licensed-generics-packaging','photo-14':'specialty-pharmacy-handling','photo-15':'oral-liquid-formulation','photo-16':'metabolic-laboratory-analysis'};
const selections=new Map();for(const [key,id] of Object.entries(mapping)){
 const r=stock.find(x=>x.id===id);assert.ok(r);assert.match(r.permittedUse,/Commercial corporate website use and responsive crops under the Pexels licence/i);assert.equal(r.reviewStatus,'rendered-and-brand-reviewed');
 const d=r.responsiveDerivatives?.jpg960||r.derivatives.jpg;assert.match(d.path,/^assets\/media\/products\/[a-z0-9-]+\.jpg$/);assert.equal(hash(read(d.path)),d.sha256,`Stock bytes changed: ${id}`);
 selections.set(key,{id,path:d.path,sha256:d.sha256,sourcePage:r.sourcePage,creator:r.creator,licence:r.permittedUse,alt:r.altText,claimBoundary:r.claimBoundary,sourceRecord:'creative-assets/image-asset-register.json#'+id,disposition:'existing-corporate-stock-substitute',independentVisualReview:'pending'});
}
const ast=parseFragment(read(file('body.html'),'utf8'));const walk=(n,f)=>{f(n);for(const c of n.childNodes||[])walk(c,f)};const get=(n,k)=>n.attrs?.find(a=>a.name===k)?.value;const set=(n,k,v)=>{n.attrs??=[];let a=n.attrs.find(a=>a.name===k);if(a)a.value=v;else n.attrs.push({name:k,value:v})};const del=(n,k)=>{n.attrs=n.attrs.filter(a=>a.name!==k)};const content=(n,s)=>{n.childNodes=[{nodeName:'#text',value:s,parentNode:n}]};
let matched=0,credits=0;const used=[];
walk(ast,n=>{if(n.tagName!=='img')return;const k=get(n,'data-v3-media');if(!selections.has(k))return;const r=selections.get(k);set(n,'src','/'+r.path);set(n,'alt',r.alt);del(n,'data-v3-held');set(n,'data-credit',r.creator+' / Pexels');set(n,'data-v3-replacement','true');matched++;used.push(k);
 let parent=n.parentNode;let credit;while(parent&&parent!==ast&&!credit){walk(parent,q=>{if(!credit&&q.tagName==='small'&&get(q,'data-v3-credit')==='true')credit=q});if(!credit)parent=parent.parentNode;}
 assert.ok(credit,'Credit node missing: '+k);content(credit,'Representative substitute · '+r.creator+' / Pexels · not NovaPharm premises or a qualified service');credits++;
});assert.equal(matched,18);assert.equal(credits,18);
const raster=join(out,'raster.tif');const m=await sharp(raster).metadata();assert.ok(m.width>=1800&&m.height>=900&&Math.abs(m.width/m.height-2)<0.01,'Expected full-world 2:1 plate carrée raster');
// The V3 Natural Earth coordinates use a 900×390 affine world transform.
// Keep raster and vector bounds aligned; SVG explicitly scales the raster to the same bounds.
const rasterPath=file('natural-earth-landcover.jpg');await sharp(raster).resize(1800,900,{fit:'fill'}).jpeg({quality:78,mozjpeg:true}).toFile(rasterPath);assert.ok(read(rasterPath).length<800000);
let mapImage=0,sat=0,flat=0;walk(ast,n=>{if(n.tagName==='image'&&get(n,'data-v3-map')==='true'){set(n,'href','/assets/distribution-v3/natural-earth-landcover.jpg');del(n,'opacity');mapImage++}if(get(n,'id')==='sat'){del(n,'disabled');content(n,'Land cover');sat++}if(get(n,'id')==='atlas10svg'){set(n,'aria-label','Natural Earth satellite-derived land cover and generalized country boundaries');flat++}});assert.equal(mapImage,1);assert.equal(sat,1);assert.equal(flat,1);
let body=serialize(ast);body=body.replace(/176 selectable regions ·[^<]+/,'176 selectable regions · Natural Earth 1:110m boundaries / 1:50m satellite-derived land cover (not live imagery)');
body=body.replace('NASA Blue Marble','Natural Earth');assert.ok(!body.includes('held.svg'));assert.ok(!body.includes('pending rights review'));
// Add the division logo, which the original isolated candidate omitted from the hero.
const hero='<div class="in">';assert.equal(body.split(hero).length,2);body=body.replace(hero,hero+'<div class="v3-brand-lockup"><img src="/'+logo+'" alt="NovaPharm Distribution" data-v3-media="photo-01"></div>');
// Where the original photographs were materially different (port, warehouse interior, refrigerated room, etc.),
// make the substitutions explicit in the candidate. No service, temperature or facility is certified by a photo.
body=body.replace('</section>','</section>\n<p class="v3-media-disclosure">Editorial photographs include existing licensed stock substitutes; they do not depict confirmed NovaPharm facilities, contracted routes, products, or temperature-qualified services.</p>');
write(file('body.html'),body.trimEnd()+'\n');
const css=read(file('original.css'),'utf8');write(file('original.css'),css.trimEnd()+'\n.v3-brand-lockup{display:inline-block;background:#fff;padding:12px 20px;margin-bottom:24px;max-width:min(420px,80vw)} .v3-brand-lockup img{width:100%;height:auto} .v3-media-disclosure{padding:16px var(--pad);font-size:13px;background:#f8f7f3}\n');
const map=json(file('map-source-receipt.json'));assert.equal(map.regions,176);assert.equal(map.release,'v5.1.2');
const landcover={source:'https://naturalearth.s3.amazonaws.com/50m_raster/NE1_50M_LC_SR.zip',publisherPage:'https://www.naturalearthdata.com/downloads/50m-raster-data/50m-natural-earth-1/',terms:'https://www.naturalearthdata.com/about/terms-of-use/',licence:'Natural Earth public-domain raster data',sourceArchiveSha256:hash(read(join(out,'natural-earth-raster.zip'))),sourceTiffSha256:hash(read(raster)),deliverySha256:hash(read(rasterPath)),width:1800,height:900,sourceWidth:m.width,sourceHeight:m.height,description:'Satellite-derived land cover and shaded relief; not real-time satellite imagery',independentReview:'pending'};
map.satellite='replaced-with-natural-earth-land-cover';map.raster=landcover;put(file('map-source-receipt.json'),map);
const slots=original.slots.map(s=>({...s,delivery:s.firstParty?{path:s.slot===1?logo:warehouse,sha256:hash(read(s.slot===1?logo:warehouse)),disposition:'existing-owner-approved-distribution-asset',independentVisualReview:'pending'}:selections.get(s.key)}));assert.equal(slots.length,20);assert.ok(slots.every(s=>s.delivery));
put(file('delivery-register.json'),{schema:'novapharm.distribution-v3.delivery.v1',originalSha256:original.originalSha256,slots,landcover,independentRightsReview:'pending',independentVisualReview:'pending',productionAuthority:false});
console.log('20 placements accounted for (18 stock substitutes, two existing owner assets); independent review pending.');
