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
const TASK_ROLE="arn:aws:iam::250675045172:role/novapharm-production-retail-fulfilment-api-task";
const ECS_PATH=/^\/v2\/credentials\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function disabled(){return {enabled:false};}
function ecsCredentials(relative,fetcher){
  return async()=>{
    const response=await fetcher("http://169.254.170.2"+relative,{redirect:"error",signal:AbortSignal.timeout(3000)});
    if(!response.ok)throw Error("ECS workload credentials unavailable");
    const value=await response.json();
    const expiration=new Date(value.Expiration);
    if(value.RoleArn!==TASK_ROLE||!Number.isFinite(expiration.getTime())||expiration.getTime()<=Date.now()+30000||
       ![value.AccessKeyId,value.SecretAccessKey,value.Token].every(v=>typeof v==="string"&&v.length>0&&!/[\r\n]/.test(v)))
      throw Error("Dedicated ECS workload identity unavailable");
    return {accessKeyId:value.AccessKeyId,secretAccessKey:value.SecretAccessKey,sessionToken:value.Token,expiration};
  };
}
export function createRetailFulfilmentTransport({env=process.env,loadSdk=()=>import("@aws-sdk/client-dynamodb"),fetcher=globalThis.fetch}={}){
  if(env.NODE_ENV!=="production"||env.RETAIL_FULFILMENT_QUEUE_ENABLED!=="true"||
     env.LOCAL_PORTAL_MODE==="true"||env.BROWSER_VALIDATION_MODE==="true"||
     env.PORTAL_VALIDATION_MODE==="true")return disabled();
  // Workload credentials must be supplied by an approved runtime identity.
  // Never accept persistent environment access keys.
  if(["AWS_ACCESS_KEY_ID","AWS_SECRET_ACCESS_KEY","AWS_SESSION_TOKEN","AWS_PROFILE","AWS_DEFAULT_PROFILE",
      "AWS_WEB_IDENTITY_TOKEN_FILE","AWS_ROLE_ARN","AWS_CONTAINER_CREDENTIALS_FULL_URI","AWS_CONTAINER_AUTHORIZATION_TOKEN",
      "AWS_CONTAINER_AUTHORIZATION_TOKEN_FILE","AWS_ENDPOINT_URL","AWS_ENDPOINT_URL_DYNAMODB"].some(key=>env[key])||
     !ECS_PATH.test(env.AWS_CONTAINER_CREDENTIALS_RELATIVE_URI||"")||typeof fetcher!=="function")return disabled();
  const credentials=ecsCredentials(env.AWS_CONTAINER_CREDENTIALS_RELATIVE_URI,fetcher);
  let connection;
  return {enabled:true,queryItemPage:async input=>{
    if(JSON.stringify(input)!==JSON.stringify(QUERY))throw Error("Retail queue request outside fixed query contract");
    if(!connection){
      connection=Promise.resolve().then(loadSdk).then(({DynamoDBClient,QueryCommand})=>{
        if(typeof DynamoDBClient!=="function"||typeof QueryCommand!=="function")throw Error("SDK unavailable");
        return {client:new DynamoDBClient({region:REGION,maxAttempts:2,credentials,endpoint:"https://dynamodb.eu-north-1.amazonaws.com",ignoreConfiguredEndpointUrls:true}),QueryCommand};
      }).catch(error=>{connection=undefined;throw error;});
    }
    const {client,QueryCommand}=await connection;
    return client.send(new QueryCommand(structuredClone(QUERY)),{abortSignal:AbortSignal.timeout(5000)});
  }};
}
