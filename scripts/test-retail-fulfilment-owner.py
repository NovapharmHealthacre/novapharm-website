import importlib.util, json, pathlib, unittest
from types import SimpleNamespace
ROOT=pathlib.Path(__file__).resolve().parents[1]/"infra"/"aws"
def load(name):
    spec=importlib.util.spec_from_file_location(name,ROOT/(name+".py"))
    mod=importlib.util.module_from_spec(spec);spec.loader.exec_module(mod);return mod
reader=load("retail-fulfilment-owner-reader")
api=load("retail-fulfilment-owner-api")
founder=load("intelligence-founder-session-api")
class Tests(unittest.TestCase):
    def test_query_projection(self):
        order="NUT-12345678-1234-4234-8234-123456789abc"
        row={"pk":{"S":"FULFILMENT#RETAIL"},"sk":{"S":"ORDER#"+order},"orderId":{"S":order},
             "paymentStatus":{"S":"PAID"},"status":{"S":"AWAITING_WAREHOUSE_REVIEW"},
             "stockAllocated":{"BOOL":False},"dispatchAuthorised":{"BOOL":False},
             "customerEmail":{"S":"must-not-leak@example.invalid"},
             "manifestJson":{"S":json.dumps({"currency":"GBP","totalGrossMinor":2449,"shippingGrossMinor":449,"taxMinor":333,
                 "lines":[{"sku":"NUT-UK-MAG","name":"Magnesium","quantity":2,"grossMinor":2000,"secret":"not allowed"}]})}}
        def query(**kwargs):
            self.assertEqual(kwargs["ExpressionAttributeValues"],{":partition":{"S":"FULFILMENT#RETAIL"}})
            self.assertEqual(kwargs["Limit"],30)
            self.assertTrue(kwargs["ConsistentRead"])
            return {"Items":[row]}
        r=reader.read_queue(SimpleNamespace(query=query))
        self.assertEqual(r["orders"][0]["lines"][0]["quantity"],2)
        self.assertNotIn("must-not-leak",json.dumps(r))
        self.assertNotIn("secret",json.dumps(r))
        row["dispatchAuthorised"]={"BOOL":True}
        with self.assertRaises(ValueError):reader.read_queue(SimpleNamespace(query=query))
    def test_missing_auth_and_disabled(self):
        args=dict(now=1000,cognito=None,dynamodb=None,founder=founder,reader=reader)
        self.assertEqual(api.handle({},**args)["statusCode"],401)
        event={"version":"2.0","requestContext":{"apiId":founder.API_ID,"domainName":founder.DOMAIN,"routeKey":"GET "+api.ROUTE,"http":{"method":"GET","path":api.ROUTE}}}
        self.assertEqual(api.handle(event,**args)["statusCode"],503)
        self.assertEqual(api.handle(event,enabled=True,expected_subject="synthetic-subject",**args)["statusCode"],401)
    def test_fresh_owner_entitlement_and_atomic_audit(self):
        import hashlib
        token="a"*43
        subject="synthetic-owner-subject"
        now=2000
        digest=hashlib.sha256(token.encode("ascii")).hexdigest()
        event={"version":"2.0","cookies":[founder.COOKIE+"="+token],"requestContext":{"apiId":founder.API_ID,"domainName":founder.DOMAIN,"routeKey":"GET "+api.ROUTE,"http":{"method":"GET","path":api.ROUTE}}}
        row={"status":founder.s("active"),"tokenHash":founder.s(digest),"scope":founder.s(founder.SCOPE),"subject":founder.s(subject),"identityProvider":founder.s("cognito-oidc"),"mfaAssurance":founder.s("live-mandatory-password-totp-policy"),"issuedEpoch":founder.n(now-10),"ttlEpoch":founder.n(now+1000)}
        reads=[]; audits=[]; groups=[True,True]; fail_audit=[False]; policy_ok=[True]
        class Cognito:
            def admin_get_user(self,**kw):return {"Enabled":True,"UserStatus":"CONFIRMED"}
            def admin_list_groups_for_user(self,**kw):
                return {"Groups":[{"GroupName":api.GROUP if groups.pop(0) else "novapharm-customer-directory-admin"}]}
        class Ddb:
            def get_item(self,**kw):
                self.assert_key=kw["Key"]
                return {"Item":row}
            def transact_write_items(self,**kw):
                if fail_audit[0]:raise RuntimeError("audit unavailable")
                audits.append(kw["TransactItems"])
        def policy(_):
            if not policy_ok[0]:raise ValueError("MFA policy drift")
        fake_founder=SimpleNamespace(**{k:getattr(founder,k) for k in ("gateway","SUBJECT","cookie_token","key","TABLE","SCOPE","TTL","POOL","FOUNDER_EMAIL","s","n")})
        fake_founder.cognito_policy=policy
        fake_founder.user_matches=lambda user,expected: expected==subject
        def read(_):
            reads.append(True)
            return {"state":"observed","orders":[]}
        def call():
            return api.handle(event,now=now,cognito=Cognito(),dynamodb=Ddb(),founder=fake_founder,reader=SimpleNamespace(read_queue=read),enabled=True,expected_subject=subject)
        self.assertEqual(call()["statusCode"],200)
        self.assertEqual(len(audits),1)
        self.assertEqual(audits[0][0]["ConditionCheck"]["Key"],founder.key("FOUNDER_SESSION#"+digest))
        self.assertTrue(audits[0][1]["Put"]["Item"]["PK"]["S"].startswith("RETAIL_FULFILMENT_AUDIT#"))
        groups[:]=[False]
        self.assertEqual(call()["statusCode"],403)
        self.assertEqual(len(reads),1)
        groups[:]=[True,False]
        self.assertEqual(call()["statusCode"],403)
        self.assertEqual(len(audits),1)
        groups[:]=[True,True]; fail_audit[0]=True
        self.assertEqual(call()["statusCode"],503)
        self.assertEqual(len(audits),1)
        fail_audit[0]=False; policy_ok[0]=False
        self.assertEqual(call()["statusCode"],503)
        policy_ok[0]=True; row["issuedEpoch"]=founder.n(now-301)
        self.assertEqual(call()["statusCode"],401)
        row["issuedEpoch"]=founder.n(now-10);row["status"]=founder.s("revoked")
        self.assertEqual(call()["statusCode"],401)
        self.assertEqual(len(audits),1)
    def test_template_default_off(self):
        t=json.loads((ROOT/"retail-fulfilment-owner-candidate.json").read_text())
        self.assertEqual(t["Parameters"]["ReleaseEnabled"]["Default"],"false")
        self.assertEqual(t["Parameters"]["RouteEnabled"]["Default"],"false")
        self.assertEqual(t["Resources"]["WarehouseRoute"]["Condition"],"Publish")
        s=t["Resources"]["WarehouseRole"]["Properties"]["Policies"][0]["PolicyDocument"]["Statement"]
        self.assertFalse(any("cognito-idp:ListUsers" in x["Action"] for x in s))
        q=[x for x in s if x["Action"]=="dynamodb:Query"]
        self.assertEqual(len(q),1)
        self.assertEqual(q[0]["Condition"]["ForAllValues:StringEquals"]["dynamodb:LeadingKeys"],["FULFILMENT#RETAIL"])
if __name__=="__main__":unittest.main()
