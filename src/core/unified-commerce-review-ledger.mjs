import { randomUUID } from "node:crypto";
import { bindUnifiedCommerceReview, revalidateUnifiedCommerceReview } from "./unified-commerce-review-binding.mjs";

// Non-binding persistence candidate only. The transaction callback must use
// one trusted SERIALIZABLE / BEGIN IMMEDIATE executor. Neither the caller's
// identity nor the authoritative offer/release snapshot may originate in HTTP
// request JSON. No production route or default database import exists.
export function createUnifiedCommerceReviewLedger({ transaction, clock = Date.now }) {
  if (typeof transaction !== "function" || typeof clock !== "function") throw Error("trusted transaction required");
  const effects = {bindingOrderCreated:false,paymentStarted:false,stockReserved:false,invoiceCreated:false};
  const deny = reason => Object.freeze({state:"blocked",reason,...effects});
  const select = "SELECT customer_id,request_id,fingerprint,review_state,expires_at,intent_id FROM commerce_review_intent_candidates WHERE customer_id=? AND request_id=?";
  const stored = row => ({
    state:"review_bound", customerId:row.customer_id,idempotencyKey:row.request_id,
    fingerprint:row.fingerprint,reviewState:row.review_state,expiresAt:Number(row.expires_at)
  });
  const receipt = (row,replayed) => Object.freeze({state:row.intent_id?"non_binding_intent_recorded":"review_persisted",intentId:row.intent_id??null,expiresAt:Number(row.expires_at),replayed,...effects});
  return Object.freeze({
    async saveReview(authority) {
      try {
        return await transaction(async tx => {
          const now = clock();
          const review = bindUnifiedCommerceReview(authority,now);
          if(review.state !== "review_bound") return deny(review.reason);
          const key = [review.customerId,review.idempotencyKey];
          const prior = await tx.one(select,key);
          if(prior) {
            if(revalidateUnifiedCommerceReview(stored(prior),authority,now).state !== "review_revalidated") return deny("review_changed_or_expired");
            return receipt(prior,true);
          }
          const inserted = await tx.run("INSERT INTO commerce_review_intent_candidates(customer_id,request_id,fingerprint,review_state,expires_at,intent_id) VALUES(?,?,?,?,?,NULL)",[...key,review.fingerprint,review.reviewState,String(review.expiresAt)]);
          if(Number(inserted.changes)!==1) throw Error("review insert failed");
          return receipt({expires_at:String(review.expiresAt),intent_id:null},false);
        });
      } catch { return deny("review_persistence_unconfirmed"); }
    },
    async recordIntent(authority) {
      try {
        return await transaction(async tx => {
          const now=clock();
          const current=bindUnifiedCommerceReview(authority,now);
          if(current.state!=="review_bound") return deny(current.reason);
          const key=[current.customerId,current.idempotencyKey];
          const prior=await tx.one(select,key);
          if(!prior || revalidateUnifiedCommerceReview(stored(prior),authority,now).state!=="review_revalidated") return deny("review_changed_or_expired");
          if(prior.intent_id) return receipt(prior,true);
          const intentId=randomUUID();
          const change=await tx.run("UPDATE commerce_review_intent_candidates SET intent_id=? WHERE customer_id=? AND request_id=? AND fingerprint=? AND intent_id IS NULL",[intentId,...key,current.fingerprint]);
          if(Number(change.changes)!==1) throw Error("intent conflict");
          const audit=await tx.run("INSERT INTO commerce_review_intent_audit_candidates(intent_id,event_type,recorded_at) VALUES(?,?,?)",[intentId,"non_binding_intent_recorded",String(now)]);
          if(Number(audit.changes)!==1) throw Error("audit insert failed");
          return receipt({...prior,intent_id:intentId},false);
        });
      } catch { return deny("intent_persistence_unconfirmed"); }
    }
  });
}
