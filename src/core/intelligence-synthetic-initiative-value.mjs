/** Wave-inspired offline value tracking. No real accounting, decision, release or durable authority. */
export function summarizeSyntheticInitiatives(input) {
 if(!input||typeof input!=="object"||Array.isArray(input)||input.synthetic!==true||input.productionAccepted!==false)throw new TypeError("Synthetic-only input required");
 if(Object.keys(input).some(k=>!["synthetic","productionAccepted","currency","period","initiatives"].includes(k)))throw new TypeError("Unexpected input field");
 const {currency,period,initiatives}=input;
 if(typeof currency!=="string"||!/^[A-Z]{3}$/.test(currency)||typeof period!=="string"||!/^[1-9][0-9]{3}-(0[1-9]|1[0-2])$/.test(period))throw new TypeError("Explicit currency and period required");
 if(!Array.isArray(initiatives)||initiatives.length<1||initiatives.length>1000)throw new RangeError("Bounded initiatives required");
 const ids=new Set();let totalTarget=0n,reportedTarget=0n,illustrativeRealised=0n,reported=0;
 for(const row of initiatives){
  if(!row||typeof row!=="object"||Array.isArray(row)||Object.keys(row).some(k=>!["id","targetMinor","illustrativeRealisedMinor"].includes(k))||typeof row.id!=="string"||!/^demo-[a-zA-Z0-9_-]{1,64}$/.test(row.id)||ids.has(row.id)||!Number.isSafeInteger(row.targetMinor)||row.targetMinor<0||!(row.illustrativeRealisedMinor===null||(Number.isSafeInteger(row.illustrativeRealisedMinor)&&row.illustrativeRealisedMinor>=0)))throw new TypeError("Invalid illustrative initiative");
  ids.add(row.id);totalTarget+=BigInt(row.targetMinor);
  if(row.illustrativeRealisedMinor!==null){reported++;reportedTarget+=BigInt(row.targetMinor);illustrativeRealised+=BigInt(row.illustrativeRealisedMinor);}
 }
 if([totalTarget,reportedTarget,illustrativeRealised].some(v=>v>BigInt(Number.MAX_SAFE_INTEGER)))throw new RangeError("Unsafe aggregate");
 // Coverage and value are separate: missing actuals never become zero.
 const ratio=reportedTarget===0n?null:Number(illustrativeRealised)/Number(reportedTarget);
 return Object.freeze({currency,period,initiativeCount:ids.size,reportedCount:reported,missingCount:ids.size-reported,totalTargetMinor:Number(totalTarget),reportedTargetMinor:Number(reportedTarget),illustrativeRealisedMinor:reported===0?null:Number(illustrativeRealised),reportedCohortRatio:ratio,synthetic:true,productionAccepted:false,decisionAuthority:false,durableStateChanged:false});
}
