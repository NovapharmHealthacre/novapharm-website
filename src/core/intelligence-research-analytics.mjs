/** Offline analytical primitives. Inputs are untrusted research values, never source-rights or release receipts. */
function requireInteger(n){if(!Number.isSafeInteger(n)||n<0)throw new RangeError("Nonnegative safe integer required");return n;}
function requireId(s){if(typeof s!=="string"||!/^[A-Za-z0-9_-]{1,64}$/.test(s))throw new TypeError("Invalid opaque identifier");return s;}
function requirePeriod(s){if(typeof s!=="string"||!/^\d{4}-(0[1-9]|1[0-2])$/.test(s)||s.startsWith("0000"))throw new TypeError("Explicit YYYY-MM period required");return s;}
function safeTotal(v){if(v>BigInt(Number.MAX_SAFE_INTEGER))throw new RangeError("Aggregate exceeds safe integer range");return Number(v);}
function bps(n,d){return d===0n?null:Number((n*20000n+d)/(2n*d));}
export function researchSpend(input){
 if(!input||typeof input!=="object"||Array.isArray(input))throw new TypeError("Input required");
 const {currency,period,lines}=input;
 if(typeof currency!=="string"||!/^[A-Z]{3}$/.test(currency))throw new TypeError("Explicit currency required");
 requirePeriod(period);
 if(!Array.isArray(lines)||lines.length<1||lines.length>1000)throw new RangeError("1–1000 lines required");
 const ids=new Set(),supplier=new Map(),category=new Map();let total=0n;
 for(const row of lines){
  if(!row||row.currency!==currency||row.period!==period)throw new TypeError("Mixed currency or period");
  const id=requireId(row.id),s=requireId(row.supplierId),c=requireId(row.categoryId),a=BigInt(requireInteger(row.amountMinor));
  if(ids.has(id))throw new TypeError("Duplicate line");ids.add(id);
  total+=a;supplier.set(s,(supplier.get(s)??0n)+a);category.set(c,(category.get(c)??0n)+a);
 }
 safeTotal(total);
 const summarize=m=>Object.freeze([...m].sort(([a,x],[b,y])=>x===y?(a<b?-1:a>b?1:0):x>y?-1:1).map(([id,v])=>Object.freeze({id,amountMinor:safeTotal(v),shareBasisPoints:bps(v,total)})));
 const top3=[...supplier.values()].sort((a,b)=>a===b?0:a>b?-1:1).slice(0,3).reduce((a,b)=>a+b,0n);
 return Object.freeze({currency,period,totalMinor:safeTotal(total),lineCount:ids.size,supplierCount:supplier.size,topThreeShareBasisPoints:bps(top3,total),suppliers:summarize(supplier),categories:summarize(category),researchOnly:true,productionAccepted:false,decisionAuthority:false});
}
export function researchBenchmark(input){
 if(!input||typeof input!=="object"||Array.isArray(input))throw new TypeError("Input required");
 const {metricId,unit,period,cohortId,observations}=input;
 [metricId,unit,cohortId].forEach(requireId);requirePeriod(period);
 if(!Array.isArray(observations)||observations.length>1000)throw new RangeError("Bounded observations required");
 const seen=new Set(),values=[];
 for(const row of observations){
  if(!row||row.metricId!==metricId||row.unit!==unit||row.period!==period||row.cohortId!==cohortId)throw new TypeError("Incomparable observations");
  const id=requireId(row.entityId);if(seen.has(id))throw new TypeError("Duplicate entity");seen.add(id);const value=requireInteger(row.value);
  // Half-integer medians must be exactly representable on every client.
  if(value>4503599627370495)throw new RangeError("Benchmark value exceeds exact median range");
  values.push(value);
 }
 const common={metricId,unit,period,cohortId,researchOnly:true,productionAccepted:false,decisionAuthority:false};
 if(values.length<5)return Object.freeze({...common,status:"suppressed",sampleSize:null,minimumSample:5,median:null});
 values.sort((a,b)=>a-b);const n=values.length,mid=Math.floor(n/2),low=values[n%2?mid:mid-1],high=values[mid];
 // Avoid overflow and retain exact midpoint as two integer terms (not entity-level output).
 const median=low+(high-low)/2;
 return Object.freeze({...common,status:"computed",sampleSize:n,minimumSample:5,median,medianMiddleValues:Object.freeze([low,high])});
}
