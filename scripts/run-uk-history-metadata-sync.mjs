// Run on a private persistent operator host, not in the public web server.
import {mkdir,rename,open,unlink} from "node:fs/promises";
import {constants} from "node:fs";
import {resolve,join} from "node:path";
import {randomUUID} from "node:crypto";
import {UK_HISTORY_SOURCES,fetchHistoryInventory,reconcileEnglandEpd} from "../src/core/uk-historical-source-inventory.mjs";
import {advanceHistoryReviewCheckpoint} from "../src/core/uk-history-review-checkpoint.mjs";
if(process.argv.length!==3)throw Error("Usage: node scripts/run-uk-history-metadata-sync.mjs <private-state-directory>");
const root=resolve(process.argv[2]);await mkdir(root,{recursive:true,mode:0o700});
const lockPath=join(root,".sync.lock"),lock=await open(lockPath,"wx",0o600);
const readPrior=async path=>{
 // Open once, refuse symlinks and avoid blocking on a substituted named pipe.
 let file;
 try{file=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW|constants.O_NONBLOCK);}
 catch(e){if(e.code==="ENOENT")return null;throw e;}
 try{
  const limit=32*1024*1024,info=await file.stat();
  if(!info.isFile()||info.size>limit)throw Error("Unsafe checkpoint size");
  const chunks=[];let offset=0;
  for(;;){
   const buffer=Buffer.alloc(Math.min(65536,limit+1-offset));
   const {bytesRead}=await file.read(buffer,0,buffer.length,offset);
   if(!bytesRead)break;
   offset+=bytesRead;if(offset>limit)throw Error("Unsafe checkpoint size");
   chunks.push(buffer.subarray(0,bytesRead));
  }
  const after=await file.stat();
  if(offset!==info.size||after.size!==info.size||after.mtimeMs!==info.mtimeMs||after.ctimeMs!==info.ctimeMs)throw Error("Checkpoint changed during read");
  return JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(Buffer.concat(chunks)));
 }finally{await file.close();}
};
async function writeDurable(path,value){
 const file=await open(path,"wx",0o600);
 try{await file.writeFile(JSON.stringify(value,null,2)+"\n");await file.sync();}finally{await file.close();}
}
const summary=[],snapshots=new Map();
try{
 for(const s of UK_HISTORY_SOURCES){
  let stage="before-commit";
  try{
   const dir=join(root,s.sourceId);await mkdir(dir,{recursive:true,mode:0o700});
   const pointer=join(dir,"review-checkpoint.json"),previous=await readPrior(pointer);
   if(previous===null&&await readPrior(join(dir,"latest.json"))!==null)throw Error("Legacy checkpoint requires reviewed migration; no history overwritten");
   const current=await fetchHistoryInventory(s.sourceId);
   const next=advanceHistoryReviewCheckpoint(previous,current);
   const version=current.checkedAt.replace(/[:.]/g,"-")+"-"+current.metadataSha256;
   // Immutable metadata evidence is written first. Snapshot and unresolved review
   // events share one authoritative checkpoint; no independent pointer can skip a backlog.
   await writeDurable(join(dir,version+"-"+randomUUID()+".json"),{snapshot:current,newEvents:next.pending.slice((previous?.pending??[]).length)});
   const temp=join(dir,".checkpoint-"+randomUUID()+".tmp");
   await writeDurable(temp,next);
   stage="commit-attempted";await rename(temp,pointer);
   const dirHandle=await open(dir,"r");try{await dirHandle.sync();}finally{await dirHandle.close();}
   stage="committed";
   snapshots.set(s.sourceId,current);summary.push({sourceId:s.sourceId,status:"metadata-observed",listedPeriods:current.periods.length,calendarGaps:current.missingCalendarPeriods.length,unclassified:current.unclassifiedResourceCount,newReviewEvents:next.newEventCount,pendingReviewEvents:next.pending.length,qualityHolds:current.qualityHoldPeriods});
  }catch{summary.push({sourceId:s.sourceId,status:stage==="before-commit"?"failed-closed-prior-retained":"checkpoint-commit-requires-review"});}
 }
 const legacy=snapshots.get("nhsbsa.epd-legacy"),current=snapshots.get("nhsbsa.epd");
 const epd=legacy&&current?reconcileEnglandEpd(legacy,current):null;
 process.stdout.write(JSON.stringify({status:"metadata-only",sourceCount:UK_HISTORY_SOURCES.length,sources:summary,epd,admittedRows:0,canPublish:false},null,2)+"\n");
 if(summary.some(x=>x.status!=="metadata-observed"))process.exitCode=1;
}finally{await lock.close();await unlink(lockPath);}
