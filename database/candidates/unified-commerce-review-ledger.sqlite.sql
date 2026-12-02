-- Candidate only: not in automatically discovered production migrations.
CREATE TABLE IF NOT EXISTS commerce_review_intent_candidates (
 customer_id TEXT COLLATE BINARY NOT NULL,
 request_id TEXT COLLATE BINARY NOT NULL,
 fingerprint TEXT NOT NULL CHECK(length(fingerprint)=64),
 review_state TEXT NOT NULL CHECK(review_state IN ('checkout_review','split_review_required')),
 expires_at TEXT NOT NULL,
 intent_id TEXT UNIQUE,
 PRIMARY KEY(customer_id,request_id)
);
CREATE TABLE IF NOT EXISTS commerce_review_intent_audit_candidates (
 intent_id TEXT PRIMARY KEY REFERENCES commerce_review_intent_candidates(intent_id),
 event_type TEXT NOT NULL CHECK(event_type='non_binding_intent_recorded'),
 recorded_at TEXT NOT NULL
);
