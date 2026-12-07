// Run on a private persistent operator host, not in the public web server.
import {mkdir,readFile,writeFile,rename,open,unlink} from "node:fs/promises";
import {resolve,join} from "node:path";
import {randomUUID} from "node:crypto";
import {UK_HISTORY_SOURCES,fetchHistoryInventory,compareHistoryInventories,reconcileEnglandEpd} from "../src/core/uk-historical-source-inventory.mjs";
if(process.argv.length!==3)throw Error("Usage: node scripts/run-uk-history-metadata-sync.mjs <private-state-directory>");
const root=resolve(process.argv[2]);await mkdir(root,{recursive:true,mode:0o700});
const lockPath=join(root,".sync.lock"),lock=await open(lockPath,"wx",0o600);
const readPrior=async path=>{try{return JSON.parse(await readFile(path,"utf8"));}catch(e){if(e.code==="ENOENT")return null;throw e;}};
const summary=[],snapshots=new Map();
try{
 for(const s of UK_HISTORY_SOURCES){
  try{
   const dir=join(root,s.sourceId);await mkdir(dir,{recursive:true,mode:0o700});
   const pointer=join(dir,"latest.json"),previous=await readPrior(pointer);
   const current=await fetchHistoryInventory(s.sourceId);
   const diff=compareHistoryInventories(previous,current),version=current.checkedAt.replace(/[:.]/g,"-")+"-"+current.metadataSha256;
   // Keep immutable audit history; only replace latest after successful full source response.
   await writeFile(join(dir,version+".json"),JSON.stringify({snapshot:current,changes:diff},null,2)+"\n",{flag:"wx",mode:0o600});
   const temp=join(dir,".latest-"+randomUUID()+".tmp");await writeFile(temp,JSON.stringify(current,null,2)+"\n",{flag:"wx",mode:0o600});await rename(temp,pointer);
   snapshots.set(s.sourceId,current);summary.push({sourceId:s.sourceId,status:"metadata-observed",listedPeriods:current.periods.length,calendarGaps:current.missingCalendarPeriods.length,unclassified:current.unclassifiedResourceCount,changes:diff.changes.length,qualityHolds:current.qualityHoldPeriods});
  }catch{summary.push({sourceId:s.sourceId,status:"failed-closed-prior-retained"});}
 }
 const legacy=snapshots.get("nhsbsa.epd-legacy"),current=snapshots.get("nhsbsa.epd");
 const epd=legacy&&current?reconcileEnglandEpd(legacy,current):null;
 process.stdout.write(JSON.stringify({status:"metadata-only",sourceCount:UK_HISTORY_SOURCES.length,sources:summary,epd,admittedRows:0,canPublish:false},null,2)+"\n");
 if(summary.some(x=>x.status!=="metadata-observed"))process.exitCode=1;
}finally{await lock.close();await unlink(lockPath);}
