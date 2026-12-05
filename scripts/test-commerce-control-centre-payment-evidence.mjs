import { reconcilePaymentEvidence } from "../src/core/commerce-control-centre-payment-evidence.mjs";
const id="NUT-00000000-0000-4000-8000-000000000001",id2="NUT-00000000-0000-4000-8000-000000000002";
const fixture=()=>({observedAt:"2026-12-03T08:00:00Z",intentsComplete:true,sessionsComplete:true,ordersComplete:true,intents:[{id:"pi_fixture1",status:"succeeded",currency:"gbp",amountReceivedMinor:1000}],sessions:[{id:"cs_fixture1",intentId:"pi_fixture1",paymentStatus:"paid",currency:"gbp",totalMinor:1000,shippingMinor:100,orderId:id,metadataOrderId:id}],orders:[{orderId:id,sessionId:"cs_fixture1",status:"PAID",currency:"GBP",totalMinor:1000,shippingMinor:100}]});
const tests=[
["exact match",()=>{const r=reconcilePaymentEvidence(fixture());if(!r.complete||r.matchedCount!==1||r.matchedMinor!==1000)throw Error("bad match")}],
["partial pages",()=>{const s=fixture();s.sessionsComplete=false;if(reconcilePaymentEvidence(s).complete)throw Error("partial accepted")}],
["amount mismatch",()=>{const s=fixture();s.orders[0].totalMinor=1100;if(reconcilePaymentEvidence(s).complete)throw Error("mismatch accepted")}],
["metadata mismatch",()=>{const s=fixture();s.sessions[0].metadataOrderId=id2;if(reconcilePaymentEvidence(s).complete)throw Error("metadata accepted")}],
["persisted session mismatch",()=>{const s=fixture();s.orders[0].sessionId="cs_wrong";if(reconcilePaymentEvidence(s).complete)throw Error("wrong ledger session accepted")}],
["missing persisted session",()=>{const s=fixture();delete s.orders[0].sessionId;if(reconcilePaymentEvidence(s).complete)throw Error("missing ledger session accepted")}],
["shipping mismatch",()=>{const s=fixture();s.sessions[0].shippingMinor=99;if(reconcilePaymentEvidence(s).complete)throw Error("shipping accepted")}],
["duplicate intent",()=>{const s=fixture();s.intents.push({...s.intents[0]});if(reconcilePaymentEvidence(s)!==null)throw Error("duplicate accepted")}],
["duplicate session link",()=>{const s=fixture();s.sessions.push({...s.sessions[0],id:"cs_fixture2"});if(reconcilePaymentEvidence(s).complete)throw Error("duplicate link accepted")}],
["duplicate ledger",()=>{const s=fixture();s.orders.push({...s.orders[0]});if(reconcilePaymentEvidence(s)!==null)throw Error("duplicate order accepted")}],
["foreign currency",()=>{const s=fixture();s.intents[0].currency="eur";if(reconcilePaymentEvidence(s)!==null)throw Error("currency accepted")}],
["orphan paid session",()=>{const s=fixture();s.sessions.push({...s.sessions[0],id:"cs_fixture2",intentId:"pi_other",orderId:id2,metadataOrderId:id2});if(reconcilePaymentEvidence(s).complete)throw Error("orphan accepted")}],
["extra paid ledger",()=>{const s=fixture();s.orders.push({...s.orders[0],orderId:id2});if(reconcilePaymentEvidence(s).complete)throw Error("extra order accepted")}],
["unpaid checkout excluded",()=>{const s=fixture();s.sessions.push({id:"cs_unpaid",paymentStatus:"unpaid"});s.orders.push({...s.orders[0],orderId:id2,status:"CHECKOUT_OPEN"});if(reconcilePaymentEvidence(s).matchedCount!==1)throw Error("unpaid not excluded")}],
["missing paid link stays unmatched",()=>{const s=fixture();s.sessions=[];s.orders=[];const r=reconcilePaymentEvidence(s);if(!r.complete||r.successfulCount!==1||r.matchedCount!==0)throw Error("missing link hidden")}],
["no identifiers in result",()=>{const r=JSON.stringify(reconcilePaymentEvidence(fixture()));if(r.includes(id)||r.includes("pi_fixture")||r.includes("cs_fixture"))throw Error("identifier leaked")}],
["unknown intent status cannot become verified zero",()=>{const s=fixture();s.intents[0].status="unknown_provider_status";s.sessions=[];s.orders=[];if(reconcilePaymentEvidence(s)!==null)throw Error("unknown intent silently omitted")}],
["unknown checkout status cannot become verified zero",()=>{const s=fixture();s.intents=[];s.orders=[];s.sessions[0].paymentStatus="unknown_provider_status";if(reconcilePaymentEvidence(s)!==null)throw Error("unknown checkout silently omitted")}],
["non-final intent with received funds remains unresolved",()=>{const s=fixture();s.intents[0].status="requires_capture";s.sessions=[];s.orders=[];if(reconcilePaymentEvidence(s)!==null)throw Error("received funds silently omitted")}],
["known unpaid and setup states remain supported",()=>{const s=fixture();s.intents=["requires_payment_method","requires_confirmation","requires_action","processing","requires_capture","canceled"].map((status,i)=>({id:"pi_pending_"+i,status,currency:"gbp",amountReceivedMinor:0}));s.sessions=[{id:"cs_unpaid",paymentStatus:"unpaid"},{id:"cs_setup",paymentStatus:"no_payment_required"}];s.orders=[];const r=reconcilePaymentEvidence(s);if(!r.complete||r.successfulCount!==0||r.successfulMinor!==0)throw Error("valid non-payment evidence rejected")}],
["verified empty sources",()=>{const s=fixture();s.intents=[];s.sessions=[];s.orders=[];const r=reconcilePaymentEvidence(s);if(!r.complete||r.successfulCount!==0)throw Error("empty rejected")}]
];
for(const [name,fn] of tests){try{fn()}catch(e){throw Error(name+": "+e.message)}}
console.log("Payment evidence regression tests passed:",tests.length);
