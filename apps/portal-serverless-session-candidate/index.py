"""Isolated session candidate. Not a replacement for the existing SQL/SSR portal."""
from decimal import Decimal
import hashlib
import json
import os
import re
import secrets
import time

ROLES = frozenset(("customer", "employee", "board", "admin"))
ROUTES = {"POST /v1/session/issue": "issuer", "POST /v1/session/resolve": "reader",
          "POST /v1/session/revoke": "revoker"}
ID = re.compile(r"[A-Za-z0-9][A-Za-z0-9._:-]{0,127}\Z")
TOKEN = re.compile(r"[A-Za-z0-9_-]{43}\Z")
ROLE_ARN = re.compile(r"arn:aws:iam::([0-9]{12}):role/([A-Za-z0-9+=,.@_-]{1,64})\Z")
MAX_TTL = 900
MAX_MFA_AGE = 300


def identifier(value):
    return isinstance(value, str) and ID.fullmatch(value) is not None


def token_key(token, epoch):
    if not isinstance(token, str) or not TOKEN.fullmatch(token):
        raise ValueError("invalid token")
    return hashlib.sha256((epoch + ":" + token).encode("ascii")).hexdigest()


def response(status, payload):
    return {"statusCode": status, "headers": {"content-type": "application/json",
            "cache-control": "no-store", "x-content-type-options": "nosniff",
            "x-robots-tag": "noindex, nofollow, noarchive"},
            "body": json.dumps(payload, separators=(",", ":"))}


def trusted_caller(event, expected_role):
    """Only API Gateway's verified IAM context, never forwarded identity headers."""
    match = ROLE_ARN.fullmatch(expected_role or "")
    if not match:
        return False
    context = event.get("requestContext", {})
    if not isinstance(context, dict):
        return False
    auth = context.get("authorizer", {})
    iam = auth.get("iam", {}) if isinstance(auth, dict) else {}
    if not isinstance(iam, dict):
        return False
    account, role = match.groups()
    arn = iam.get("userArn")
    if iam.get("accountId") != account or not isinstance(arn, str):
        return False
    return re.fullmatch(r"arn:aws:sts::" + account + r":assumed-role/" +
                        re.escape(role) + r"/[A-Za-z0-9+=,.@_-]{2,64}", arn) is not None


class DynamoSessionStore:
    """Dedicated table only. No SQL, legacy tables or commerce writes."""
    def __init__(self, table):
        self.table = table

    def create(self, row):
        self.table.put_item(Item=row, ConditionExpression="attribute_not_exists(sessionKey)")

    def get(self, key):
        return self.table.get_item(Key={"sessionKey": key}, ConsistentRead=True).get("Item")

    def revoke(self, key, tenant, subject, now):
        try:
            self.table.update_item(
                Key={"sessionKey": key},
                UpdateExpression="SET #state = :revoked, revokedAt = :now",
                ConditionExpression="attribute_exists(sessionKey) AND tenant = :tenant AND subject = :subject AND #state = :active AND expiresAt > :now",
                ExpressionAttributeNames={"#state": "state"},
                ExpressionAttributeValues={":revoked": "revoked", ":active": "active",
                                           ":tenant": tenant, ":subject": subject, ":now": now})
            return True
        except Exception as exc:
            if getattr(exc, "response", {}).get("Error", {}).get("Code") == "ConditionalCheckFailedException":
                return False
            raise


def _call_store(operation, *args):
    # Adapter faults are service failures, even if the adapter raises one of
    # the exception types used to reject invalid request input.
    try:
        return operation(*args)
    except Exception:
        raise RuntimeError("session store unavailable") from None


def issue_fields(body, now):
    # The issuer is a separately approved identity broker, not a browser.
    # The broker must validate Entra identity, role grants and MFA independently.
    keys = {"tenant", "subject", "role", "mfaAt", "identityEvidenceId", "customerAccountId", "authorityExpiresAt"}
    if set(body) != keys:
        raise ValueError("invalid assertion")
    tenant, subject, role = body["tenant"], body["subject"], body["role"]
    mfa, evidence, account = body["mfaAt"], body["identityEvidenceId"], body["customerAccountId"]
    if not all(identifier(x) for x in (tenant, subject, evidence)) or not isinstance(role, str) or role not in ROLES:
        raise ValueError("invalid assertion")
    if type(mfa) is not int or not now - MAX_MFA_AGE <= mfa <= now:
        raise ValueError("stale MFA")
    authority_expiry = body["authorityExpiresAt"]
    if type(authority_expiry) is not int or not now < authority_expiry <= 253402300799:
        raise ValueError("invalid authority expiry")
    if (role == "customer" and not identifier(account)) or (role != "customer" and account is not None):
        raise ValueError("invalid customer linkage")
    return {"tenant": tenant, "subject": subject, "role": role, "mfaAt": mfa,
            "identityEvidenceId": evidence, "customerAccountId": account, "authorityExpiresAt": authority_expiry}


def stored_timestamp(value):
    # DynamoDB returns Decimal for numbers; reject booleans, fractions and non-finite values.
    if type(value) is int:
        return 0 < value <= 253402300799
    return isinstance(value, Decimal) and value.is_finite() and 0 < value <= 253402300799 and value == value.to_integral_value()


def make_handler(store, roles, *, enabled=False, clock=time.time, random_token=None, epoch=None):
    """Disabled unless a reviewed activation explicitly enables it.
    IAM assertions are service-to-service only; not an end-user login implementation.
    """
    def handle(event, _context=None):
        if not enabled:
            return response(503, {"error": "candidate_disabled"})
        if not isinstance(epoch, str) or not re.fullmatch(r"[a-f0-9]{64}", epoch):
            return response(503, {"error": "candidate_recovery_epoch_missing"})
        try:
            if (set(roles) != {"issuer", "reader", "revoker"}
                or any(not isinstance(v, str) or not ROLE_ARN.fullmatch(v) for v in roles.values())
                or len(set(roles.values())) != 3):
                return response(503, {"error": "candidate_unconfigured"})
            if not isinstance(event, dict) or event.get("version") != "2.0":
                return response(400, {"error": "invalid_request"})
            route = event.get("routeKey")
            if not isinstance(route, str) or route not in ROUTES:
                return response(404, {"error": "not_found"})
            http = event.get("requestContext", {}).get("http", {})
            if http.get("method") != "POST" or event.get("rawPath") != route.split(" ", 1)[1]:
                return response(404, {"error": "not_found"})
            if not trusted_caller(event, roles[ROUTES[route]]):
                return response(403, {"error": "forbidden"})
            if event.get("isBase64Encoded") is not False or event.get("rawQueryString") != "":
                return response(400, {"error": "invalid_request"})
            raw = event.get("body")
            if not isinstance(raw, str) or len(raw.encode("utf-8")) > 4096:
                return response(400, {"error": "invalid_request"})
            def unique_pairs(pairs):
                out = {}
                for key, value in pairs:
                    if key in out:
                        raise ValueError("duplicate field")
                    out[key] = value
                return out
            body = json.loads(raw, object_pairs_hook=unique_pairs)
            if not isinstance(body, dict):
                return response(400, {"error": "invalid_request"})
            now = int(clock())
            if route.endswith("/issue"):
                fields = issue_fields(body, now)
                token = (random_token or (lambda: secrets.token_urlsafe(32)))()
                expires = min(now + MAX_TTL, fields["authorityExpiresAt"])
                _call_store(store.create, {"sessionKey": token_key(token, epoch), **fields, "state": "active",
                              "issuedAt": now, "expiresAt": expires})
                completed_at = int(clock())
                if not now <= completed_at < expires:
                    return response(503, {"error": "session_service_unavailable"})
                return response(201, {"sessionToken": token, "expiresAt": expires})
            required = {"sessionToken", "tenant", "subject", "role"} if route.endswith("/resolve") else {"sessionToken", "tenant", "subject"}
            if set(body) != required or not all(identifier(body[k]) for k in ("tenant", "subject")):
                return response(400, {"error": "invalid_request"})
            key = token_key(body["sessionToken"], epoch)
            if route.endswith("/revoke"):
                _call_store(store.revoke, key, body["tenant"], body["subject"], now)
                # Same response for nonexistent, expired, cross-tenant or already revoked token.
                return response(200, {"processed": True})
            role = body["role"]
            if not isinstance(role, str) or role not in ROLES:
                return response(400, {"error": "invalid_request"})
            row = _call_store(store.get, key)
            resolved_at = int(clock())
            if (resolved_at < now or not isinstance(row, dict) or row.get("state") != "active"
                or row.get("tenant") != body["tenant"] or row.get("subject") != body["subject"]
                or row.get("role") != role
                or not stored_timestamp(row.get("expiresAt"))
                or not stored_timestamp(row.get("authorityExpiresAt"))
                or row.get("sessionKey") != key
                or not stored_timestamp(row.get("issuedAt"))
                or not row["issuedAt"] <= now
                or not resolved_at < row["expiresAt"] <= min(row["authorityExpiresAt"], row["issuedAt"] + MAX_TTL)
                or not identifier(row.get("identityEvidenceId"))
                or "customerAccountId" not in row
                or (role == "customer" and not identifier(row["customerAccountId"]))
                or (role != "customer" and row["customerAccountId"] is not None)):
                return response(403, {"error": "forbidden"})
            return response(200, {"tenant": row["tenant"], "subject": row["subject"],
                                  "role": row["role"], "expiresAt": int(row["expiresAt"]),
                                  "customerAccountId": row.get("customerAccountId")})
        except (ValueError, TypeError, KeyError, AttributeError, OverflowError):
            return response(400, {"error": "invalid_request"})
        except Exception:
            # Never log bearer tokens, customer identifiers, or exception details.
            return response(503, {"error": "session_service_unavailable"})
    return handle


def lambda_handler(event, context):
    if os.environ.get("CANDIDATE_ENABLED") != "true":
        return response(503, {"error": "candidate_disabled"})
    table_name = os.environ.get("SESSION_TABLE", "")
    if not table_name.startswith("novapharm-isolated-portal-candidate-"):
        return response(503, {"error": "candidate_unconfigured"})
    try:
        import boto3
        store = DynamoSessionStore(boto3.resource("dynamodb").Table(table_name))
        roles = {k: os.environ.get(k.upper() + "_ROLE_ARN", "") for k in ("issuer", "reader", "revoker")}
        return make_handler(store, roles, enabled=True, epoch=os.environ.get("SESSION_RECOVERY_EPOCH"))(event, context)
    except Exception:
        return response(503, {"error": "session_service_unavailable"})
