import test from "node:test";
import assert from "node:assert/strict";
import {mkdtemp,rm,writeFile,symlink,truncate} from "node:fs/promises";
import {join} from "node:path";
import {tmpdir} from "node:os";
import {readPrior} from "../src/core/uk-history-checkpoint-reader.mjs";
test("checkpoint reader returns null only for missing path and parses a regular file",async()=>{
 const root=await mkdtemp(join(tmpdir(),"uk-history-reader-"));
 try{const path=join(root,"checkpoint.json");assert.equal(await readPrior(path),null);await writeFile(path,'{"pending":[]}');assert.deepEqual(await readPrior(path),{pending:[]});}
 finally{await rm(root,{recursive:true,force:true});}
});
test("checkpoint reader refuses symlinks, directories, oversized files and malformed JSON",async()=>{
 const root=await mkdtemp(join(tmpdir(),"uk-history-reader-"));
 try{const path=join(root,"checkpoint.json"),alias=join(root,"alias.json");await writeFile(path,'{}');await symlink(path,alias);await assert.rejects(()=>readPrior(alias));await assert.rejects(()=>readPrior(root));await truncate(path,32*1024*1024+1);await assert.rejects(()=>readPrior(path),/Unsafe checkpoint size/);await writeFile(path,'{');await assert.rejects(()=>readPrior(path));}
 finally{await rm(root,{recursive:true,force:true});}
});
