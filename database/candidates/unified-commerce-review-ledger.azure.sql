-- Candidate only: not in automatically discovered production migrations.
IF OBJECT_ID(N'dbo.commerce_review_intent_candidates', N'U') IS NULL
CREATE TABLE dbo.commerce_review_intent_candidates (
 customer_id nvarchar(128) COLLATE Latin1_General_100_BIN2 NOT NULL,
 request_id nvarchar(36) COLLATE Latin1_General_100_BIN2 NOT NULL,
 fingerprint char(64) NOT NULL,
 review_state varchar(32) NOT NULL CHECK(review_state IN ('checkout_review','split_review_required')),
 expires_at varchar(16) NOT NULL,
 intent_id varchar(36) NULL,
 PRIMARY KEY(customer_id,request_id)
);
GO
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name=N'IX_commerce_review_intent_candidates_intent' AND object_id=OBJECT_ID(N'dbo.commerce_review_intent_candidates'))
CREATE UNIQUE INDEX IX_commerce_review_intent_candidates_intent ON dbo.commerce_review_intent_candidates(intent_id) WHERE intent_id IS NOT NULL;
GO
IF OBJECT_ID(N'dbo.commerce_review_intent_audit_candidates', N'U') IS NULL
CREATE TABLE dbo.commerce_review_intent_audit_candidates (
 intent_id varchar(36) NOT NULL PRIMARY KEY,
 event_type varchar(40) NOT NULL CHECK(event_type='non_binding_intent_recorded'),
 recorded_at varchar(16) NOT NULL
);
GO
