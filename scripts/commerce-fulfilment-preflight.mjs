// Offline reconciliation of private, normalized payment/warehouse evidence only.
// No AWS/Stripe clients, network, production writes or customer-facing actions.
// Input producer must independently establish complete source coverage; flags
// are supplied assertions, not proof. Output omits order IDs and customer data.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";

const require=(ok,message)=>{if(!ok)throw Error(message);};
const money=v=>Number.isSafeInteger(v)&&v>=0;
const id=v=>typeof v==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(v);
function byId(rows){
  require(Array.isArray(rows),"Expected evidence array");
  const map=new Map();
  for(const row of rows){
    require(row&&id(row.orderId)&&!map.has(row.orderId),"Missing or duplicate order reference");
    map.set(row.orderId,row);
  }
  return map;
}
export function reconcile(input){
  require(input?.coverage?.paymentsComplete===true&&input.coverage.ordersComplete===true&&
    input.coverage.fulfilmentLookupComplete===true&&input.coverage.shipmentLookupComplete===true,
    "Incomplete evidence coverage");
  const payments=byId(input.payments),orders=byId(input.orders),fulfilment=byId(input.fulfilment),shipments=byId(input.shipments);
  require(payments.size>0&&orders.size===payments.size,"Payment/order coverage mismatch");
  for(const map of [orders,fulfilment,shipments])for(const key of map.keys())
    require(payments.has(key),"Unexpected order evidence");
  const out={mode:"offline_read_only",orders:orders.size,paid:0,open:0,paidGrossMinor:0,
    openGrossMinor:0,matched:0,paidWithoutReservation:0,paidWithoutFulfilment:0,
    paidWithoutShipmentEvidence:0,paidWithoutAllocation:0,paidWithoutDispatchAuthority:0,
    dispatchReady:false,physicalStockVerified:false,writeAuthorized:false,fulfilmentAuthorized:false};
  for(const [key,p] of payments){
    const o=orders.get(key),f=fulfilment.get(key),s=shipments.get(key);
    require(o&&p.currency==="GBP"&&o.currency==="GBP"&&money(p.grossMinor)&&p.grossMinor>0&&
      p.grossMinor===o.grossMinor&&money(o.shippingGrossMinor)&&o.shippingGrossMinor<=o.grossMinor&&
      typeof o.stockReserved==="boolean","Payment/order mismatch");
    require(p.refunded===false,"Refund or unknown refund state requires manual review");
    require(!f||(typeof f.stockAllocated==="boolean"&&typeof f.dispatchAuthorised==="boolean"),"Invalid fulfilment evidence");
    require(!s||Number.isSafeInteger(s.eventCount)&&s.eventCount>=0,"Invalid shipment evidence");
    if(p.status==="paid"){
      require(o.status==="PAID"&&o.paymentStatus==="PAID","Paid state mismatch");
      out.paid++;out.paidGrossMinor+=p.grossMinor;
      if(!o.stockReserved)out.paidWithoutReservation++;
      if(!f)out.paidWithoutFulfilment++;
      if(!f||!f.stockAllocated)out.paidWithoutAllocation++;
      if(!f||!f.dispatchAuthorised)out.paidWithoutDispatchAuthority++;
      if(!s||!s.eventCount)out.paidWithoutShipmentEvidence++;
    }else if(p.status==="open"){
      require(o.status==="CHECKOUT_OPEN"&&o.paymentStatus==="PENDING_STRIPE","Open checkout state mismatch");
      require(!o.stockReserved&&(!f||(!f.stockAllocated&&!f.dispatchAuthorised))&&(!s||!s.eventCount),
        "Unpaid checkout has fulfilment effects; manual review required");
      out.open++;out.openGrossMinor+=p.grossMinor;
    }else throw Error("Unsupported payment state; manual review required");
    out.matched++;
  }
  require(money(out.paidGrossMinor)&&money(out.openGrossMinor),"Aggregate overflow");
  return out;
}
function selfTest(){
  const fixture=()=>({coverage:{paymentsComplete:true,ordersComplete:true,fulfilmentLookupComplete:true,shipmentLookupComplete:true},
    payments:[{orderId:"SYNTH-A",currency:"GBP",grossMinor:2000,status:"paid",refunded:false},
      {orderId:"SYNTH-B",currency:"GBP",grossMinor:1500,status:"open",refunded:false}],
    orders:[{orderId:"SYNTH-A",currency:"GBP",grossMinor:2000,shippingGrossMinor:449,status:"PAID",paymentStatus:"PAID",stockReserved:false},
      {orderId:"SYNTH-B",currency:"GBP",grossMinor:1500,shippingGrossMinor:449,status:"CHECKOUT_OPEN",paymentStatus:"PENDING_STRIPE",stockReserved:false}],
    fulfilment:[{orderId:"SYNTH-A",stockAllocated:false,dispatchAuthorised:false}],shipments:[]});
  const out=reconcile(fixture());
  assert.deepEqual([out.matched,out.paid,out.open,out.paidGrossMinor,out.openGrossMinor,
    out.paidWithoutReservation,out.paidWithoutShipmentEvidence,out.paidWithoutAllocation],[2,1,1,2000,1500,1,1,1]);
  for(const k of ["dispatchReady","physicalStockVerified","writeAuthorized","fulfilmentAuthorized"])assert.equal(out[k],false);
  const rejects=[x=>x.coverage.ordersComplete=false,x=>x.orders.push(x.orders[0]),x=>x.orders[0].grossMinor++,
    x=>x.orders[0].paymentStatus="PENDING_STRIPE",x=>x.payments[0].refunded=true,
    x=>x.orders[1].stockReserved=true,x=>x.shipments.push({orderId:"SYNTH-B",eventCount:1}),
    x=>x.fulfilment.push({orderId:"UNKNOWN",stockAllocated:false,dispatchAuthorised:false}),
    x=>x.shipments.push({orderId:"SYNTH-A",eventCount:-1}),x=>x.orders.pop()];
  for(const alter of rejects){const x=fixture();alter(x);assert.throws(()=>reconcile(x));}
  console.log("11 synthetic offline fulfilment reconciliation cases passed; no production effects");
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
  try{
    if(process.argv.length===3&&process.argv[2]==="--self-test")selfTest();
    else {require(process.argv.length===3,"Provide private normalized evidence JSON or --self-test");
      console.log(JSON.stringify(reconcile(JSON.parse(readFileSync(process.argv[2],"utf8"))),null,2));}
  }catch{console.error("BLOCKED: evidence incomplete or inconsistent; manual review required");process.exitCode=1;}
}
