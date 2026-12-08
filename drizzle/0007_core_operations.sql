CREATE TABLE core_operations (
  id TEXT PRIMARY KEY,
  version INTEGER NOT NULL DEFAULT 0,
  state TEXT NOT NULL CHECK (json_valid(state) AND length(state) < 800000),
  next_due INTEGER,
  commit_token TEXT NOT NULL DEFAULT '',
  test_only INTEGER NOT NULL DEFAULT 1 CHECK (test_only IN (0,1)),
  CHECK (id = json_extract(state, '$.id'))
);
--> statement-breakpoint
CREATE INDEX core_operations_due ON core_operations(next_due) WHERE next_due IS NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX core_single_live ON core_operations((1))
  WHERE test_only=0 AND json_extract(state,'$.phase') IN ('scheduled','active','paused','verification');
--> statement-breakpoint
CREATE TABLE core_commands (
  op TEXT NOT NULL REFERENCES core_operations(id),
  actor TEXT NOT NULL,
  id TEXT NOT NULL,
  request_hash TEXT NOT NULL,
  receipt TEXT NOT NULL CHECK (json_valid(receipt)),
  PRIMARY KEY(op,actor,id)
);
--> statement-breakpoint
CREATE TABLE core_events (
  op TEXT NOT NULL REFERENCES core_operations(id),
  version INTEGER NOT NULL,
  number INTEGER NOT NULL,
  type TEXT NOT NULL,
  actor TEXT NOT NULL,
  at INTEGER NOT NULL,
  detail TEXT NOT NULL CHECK (json_valid(detail)),
  PRIMARY KEY(op,version,number)
);
--> statement-breakpoint
CREATE TABLE core_test_accounts (
  id TEXT PRIMARY KEY, op TEXT NOT NULL REFERENCES core_operations(id),
  designation TEXT NOT NULL UNIQUE, code_digest TEXT NOT NULL, codename TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin','agent'))
);
--> statement-breakpoint
CREATE TABLE core_test_sessions (
  token TEXT PRIMARY KEY, actor TEXT NOT NULL REFERENCES core_test_accounts(id), expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE core_due_failures (
  op TEXT PRIMARY KEY REFERENCES core_operations(id),
  attempts INTEGER NOT NULL DEFAULT 1, failed_at INTEGER NOT NULL, retry_at INTEGER NOT NULL,
  reason TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE core_test_grants (
  id TEXT PRIMARY KEY, used INTEGER NOT NULL
);
