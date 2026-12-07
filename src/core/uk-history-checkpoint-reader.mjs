import {open} from "node:fs/promises";
import {constants} from "node:fs";

export const readPrior=async path=>{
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
