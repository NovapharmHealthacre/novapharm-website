// Server-only normalized evidence adapter. Providers must authenticate, paginate and verify provenance before calling.
// Normalize the independently persisted ledger Stripe Checkout Session ID to order.sessionId; never infer it from the incoming Checkout Session.
export function reconcilePaymentEvidence(snapshot) {
  const invalid=()=>null;
  const safe=n=>Number.isSafeInteger(n)&&n>=0;
  const validRef=s=>typeof s==="string"&&/^NUT-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(s);
  const validIntent=s=>typeof s==="string"&&/^pi_[A-Za-z0-9_]+$/.test(s);
  const validSession=s=>typeof s==="string"&&/^cs_[A-Za-z0-9_]+$/.test(s);
  // Reject provider schema drift rather than treating unknown states as unpaid.
  const intentStatuses=new Set(["requires_payment_method","requires_confirmation","requires_action","processing","requires_capture","canceled","succeeded"]);
  const sessionStatuses=new Set(["paid","unpaid","no_payment_required"]);
  if(!snapshot||typeof snapshot.observedAt!=="string"||
     !Array.isArray(snapshot.intents)||!Array.isArray(snapshot.sessions)||!Array.isArray(snapshot.orders))return invalid();
  const complete=snapshot.intentsComplete===true&&snapshot.sessionsComplete===true&&snapshot.ordersComplete===true;
  const empty={observedAt:snapshot.observedAt,complete:false,currency:"GBP",successfulCount:0,successfulMinor:0,matchedCount:0,matchedMinor:0};
  if(!complete)return empty;
  const intents=snapshot.intents,sessions=snapshot.sessions,orders=snapshot.orders;
  const unique=(rows,key)=>new Set(rows.map(r=>r[key])).size===rows.length;
  if(intents.some(r=>!r||!validIntent(r.id)||!intentStatuses.has(r.status)||typeof r.currency!=="string"||!safe(r.amountReceivedMinor))||
     sessions.some(r=>!r||!validSession(r.id)||!sessionStatuses.has(r.paymentStatus)||
       (r.paymentStatus==="paid"&&(!validIntent(r.intentId)||!safe(r.totalMinor)||typeof r.currency!=="string")))||
     orders.some(r=>!r||!validRef(r.orderId)||typeof r.status!=="string"||
       typeof r.currency!=="string"||!safe(r.totalMinor)||!safe(r.shippingMinor)||r.shippingMinor>r.totalMinor)||
     !unique(intents,"id")||!unique(sessions,"id")||!unique(orders,"orderId"))return invalid();
  // The initial adapter covers GBP Nutraxin-ledger settlement only. Other paid
  // currencies or commerce namespaces must remain unresolved, not omitted.
  // Received funds outside a succeeded intent need separate settlement evidence.
  // This adapter cannot reconcile partial capture or other non-final receipts.
  if(intents.some(r=>r.status!=="succeeded"&&r.amountReceivedMinor>0))return invalid();
  const paid=intents.filter(r=>r.status==="succeeded");
  if(paid.some(r=>r.currency.toLowerCase()!=="gbp"||r.amountReceivedMinor===0))return invalid();
  const paidSessions=sessions.filter(r=>r.paymentStatus==="paid");
  const ledger=new Map(orders.map(r=>[r.orderId,r]));
  const claims=new Map();
  for(const s of paidSessions){
    if(validRef(s.orderId))claims.set(s.orderId,(claims.get(s.orderId)??0)+1);
  }
  let successfulMinor=0,matchedMinor=0,matchedCount=0;
  const matchedOrders=new Set();
  for(const p of paid){
    successfulMinor+=p.amountReceivedMinor;
    if(!safe(successfulMinor))return invalid();
    const links=paidSessions.filter(s=>s.intentId===p.id);
    if(links.length!==1)continue;
    const s=links[0],o=ledger.get(s.orderId);
    if(!validRef(s.orderId)||s.metadataOrderId!==s.orderId||claims.get(s.orderId)!==1||
       !o||o.status!=="PAID"||!validSession(o.sessionId)||o.sessionId!==s.id||o.currency.toLowerCase()!=="gbp"||
       s.currency.toLowerCase()!=="gbp"||s.totalMinor!==p.amountReceivedMinor||
       o.totalMinor!==p.amountReceivedMinor||!safe(s.shippingMinor)||
       o.shippingMinor!==s.shippingMinor||matchedOrders.has(s.orderId))continue;
    matchedOrders.add(s.orderId);
    matchedMinor+=p.amountReceivedMinor;
    matchedCount++;
  }
  // An extra paid ledger record or orphan paid session invalidates completeness,
  // including cases where aggregate amounts coincidentally agree.
  if(orders.some(o=>o.status==="PAID"&&!matchedOrders.has(o.orderId))||
     paidSessions.some(s=>!paid.some(p=>p.id===s.intentId)))return empty;
  return {observedAt:snapshot.observedAt,complete:true,currency:"GBP",successfulCount:paid.length,successfulMinor,matchedCount,matchedMinor};
}
