export type ModuleEvidenceStatus = {module:string;total:number;listed:number;truncated:boolean;evidenceStatus:"abstain_pending_independent_source_rights";productionAccepted:false;decisionAuthority:false};
export function decodeModuleEvidenceStatus(data:unknown,expectedModule:string):ModuleEvidenceStatus|null;
