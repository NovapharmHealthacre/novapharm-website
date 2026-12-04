// Offline review packet validator. Never grants merge, deployment or production authority.
const sha=/^[a-f0-9]{40}$/;
const validSha=value=>typeof value==="string"&&sha.test(value);
export function prepareIndependentReview(packet) {
 if(packet?.schema!=="npi.independent-review-evidence.v1" || !Array.isArray(packet.rows) || packet.rows.length!==30) throw new TypeError("Incomplete review packet");
 const seen=new Set();
 const rows=packet.rows.map(r=>{
  if(!Number.isSafeInteger(r.number)||r.number<=0||seen.has(r.number)||[1467,495].includes(r.number)||!validSha(r.head)||!validSha(r.base)||typeof r.draft!=="boolean"||!Number.isSafeInteger(r.registeredTotal)||r.registeredTotal<1||!Number.isSafeInteger(r.registeredPassed)||r.registeredPassed<0||r.registeredPassed>r.registeredTotal||!Number.isSafeInteger(r.submittedReviews)||r.submittedReviews<0||typeof r.reviewFocus!=="string"||!r.reviewFocus.trim()||!(r.parentPr===null||(Number.isSafeInteger(r.parentPr)&&r.parentPr>0&&r.parentPr!==r.number))||r.requiredChecksVerified!==false||r.independentApprovalVerified!==false||r.mergeAuthorized!==false) throw new TypeError("Invalid or authorizing review evidence");
  seen.add(r.number);
  return {number:r.number,head:r.head,base:r.base,parentPr:r.parentPr,reviewFocus:r.reviewFocus,blockers:[...(r.draft?["draft"]:[]),...(r.parentPr?["parent-promotion-unverified"]:[]),...(r.registeredPassed!==r.registeredTotal?["registered-ci-incomplete"]:[]),...(r.submittedReviews===0?["no-submitted-reviews"]:[]),"required-check-policy-unverified","independent-approval-unverified"],mergeAuthorized:false,productionAccepted:false};
 });
 // A dependency outside this packet remains unverified; a cycle inside it
 // cannot be promoted in any order and is inconsistent evidence.
 const byNumber=new Map(rows.map(row=>[row.number,row]));
 for(const row of rows){
  const chain=new Set();
  for(let current=row;current;current=byNumber.get(current.parentPr)){
   if(chain.has(current.number))throw new TypeError("Cyclic review dependency");
   chain.add(current.number);
  }
 }
 return rows;
}
