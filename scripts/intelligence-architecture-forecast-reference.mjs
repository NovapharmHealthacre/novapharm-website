function monthIndex(p){if(typeof p!=="string"||!/^\d{4}-(0[1-9]|1[0-2])$/.test(p)||p.startsWith("0000"))throw new TypeError("Explicit YYYY-MM required");return Number(p.slice(0,4))*12+Number(p.slice(5))-1}
function periodAt(i){const y=Math.floor(i/12);if(y<1||y>9999)throw new RangeError("Period outside supported range");return String(y).padStart(4,"0")+"-"+String(i%12+1).padStart(2,"0")}
function mean(v){return v.reduce((a,b)=>a+b,0)/v.length}
export function runForecastReference(input){
 if(!input||input.mode!=="synthetic-offline"||input.sourceRightsApproved!==false||input.productionAccepted!==false)throw new TypeError("Synthetic offline reference only");
 const {metricId,unit,seriesId,observations,calibrationCount=12,testCount=12}=input;
 for(const s of [metricId,unit,seriesId])if(typeof s!=="string"||!/^[A-Za-z0-9_-]{1,64}$/.test(s))throw new TypeError("Explicit series identity required");
 if(!Array.isArray(observations)||observations.length>240||!Number.isInteger(calibrationCount)||!Number.isInteger(testCount)||calibrationCount<12||testCount<6||observations.length<12+calibrationCount+testCount)throw new RangeError("Bounded chronological training, calibration and test windows required");
 let prev=-1;
 const values=observations.map(row=>{if(!row||row.metricId!==metricId||row.unit!==unit||row.seriesId!==seriesId||row.synthetic!==true||typeof row.value!=="number"||!Number.isFinite(row.value)||row.value<0||row.value>1e9)throw new TypeError("Incomparable or non-synthetic observation");const i=monthIndex(row.period);if(prev>=0&&i!==prev+1)throw new TypeError("Monthly observations must be unique, ordered and contiguous");prev=i;return row.value});
 const testStart=values.length-testCount,calStart=testStart-calibrationCount;
 const error=(i,lag)=>Math.abs(values[i]-values[i-lag]);
 const calibrate=lag=>Array.from({length:calibrationCount},(_,j)=>error(calStart+j,lag));
 const seasonal=calibrate(12),last=calibrate(1),lag=mean(seasonal)<=mean(last)?12:1,calibration=lag===12?seasonal:last;
 const radius=[...calibration].sort((a,b)=>a-b)[Math.ceil(calibration.length*.9)-1];
 const test=Array.from({length:testCount},(_,j)=>{const i=testStart+j,p=values[i-lag],actual=values[i];return {period:observations[i].period,forecast:p,actual,absoluteError:Math.abs(actual-p),baselineAbsoluteError:error(i,1),covered:actual>=Math.max(0,p-radius)&&actual<=p+radius}});
 const point=values[values.length-lag];
 return {contract:"npi.forecast.synthetic-reference.v1",metricId,unit,seriesId,model:lag===12?"seasonal-naive-12":"last-observation",windows:{training:calStart,calibration:calibrationCount,test:testCount},calibrationMae:mean(calibration),testMae:mean(test.map(r=>r.absoluteError)),baselineTestMae:mean(test.map(r=>r.baselineAbsoluteError)),empiricalTestCoverage:mean(test.map(r=>Number(r.covered))),intervalMethod:"calibration absolute-error nearest-rank 90%; no coverage guarantee",next:{period:periodAt(prev+1),point,lower:Math.max(0,point-radius),upper:point+radius},test,researchOnly:true,productionAccepted:false,decisionAuthority:false,sourceRightsApproved:false};
}
