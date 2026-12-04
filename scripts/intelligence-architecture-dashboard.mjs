import { readFileSync } from 'node:fs';
import {readReleaseSnapshot,monitoredReleaseNumbers} from './intelligence-architecture-live.mjs';
import {readMilestoneRegisters,buildMilestoneReport} from './intelligence-architecture-milestone-report.mjs';
if (process.argv.includes('--milestone-json')) {
 const {canonical,historical}=readMilestoneRegisters();
 const offline=buildMilestoneReport(canonical,historical);
 const snapshot=process.argv.includes('--live')
   ? await readReleaseSnapshot(monitoredReleaseNumbers(offline.rows.map(row=>({relatedPrs:row.releases.map(x=>x.number)})),[1506,1509,1511,1523,1524,1525]))
   : {rows:[]};
 console.log(JSON.stringify(buildMilestoneReport(canonical,historical,snapshot),null,2));
} else {
const r = JSON.parse(readFileSync(new URL('../docs/intelligence/unified-architecture-register-v1.json', import.meta.url), 'utf8'));
const esc = (v) => String(v).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const count = s => r.milestones.filter(m => m.state === s).length;
const groups = [...new Set(r.milestones.map(m => m.workstream))];
const packages = new Map(r.workPackages.map(w=>[w.workstream,w]));
console.log('<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>NovaPharm Intelligence control centre</title><style>body{font:16px system-ui;max-width:1100px;margin:auto;padding:24px;color:#16161a}h1{letter-spacing:-1px}table{border-collapse:collapse;width:100%}td,th{padding:9px;text-align:left;border-bottom:1px solid #ddd}meter{width:100%}summary{cursor:pointer;padding:12px}a{color:#2546d8}small{color:#555}</style><h1>NovaPharm Intelligence | Engineering control centre</h1><p>Repository snapshot only. Source candidate is not CI, deployment or production acceptance.</p><p>19 architecture sections · 120 milestones · 22 canonical workspaces · 5 ML · 28 consulting · 6 science · 250 geography · 51 therapy · 8 layers</p><p>Source candidates: '+count('source-candidate')+' / '+r.milestones.length+' | Unreconciled: '+count('unreconciled')+' | Production accepted: 0</p><meter min="0" max="'+r.milestones.length+'" value="'+count('source-candidate')+'"></meter><p><a href="https://github.com/NovapharmHealthacre/novapharm-website/issues/1491">Open master remediation tracker</a></p>');
for (const group of groups) { const rows=r.milestones.filter(m=>m.workstream===group); const pack=packages.get(group); console.log('<details><summary>'+esc(group)+' — '+rows.filter(m=>m.state==='source-candidate').length+' / '+rows.length+' source candidates</summary><p><a href="https://github.com/NovapharmHealthacre/novapharm-website/issues/'+Number(pack.issue)+'">Work package #'+Number(pack.issue)+'</a> — parallel source checks, no production acceptance</p><table><thead><tr><th>ID</th><th>Milestone</th><th>State</th><th>Related PRs (not acceptance)</th></tr></thead><tbody>'+rows.map(m=>'<tr><td>'+esc(m.id)+'</td><td>'+esc(m.title)+'</td><td>'+esc(m.state)+'</td><td>'+m.relatedPrs.map(n=>'<a href="https://github.com/NovapharmHealthacre/novapharm-website/pull/'+Number(n)+'">#'+Number(n)+'</a>').join(' ')+'</td></tr>').join('')+'</tbody></table></details>'); }
if (process.argv.includes('--live')) {
 const snapshot=await readReleaseSnapshot(monitoredReleaseNumbers(r.milestones));
 console.log('<h2>GitHub release evidence</h2><p>Observed '+esc(snapshot.observedAt)+'; Workflow results are head observations only, not proof of tested merge base, required-check completeness or production approval. Unknown or partial evidence cannot pass a gate.</p>');
 if(snapshot.error)console.log('<p>'+esc(snapshot.error)+'</p>');
 console.log('<table><thead><tr><th>PR</th><th>Head</th><th>Observed base</th><th>Evidence</th><th>Passed</th><th>Failed</th><th>Active</th><th>Other</th></tr></thead><tbody>'+snapshot.rows.map(x=>'<tr><td><a href="https://github.com/NovapharmHealthacre/novapharm-website/pull/'+x.number+'">#'+x.number+'</a></td><td>'+esc(x.head?.slice(0,8)??'—')+'</td><td>'+esc(x.base?.slice(0,8)??'—')+'</td><td>'+esc(x.state+(x.partial?' (partial)':''))+'</td><td>'+esc(x.passed??'—')+'</td><td>'+esc(x.failed??'—')+'</td><td>'+esc(x.running??'—')+'</td><td>'+esc(x.other??'—')+'</td></tr>').join('')+'</tbody></table>');
}
console.log('<h2>Canonical modules</h2><p>'+r.modules.map(esc).join(' · ')+'</p><h2>Technology decisions</h2><p>Foundation: '+r.technology.foundation.map(esc).join(' · ')+'</p><p>Conditional: '+r.technology.conditional.map(esc).join(' · ')+'</p><small>Baseline '+esc(r.baseline)+'; regenerate after reviewed source updates. Optional --live reads public GitHub metadata on demand. No automatic polling, permissions or automatic changes.</small></html>');
}
