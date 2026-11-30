"""Read-only bounded paid retail queue; no stock or dispatch authority."""
import json
import re

TABLE = "novapharm-production-nutraxin-payment-ledger"
PARTITION = "FULFILMENT#RETAIL"
ORDER = re.compile(r"NUT-[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}")
SKU = re.compile(r"(?:NUT-UK-[A-Z0-9-]{1,80}|NP-CP-(?:[0-9]{8}|[0-9]{12}|[0-9]{13}|[0-9]{14}))")
def require(condition):
    if not condition:
        raise ValueError("Invalid retail projection")
def money(n):
    return type(n) is int and 0 <= n <= 9007199254740991
def project(row):
    order = row["orderId"]["S"]
    status = row["status"]["S"]
    require(ORDER.fullmatch(order) and row["pk"] == {"S": PARTITION}
            and row["sk"] == {"S": "ORDER#" + order} and row["paymentStatus"] == {"S":"PAID"}
            and row["stockAllocated"] == {"BOOL": False} and row["dispatchAuthorised"] == {"BOOL": False}
            and status in ("AWAITING_WAREHOUSE_REVIEW", "RECONCILIATION_REQUIRED"))
    if status == "RECONCILIATION_REQUIRED":
        return {"orderId": order, "status": status, "lines": []}
    m = json.loads(row["manifestJson"]["S"])
    require(m["currency"] == "GBP" and all(money(m[k]) for k in ("totalGrossMinor","shippingGrossMinor","taxMinor"))
            and m["taxMinor"] <= m["totalGrossMinor"] and isinstance(m["lines"],list) and 1 <= len(m["lines"]) <= 20)
    lines = []; seen = set()
    for line in m["lines"]:
        sku, name, qty, gross = (line[k] for k in ("sku","name","quantity","grossMinor"))
        require(SKU.fullmatch(sku) and sku not in seen and isinstance(name,str)
                and 3 <= len(name) <= 120 and not any(ord(c)<32 or ord(c)==127 for c in name)
                and type(qty) is int and 1 <= qty <= 10000 and money(gross) and gross > 0)
        seen.add(sku)
        lines.append({"sku":sku,"name":name,"quantity":qty,"grossMinor":gross})
    require(sum(x["grossMinor"] for x in lines)+m["shippingGrossMinor"] == m["totalGrossMinor"])
    return {"orderId":order,"status":status,"lines":lines}
def read_queue(ddb):
    page=ddb.query(TableName=TABLE,KeyConditionExpression="pk = :partition",
        ExpressionAttributeValues={":partition":{"S":PARTITION}},
        ProjectionExpression="pk,sk,orderId,paymentStatus,#s,stockAllocated,dispatchAuthorised,manifestJson",
        ExpressionAttributeNames={"#s":"status"},ConsistentRead=True,Limit=30)
    require(isinstance(page.get("Items"),list) and len(page["Items"])<=30)
    orders=[project(row) for row in page["Items"]]
    require(len({x["orderId"] for x in orders})==len(orders))
    return {"state":"observed","orders":orders,"truncated":bool(page.get("LastEvaluatedKey")),
            "stockAllocationAuthority":False,"dispatchAuthority":False}
