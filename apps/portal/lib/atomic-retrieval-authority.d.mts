import type { RetrievalResult } from "./governed-retrieval.mjs";
export function retrieveWithAtomicAuthority(input?: {
  request?: {module:string;medicineId:string;limit:number};
  sessionHandle?: string;
  server?: {
    runAtomic: (work:(tx:unknown)=>Promise<unknown>)=>Promise<unknown>;
    confirmRelease: (input:{eventId:string;bindingSha256:string;auditId:string;sessionHandle:string})=>Promise<unknown>;
  };
  clock?: ()=>number;
}): Promise<RetrievalResult>;
