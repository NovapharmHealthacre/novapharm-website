/** Independent withdrawal audit; active-offer SEO checks are not applicable to a discontinued range. */
import {fileURLToPath} from "node:url";
import {mkdirSync,writeFileSync} from "node:fs";
import {dirname,resolve} from "node:path";
import {verifyWithdrawal} from "./lib/verify-nutraxin-withdrawal.mjs";
const root=fileURLToPath(new URL("../",import.meta.url));
const live=process.argv.includes("--live");
const report={kind:"independent-nutraxin-withdrawal",activeOfferChecks:"not_applicable_withdrawn",sourceCommit:process.env.GITHUB_SHA||null,generatedAt:new Date().toISOString(),...await verifyWithdrawal(root,{live}),limits:["Source mode does not establish production deployment.","Google account processing and indexing are separate from this site audit."]};
if(process.env.NUTRAXIN_AUDIT_REPORT){
 const file=resolve(process.env.NUTRAXIN_AUDIT_REPORT);
 mkdirSync(dirname(file),{recursive:true});writeFileSync(file,JSON.stringify(report,null,2)+"\n");
}
console.log(JSON.stringify(report,null,2));
