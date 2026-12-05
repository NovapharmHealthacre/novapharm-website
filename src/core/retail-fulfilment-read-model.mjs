// Private, read-only retail payment projection. No allocation or dispatch authority.
const TABLE="novapharm-production-nutraxin-payment-ledger";
const PARTITION="FULFILMENT#RETAIL";
const MAX_ORDERS_PER_QUERY=30;
const MAX_LINES_PER_ORDER=20;
export const MAX_RETAIL_FULFILMENT_ROWS=MAX_ORDERS_PER_QUERY*MAX_LINES_PER_ORDER;
const ORDER=/^NUT-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const SKU=/^(?:NUT-UK-[A-Z0-9-]{1,80}|NP-CP-(?:[0-9]{8}|[0-9]{12}|[0-9]{13}|[0-9]{14}))$/;
const money=n=>Number.isSafeInteger(n)&&n>=0;
const denied=()=>Object.assign(new Error("Employee warehouse scope required."),{statusCode:403});
const unavailable=()=>({state:"unavailable",rows:[],truncated:false});
function project(item){
  const id=item.orderId?.S;
  if(!ORDER.test(id||"")||item.pk?.S!==PARTITION||item.sk?.S!=="ORDER#"+id||
     item.paymentStatus?.S!=="PAID")throw Error("Unverified payment record");
  const status=item.status?.S;
  if(!["AWAITING_WAREHOUSE_REVIEW","RECONCILIATION_REQUIRED"].includes(status)||
     item.stockAllocated?.BOOL!==false||item.dispatchAuthorised?.BOOL!==false)
    throw Error("Unsupported warehouse authority");
  if(status==="RECONCILIATION_REQUIRED")
    return [{order_number:id,sku:"",product:"",quantity:null,total_minor:null,status}];
  const m=JSON.parse(item.manifestJson?.S||"");
  if(m.currency!=="GBP"||!money(m.totalGrossMinor)||!money(m.shippingGrossMinor)||!money(m.taxMinor)||
     m.taxMinor>m.totalGrossMinor||!Array.isArray(m.lines)||m.lines.length<1||m.lines.length>MAX_LINES_PER_ORDER)
    throw Error("Invalid manifest");
  const seen=new Set();let sum=0;
  const rows=m.lines.map(l=>{
    if(!SKU.test(l.sku||"")||seen.has(l.sku)||typeof l.name!=="string"||
       l.name.length<3||l.name.length>120||/[\u0000-\u001f\u007f]/.test(l.name)||
       !Number.isInteger(l.quantity)||l.quantity<1||l.quantity>10000||
       !money(l.grossMinor)||l.grossMinor===0)throw Error("Invalid purchased line");
    seen.add(l.sku);sum+=l.grossMinor;
    return {order_number:id,sku:l.sku,product:l.name,quantity:l.quantity,total_minor:l.grossMinor,status};
  });
  if(sum+m.shippingGrossMinor!==m.totalGrossMinor)throw Error("Total mismatch");
  return rows;
}
export async function readRetailFulfilmentQueue(context,{queryItemPage,enabled=false}={}){
  if(!context?.userId||!Array.isArray(context.accessScopes)||
     !context.accessScopes.some(x=>x==="employee"||x==="admin"))throw denied();
  if(!enabled||typeof queryItemPage!=="function")return unavailable();
  try{
    const page=await queryItemPage({TableName:TABLE,
      KeyConditionExpression:"pk = :partition",
      ExpressionAttributeValues:{":partition":{S:PARTITION}},
      ProjectionExpression:"pk,sk,orderId,paymentStatus,#s,stockAllocated,dispatchAuthorised,manifestJson",
      ExpressionAttributeNames:{"#s":"status"},ConsistentRead:true,Limit:MAX_ORDERS_PER_QUERY});
    if(!Array.isArray(page?.Items)||page.Items.length>MAX_ORDERS_PER_QUERY)throw Error("Invalid response");
    const seen=new Set(),rows=[];
    for(const item of page.Items){
      if(seen.has(item.sk?.S))throw Error("Duplicate order");
      seen.add(item.sk?.S);rows.push(...project(item));
    }
    return {state:"observed",rows,truncated:Boolean(page.LastEvaluatedKey)};
  }catch{return unavailable();}
}
export async function appendRetailFulfilmentSnapshot(snapshot,context,dependencies){
  if(snapshot?.module?.code!=="employee.warehouse")throw denied();
  const result=await readRetailFulfilmentQueue(context,dependencies);
  return {...snapshot,readOnly:true,actions:[],sections:[...snapshot.sections,{
    title:"Paid retail picking queue",description:result.state==="observed"?
      "Purchased lines only; no stock allocation or dispatch authority. Bounded sample of 30 orders.":
      "Production queue connection is not verified or configured. No conclusion about the number of orders.",
    source:result.state==="observed"?"Private AWS payment-ledger projection":"Unavailable",
    columns:[["order_number","Order"],["sku","SKU"],["product","Product"],["quantity","Quantity","number"],["total_minor","Line total","money"],["status","Review state","status"]],
    observationState:result.state,sampleTruncated:result.truncated,
    rows:result.rows,rowCount:result.rows.length,emptyState:result.state==="observed"?
      "No records returned in this bounded query.":"Retail fulfilment data unavailable."
  }],notices:[...snapshot.notices,result.truncated?"Retail queue sample is truncated; more orders may exist.":"Retail queue is separate from confirmed physical warehouse inventory."]};
}
