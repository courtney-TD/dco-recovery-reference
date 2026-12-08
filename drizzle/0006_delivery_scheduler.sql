CREATE TABLE transmission_scheduler_runs (
 id TEXT PRIMARY KEY, source TEXT NOT NULL, started TEXT NOT NULL, finished TEXT,
 status TEXT NOT NULL, issued INTEGER NOT NULL DEFAULT 0, failures INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE INDEX transmission_scheduler_recent ON transmission_scheduler_runs(source,started);
--> statement-breakpoint
CREATE TABLE transmission_scheduler_checks (
 id TEXT PRIMARY KEY, source TEXT NOT NULL, op TEXT NOT NULL, agent TEXT NOT NULL, plan TEXT NOT NULL UNIQUE,
 due TEXT NOT NULL, delivered TEXT, scheduler_run TEXT, copies INTEGER
);
--> statement-breakpoint
CREATE INDEX transmission_scheduler_check_operation ON transmission_scheduler_checks(op,agent);
--> statement-breakpoint
CREATE UNIQUE INDEX transmission_scheduler_check_pending ON transmission_scheduler_checks(source) WHERE delivered IS NULL;
--> statement-breakpoint
ALTER TABLE transmission_runs ADD COLUMN scheduler_run TEXT;
