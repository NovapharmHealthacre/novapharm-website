-- Candidate only. Not in the automatically discovered migration directory.
-- Apply only to a separately approved database via a migration principal.
CREATE TABLE dbo.workforce_exchange_ledger (
 digest char(64) COLLATE Latin1_General_100_BIN2 NOT NULL PRIMARY KEY,
 retain_until bigint NOT NULL
);
CREATE TABLE dbo.workforce_session_family (
 digest char(64) COLLATE Latin1_General_100_BIN2 NOT NULL PRIMARY KEY,
 absolute_until bigint NOT NULL,
 revoked bit NOT NULL DEFAULT 0
);
CREATE TABLE dbo.workforce_session_handle (
 digest char(64) COLLATE Latin1_General_100_BIN2 NOT NULL PRIMARY KEY,
 family char(64) COLLATE Latin1_General_100_BIN2 NOT NULL REFERENCES dbo.workforce_session_family(digest),
 active bit NOT NULL,
 payload nvarchar(max) NOT NULL CHECK (ISJSON(payload)=1)
);
CREATE UNIQUE INDEX workforce_one_active_handle ON dbo.workforce_session_handle(family) WHERE active=1;
-- Reviewed runtime identity needs only SELECT/INSERT on these three tables,
-- and UPDATE on the family/handle tables; never DDL or a master login.
