import hashlib
import json
import unittest
from decimal import Decimal
from pathlib import Path
from index import make_handler, DynamoSessionStore, lambda_handler

NOW = 1800000000
TOKEN = "a" * 43
EPOCH = "b" * 64
ACCOUNT = "123456789012"
ROLES = {k: "arn:aws:iam::" + ACCOUNT + ":role/candidate-" + k for k in ("issuer", "reader", "revoker")}


class Memory:
    def __init__(self): self.rows = {}
    def create(self, row):
        if row["sessionKey"] in self.rows: raise RuntimeError("collision")
        self.rows[row["sessionKey"]] = dict(row)
    def get(self, key): return self.rows.get(key)
    def revoke(self, key, tenant, subject, now):
        row = self.rows.get(key)
        if row and row["tenant"] == tenant and row["subject"] == subject and row["state"] == "active" and row["expiresAt"] > now:
            row["state"] = "revoked"
            return True
        return False


def event(action, body, caller=None):
    role = caller or {"issue": "issuer", "resolve": "reader", "revoke": "revoker"}[action]
    path = "/v1/session/" + action
    return {"version": "2.0", "routeKey": "POST " + path, "rawPath": path, "rawQueryString": "",
            "isBase64Encoded": False, "body": json.dumps(body),
            "requestContext": {"http": {"method": "POST"}, "authorizer": {"iam": {
                "accountId": ACCOUNT, "userArn": "arn:aws:sts::" + ACCOUNT + ":assumed-role/candidate-" + role + "/session"}}}}


class CandidateTest(unittest.TestCase):
    def setUp(self):
        self.store = Memory()
        self.now = NOW
        self.handler = make_handler(self.store, ROLES, enabled=True, clock=lambda: self.now, random_token=lambda: TOKEN, epoch=EPOCH)
        self.assertion = {"tenant": "tenant-a", "subject": "subject-a", "role": "employee", "mfaAt": NOW,
                          "identityEvidenceId": "receipt-1", "customerAccountId": None, "authorityExpiresAt": NOW+1800}
        self.lookup = {"tenant": "tenant-a", "subject": "subject-a", "role": "employee", "sessionToken": TOKEN}
    def call(self, action, body, caller=None):
        return self.handler(event(action, body, caller))
    def issue(self):
        self.assertEqual(self.call("issue", self.assertion)["statusCode"], 201)
    def test_default_disabled(self):
        self.assertEqual(make_handler(self.store, ROLES)(event("issue", self.assertion))["statusCode"], 503)
        self.assertEqual(lambda_handler({}, None)["statusCode"], 503)
    def test_no_plaintext_token_and_success(self):
        self.issue()
        self.assertNotIn(TOKEN, repr(self.store.rows))
        row = self.store.rows[hashlib.sha256((EPOCH + ":" + TOKEN).encode()).hexdigest()]
        row["expiresAt"] = Decimal(row["expiresAt"])
        r = self.call("resolve", self.lookup)
        self.assertEqual(r["statusCode"], 200)
        self.assertEqual(json.loads(r["body"])["role"], "employee")
        self.assertEqual(r["headers"]["cache-control"], "no-store")
    def test_spoofed_headers_and_wrong_service(self):
        e = event("issue", self.assertion)
        e["requestContext"].pop("authorizer")
        e["headers"] = {"x-ms-client-principal": "fake", "authorization": "fake"}
        self.assertEqual(self.handler(e)["statusCode"], 403)
        self.assertEqual(self.call("issue", self.assertion, "reader")["statusCode"], 403)
        self.assertFalse(self.store.rows)
    def test_wrong_account_and_role_prefix(self):
        for arn in ("arn:aws:sts::999999999999:assumed-role/candidate-issuer/session",
                    "arn:aws:sts::123456789012:assumed-role/candidate-issuer-extra/session"):
            e = event("issue", self.assertion)
            e["requestContext"]["authorizer"]["iam"]["userArn"] = arn
            self.assertEqual(self.handler(e)["statusCode"], 403)
    def test_cross_tenant_role_and_subject(self):
        self.issue()
        for field, value in (("tenant", "other"), ("subject", "other"), ("role", "admin")):
            self.assertEqual(self.call("resolve", {**self.lookup, field: value})["statusCode"], 403)
    def test_expiry_without_ttl_deletion(self):
        self.issue()
        self.now += 900
        self.assertEqual(self.call("resolve", self.lookup)["statusCode"], 403)
    def test_session_never_outlives_authority(self):
        result = self.call("issue", {**self.assertion, "authorityExpiresAt": NOW+15})
        self.assertEqual(result["statusCode"], 201)
        self.assertEqual(json.loads(result["body"])["expiresAt"], NOW+15)
        self.now = NOW+14
        self.assertEqual(self.call("resolve", self.lookup)["statusCode"], 200)
        self.now = NOW+15
        self.assertEqual(self.call("resolve", self.lookup)["statusCode"], 403)

    def test_missing_invalid_or_corrupt_authority_denies(self):
        for expiry in (NOW, NOW-1, True, "1800000015", None, NOW+0.5):
            self.assertEqual(self.call("issue", {**self.assertion, "authorityExpiresAt": expiry})["statusCode"], 400)
        missing = {k: v for k, v in self.assertion.items() if k != "authorityExpiresAt"}
        self.assertEqual(self.call("issue", missing)["statusCode"], 400)
        self.issue()
        row = next(iter(self.store.rows.values()))
        row["authorityExpiresAt"] = Decimal(NOW+10)
        self.assertEqual(self.call("resolve", self.lookup)["statusCode"], 403)
        row["authorityExpiresAt"] = Decimal("NaN")
        self.assertEqual(self.call("resolve", self.lookup)["statusCode"], 403)
        del row["authorityExpiresAt"]
        self.assertEqual(self.call("resolve", self.lookup)["statusCode"], 403)

    def test_slow_storage_never_returns_expired_authority(self):
        original = self.store.create
        def slow_create(row):
            original(row)
            self.now = NOW + 15
        self.store.create = slow_create
        result = self.call("issue", {**self.assertion, "authorityExpiresAt": NOW+15})
        self.assertEqual(result["statusCode"], 503)
        self.assertNotIn(TOKEN, result["body"])
        self.store.rows.clear()
        self.store.create = original
        self.now = NOW
        self.issue()
        original_get = self.store.get
        def slow_get(key):
            row = original_get(key)
            self.now = NOW + 900
            return row
        self.store.get = slow_get
        self.assertEqual(self.call("resolve", self.lookup)["statusCode"], 403)

    def test_corrupt_persisted_scope_or_session_lifetime_denied(self):
        self.issue()
        row = next(iter(self.store.rows.values()))
        original = dict(row)
        for patch in ({"sessionKey": "wrong"}, {"issuedAt": NOW+1},
                      {"issuedAt": NOW-1}, {"identityEvidenceId": None},
                      {"customerAccountId": "wrong-account"}):
            row.clear()
            row.update(original)
            row.update(patch)
            self.assertEqual(self.call("resolve", self.lookup)["statusCode"], 403)
        row.clear()
        row.update(original)
        del row["customerAccountId"]
        self.assertEqual(self.call("resolve", self.lookup)["statusCode"], 403)
        self.store.rows.clear()
        self.assertEqual(self.call("issue", {**self.assertion, "role": "customer",
                         "customerAccountId": "account-a"})["statusCode"], 201)
        row = next(iter(self.store.rows.values()))
        row["customerAccountId"] = None
        self.assertEqual(self.call("resolve", {**self.lookup, "role": "customer"})["statusCode"], 403)

    def test_revoke_and_wrong_tenant(self):
        self.issue()
        payload = {k: v for k, v in self.lookup.items() if k != "role"}
        self.assertEqual(self.call("revoke", {**payload, "tenant": "other"})["statusCode"], 200)
        self.assertEqual(self.call("resolve", self.lookup)["statusCode"], 200)
        self.assertEqual(self.call("revoke", payload)["statusCode"], 200)
        self.assertEqual(self.call("resolve", self.lookup)["statusCode"], 403)
    def test_mfa_and_linkage(self):
        for assertion in ({**self.assertion, "mfaAt": NOW-301}, {**self.assertion, "mfaAt": NOW+1},
                          {**self.assertion, "role": "customer"}, {**self.assertion, "customerAccountId": "account"},
                          {**self.assertion, "role": ["admin"]}, {**self.assertion, "mfaAt": True}):
            self.assertEqual(self.call("issue", assertion)["statusCode"], 400)
        self.assertFalse(self.store.rows)
    def test_customer_linkage(self):
        self.assertEqual(self.call("issue", {**self.assertion, "role": "customer", "customerAccountId": "account-a"})["statusCode"], 201)
        self.assertEqual(self.call("resolve", {**self.lookup, "role": "customer"})["statusCode"], 200)
    def test_duplicate_keys_query_and_path(self):
        e = event("issue", self.assertion)
        e["body"] = '{"role":"employee","role":"admin"}'
        self.assertEqual(self.handler(e)["statusCode"], 400)
        e = event("issue", self.assertion)
        e["rawQueryString"] = "token=secret"
        self.assertEqual(self.handler(e)["statusCode"], 400)
        e = event("issue", self.assertion)
        e["rawPath"] = "/unexpected"
        self.assertEqual(self.handler(e)["statusCode"], 404)
    def test_storage_failure_and_collision(self):
        self.issue()
        self.assertEqual(self.call("issue", self.assertion)["statusCode"], 503)
        self.store.get = lambda _: (_ for _ in ()).throw(RuntimeError("private detail"))
        r = self.call("resolve", self.lookup)
        self.assertEqual(r["statusCode"], 503)
        self.assertNotIn("private detail", r["body"])

    def test_storage_runtime_errors_are_not_reported_as_invalid_requests(self):
        no_role = {k: v for k, v in self.lookup.items() if k != "role"}
        for action, method, payload in (("issue", "create", self.assertion),
                                        ("resolve", "get", self.lookup),
                                        ("revoke", "revoke", no_role)):
            with self.subTest(action=action):
                def unavailable(*_):
                    raise TypeError("internal adapter diagnostic")
                original = getattr(self.store, method)
                setattr(self.store, method, unavailable)
                try:
                    result = self.call(action, payload)
                    self.assertEqual(result["statusCode"], 503)
                    self.assertEqual(json.loads(result["body"]), {"error": "session_service_unavailable"})
                    self.assertEqual(result["headers"]["cache-control"], "no-store")
                finally:
                    setattr(self.store, method, original)

    def test_adapter_consistency_and_condition(self):
        class Table:
            def put_item(self, **kw): self.put = kw
            def get_item(self, **kw): self.read = kw; return {}
            def update_item(self, **kw): self.update = kw
        t = Table()
        s = DynamoSessionStore(t)
        s.create({"sessionKey": "key"})
        s.get("key")
        s.revoke("key", "tenant", "subject", NOW)
        self.assertIn("attribute_not_exists", t.put["ConditionExpression"])
        self.assertIs(t.read["ConsistentRead"], True)
        self.assertIn("tenant = :tenant AND subject = :subject", t.update["ConditionExpression"])
    def test_restored_rows_cannot_resurrect_old_sessions_after_epoch_rotation(self):
        self.issue()
        restored = Memory()
        restored.rows = {k: dict(v) for k, v in self.store.rows.items()}
        rotated = make_handler(restored, ROLES, enabled=True, clock=lambda: self.now, epoch="c"*64)
        self.assertEqual(rotated(event("resolve", self.lookup))["statusCode"], 403)
        missing = make_handler(restored, ROLES, enabled=True, clock=lambda: self.now)
        self.assertEqual(missing(event("resolve", self.lookup))["statusCode"], 503)
        self.assertEqual(self.handler(event("resolve", self.lookup))["statusCode"], 200)

    def test_template_is_source_only(self):
        root = Path(__file__).resolve().parents[2]
        t = json.loads((root / "infra/aws/portal-serverless-session-candidate.json").read_text())
        self.assertEqual(t["Conditions"]["ActivationReviewed"], {"Fn::Equals": ["source-only", "activation-authorized"]})
        self.assertTrue(all(r["Condition"] == "ActivationReviewed" for r in t["Resources"].values()))
        self.assertEqual(t["Resources"]["SessionFunction"]["Properties"]["Environment"]["Variables"]["CANDIDATE_ENABLED"], "false")
        routes = [r["Properties"] for r in t["Resources"].values() if r["Type"] == "AWS::ApiGatewayV2::Route"]
        self.assertEqual(len(routes), 3)
        self.assertTrue(all(r["AuthorizationType"] == "AWS_IAM" for r in routes))
        self.assertFalse(any(r["Type"] in ("AWS::ApiGatewayV2::ApiMapping", "AWS::Route53::RecordSet", "AWS::RDS::DBInstance") for r in t["Resources"].values()))

if __name__ == "__main__":
    unittest.main()
