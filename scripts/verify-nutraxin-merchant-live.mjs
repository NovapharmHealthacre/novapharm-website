/** Verify the withdrawn commercial source, staged artifact, or actual live website. */
import {fileURLToPath} from "node:url";
import {resolve} from "node:path";
import {verifyWithdrawal} from "./lib/verify-nutraxin-withdrawal.mjs";
const root=fileURLToPath(new URL("../",import.meta.url));
const artifactArg=process.argv.find(arg=>arg.startsWith("--artifact="));
const local=process.argv.includes("--local");
const result=await verifyWithdrawal(root,{artifact:artifactArg?resolve(root,artifactArg.slice(11)):null,live:!local&&!artifactArg});
console.log("Nutraxin withdrawal verification:",JSON.stringify(result));
