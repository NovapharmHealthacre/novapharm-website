// Server-side only. No browser credentials or caller-controlled AWS targets.
const REGION="eu-north-1";
const TABLE="novapharm-production-nutraxin-payment-ledger";
const PARTITION="FULFILMENT#RETAIL";
const QUERY={
  TableName:TABLE,KeyConditionExpression:"pk = :partition",
  ExpressionAttributeValues:{":partition":{S:PARTITION}},
  ProjectionExpression:"pk,sk,orderId,paymentStatus,#s,stockAllocated,dispatchAuthorised,manifestJson",
  ExpressionAttributeNames:{"#s":"status"},ConsistentRead:true,Limit:30
};
function disabled(){return {enabled:false};}
export function createRetailFulfilmentTransport({env=process.env,loadSdk=()=>import("@aws-sdk/client-dynamodb")}={}){
  if(env.NODE_ENV!=="production"||env.RETAIL_FULFILMENT_QUEUE_ENABLED!=="true"||
     env.LOCAL_PORTAL_MODE==="true"||env.BROWSER_VALIDATION_MODE==="true"||
     env.PORTAL_VALIDATION_MODE==="true")return disabled();
  // Workload credentials must be supplied by an approved runtime identity.
  // Never accept persistent environment access keys.
  if(env.AWS_ACCESS_KEY_ID||env.AWS_SECRET_ACCESS_KEY||env.AWS_PROFILE||
     !env.AWS_CONTAINER_CREDENTIALS_RELATIVE_URI)return disabled();
  let connection;
  return {enabled:true,queryItemPage:async input=>{
    if(JSON.stringify(input)!==JSON.stringify(QUERY))throw Error("Retail queue request outside fixed query contract");
    if(!connection){
      connection=Promise.resolve().then(loadSdk).then(({DynamoDBClient,QueryCommand})=>{
        if(typeof DynamoDBClient!=="function"||typeof QueryCommand!=="function")throw Error("SDK unavailable");
        return {client:new DynamoDBClient({region:REGION,maxAttempts:2}),QueryCommand};
      }).catch(error=>{connection=undefined;throw error;});
    }
    const {client,QueryCommand}=await connection;
    return client.send(new QueryCommand(structuredClone(QUERY)),{abortSignal:AbortSignal.timeout(5000)});
  }};
}
