import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { revalidateUnifiedCommerceReview } from "./unified-commerce-review-binding.mjs";
import { planUnifiedCustomerCommerce } from "./unified-customer-commerce.mjs";

// Synthetic transactional acceptance only. The database is ALWAYS in memory;
// no database paths, injected adapters, real account linking, or payment APIs.
// A production implementation requires an independently reviewed durable
// adapter, authoritative identity/offer loaders and release acceptance.
export function createUnifiedCommerceTransactionFixture() {
  const db = new DatabaseSync(":memory:");
  db.exec(`CREATE TABLE intents (
    customer_id TEXT NOT NULL, request_id TEXT NOT NULL, fingerprint TEXT NOT NULL,
    intent_id TEXT NOT NULL UNIQUE, payload TEXT NOT NULL,
    PRIMARY KEY(customer_id,request_id)
  );
  CREATE TABLE inventory (sku TEXT PRIMARY KEY, available INTEGER NOT NULL CHECK(available>=0));
  CREATE TABLE audit (intent_id TEXT PRIMARY KEY, event TEXT NOT NULL);`);
  const deny = reason => ({state:"blocked",reason,synthetic:true,bindingOrderCreated:false,paymentStarted:false,stockReserved:false,invoiceCreated:false});
  const result = (intentId,replayed) => ({state:"synthetic_intent_committed",intentId,replayed,synthetic:true,bindingOrderCreated:false,paymentStarted:false,stockReserved:false,invoiceCreated:false});
  const validSku = s => typeof s==="string" && /^[A-Za-z0-9._-]{3,80}$/.test(s);
  return Object.freeze({
    seedInventory(sku,quantity) {
      if(!validSku(sku)||!Number.isSafeInteger(quantity)||quantity<0||quantity>10000) throw Error("invalid fixture stock");
      db.prepare("INSERT INTO inventory(sku,available) VALUES (?,?)").run(sku,quantity);
    },
    submit(storedReview,authority,now=Date.now(),{injectFailure=false}={}) {
      // Synthetic identities only; this fixture is not an HTTP handler.
      if(!/^CUS_TEST-[A-Za-z0-9_-]{4,64}$/.test(authority?.customer?.customerId||"")) return deny("synthetic_identity_required");
      const verified = revalidateUnifiedCommerceReview(storedReview,authority,now);
      if(verified.state!=="review_revalidated") return deny(verified.reason);
      const plan = planUnifiedCustomerCommerce(authority);
      const {customerId,idempotencyKey,fingerprint} = verified;
      db.exec("BEGIN IMMEDIATE");
      try {
        const prior=db.prepare("SELECT intent_id,fingerprint FROM intents WHERE customer_id=? AND request_id=?").get(customerId,idempotencyKey);
        if(prior) {
          db.exec("ROLLBACK");
          return prior.fingerprint===fingerprint ? result(prior.intent_id,true) : deny("idempotency_conflict");
        }
        for(const group of plan.groups) for(const line of group.lines) {
          const changed=db.prepare("UPDATE inventory SET available=available-? WHERE sku=? AND available>=?").run(line.quantity,line.sku,line.quantity);
          if(Number(changed.changes)!==1) { db.exec("ROLLBACK"); return deny("fixture_inventory_unavailable"); }
        }
        const intentId=randomUUID();
        db.prepare("INSERT INTO intents VALUES (?,?,?,?,?)").run(customerId,idempotencyKey,fingerprint,intentId,JSON.stringify(plan.groups));
        if(injectFailure) throw Error("fixture failure");
        db.prepare("INSERT INTO audit VALUES (?,?)").run(intentId,"synthetic_intent_committed");
        db.exec("COMMIT");
        return result(intentId,false);
      } catch {
        db.exec("ROLLBACK");
        return deny("fixture_transaction_rolled_back");
      }
    },
    snapshot() {
      return {inventory:db.prepare("SELECT sku,available FROM inventory ORDER BY sku").all().map(x=>({...x})),intents:Number(db.prepare("SELECT count(*) AS n FROM intents").get().n),audit:Number(db.prepare("SELECT count(*) AS n FROM audit").get().n)};
    },
    close(){db.close();}
  });
}
