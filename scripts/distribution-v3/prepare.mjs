import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync,existsSync,copyFileSync} from 'node:fs';
import {resolve,join,dirname} from 'node:path';
import {createHash} from 'node:crypto';
import {fileURLToPath} from 'node:url';
import postcss from 'postcss';
const base=dirname(fileURLToPath(import.meta.url)), root=process.cwd();
const output=resolve(process.argv[2]||''); assert.ok(process.argv[2] && !output.startsWith(root+'/') && output!==root,'Use a private output folder outside the repository');
const read=n=>readFileSync(join(base,n),'utf8'); const hash=x=>createHash('sha256').update(x).digest('hex');
const canonical=readFileSync(join(process.argv[3]||root,'distribution/index.html'),'utf8');
const main=canonical.match(/<main\b[^>]*>[\s\S]*?<\/main>/gi); assert.equal(main?.length,1,'Generated Distribution shell changed');
assert.match(canonical,/<header\b/i); assert.match(canonical,/<footer\b/i);
const sheet=postcss.parse(read('original.css'));
sheet.walkRules(r=>{if(r.parent?.type==='atrule'&&/keyframes$/i.test(r.parent.name))return;r.selectors=r.selectors.map(s=>{s=s.trim();if(/^(?::root|html|body)$/.test(s))return '.distribution-v3';return '.distribution-v3 '+s;});});
const css=sheet.toString()+'\n.distribution-v3 img[data-v3-held]{background:#ddd7d3}.distribution-v3 .assetnote{max-width:90%}.distribution-v3 .flat .atlaslabel{fill:#0b0b0e}.distribution-v3 .notice[data-v3-regulatory]{margin:24px auto;max-width:1400px}.distribution-v3 .v3-preview-hold{padding:16px;text-align:center;background:#f8eff1;color:#5d2630;font-size:14px;}\n';
let fragment=read('body.html');const manifest=JSON.parse(read('media-register.json'));for(const slot of manifest.slots.filter(x=>x.firstParty)){const p=slot.source.replace('https://novapharmhealthcare.com/','');assert.ok(existsSync(p),'Missing first-party asset '+p);}
const folder=join(output,'assets/distribution-v3'); mkdirSync(folder,{recursive:true});mkdirSync(join(output,'distribution'),{recursive:true});
const placeholder='<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="700" viewBox="0 0 1200 700"><rect width="1200" height="700" fill="#382d30"/><text x="600" y="350" text-anchor="middle" font-family="sans-serif" font-size="24" fill="white">Photograph held for reuse clearance</text></svg>';
copyFileSync(join(base,'natural-earth-landcover.jpg'),join(folder,'natural-earth-landcover.jpg'));writeFileSync(join(folder,'v3.css'),css);writeFileSync(join(folder,'v3.js'),read('preview.js'));
let html=canonical.replace(main[0],main[0].match(/^<main\b[^>]*>/i)[0]+'<div class="distribution-v3" data-distribution-v3="candidate"><p class="v3-preview-hold">Distribution V3 staging review · representative stock substitutes · simulations only · not authorised for publication</p>'+fragment+'</div></main>');
html=html.replace(/<\/head>/i,'<link rel="stylesheet" href="/assets/distribution-v3/v3.css?v='+hash(css).slice(0,16)+'"></head>');html=html.replace(/<\/body>/i,'<script defer src="/assets/distribution-v3/v3.js?v='+hash(read('preview.js')).slice(0,16)+'"></script></body>');
// No CSP relaxation, no changes to other pages, no new external scripts.
writeFileSync(join(output,'distribution/index.html'),html);
writeFileSync(join(output,'receipt.json'),JSON.stringify({state:'PRIVATE_CANDIDATE_NOT_PUBLISHABLE',sourceSha256:manifest.originalSha256,htmlSha256:hash(html),cssSha256:hash(css),jsSha256:hash(read('preview.js')),photoPlacements:manifest.slots.length,uniqueSources:new Set(manifest.slots.map(x=>x.key)).size,substitutedExternalSources:new Set(manifest.slots.filter(x=>!x.firstParty).map(x=>x.key)).size,deliveryManifestSha256:hash(read('delivery-register.json')),landcoverSha256:hash(readFileSync(join(base,'natural-earth-landcover.jpg'))),unresolved:['independent raster, photo and Natural Earth source review','independent visual review','exact-head CI','owner exact-artifact approval','protected publisher integration']},null,2)+'\n');
console.log('Private V3 candidate generated:',output);
