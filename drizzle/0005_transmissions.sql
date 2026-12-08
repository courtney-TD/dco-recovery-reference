CREATE TABLE transmission_plans (
 id TEXT PRIMARY KEY, op TEXT NOT NULL REFERENCES operations(id), title TEXT NOT NULL, subject TEXT NOT NULL,
 sender TEXT NOT NULL, classification TEXT NOT NULL, priority TEXT NOT NULL, format TEXT NOT NULL,
 content TEXT NOT NULL, media TEXT NOT NULL DEFAULT '[]', config TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'Draft',
 sequence TEXT REFERENCES transmission_sequences(id), position INTEGER NOT NULL DEFAULT 0,
 created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 version INTEGER NOT NULL DEFAULT 0, error TEXT
);
--> statement-breakpoint
CREATE TABLE transmission_sequences (
 id TEXT PRIMARY KEY, op TEXT NOT NULL REFERENCES operations(id), name TEXT NOT NULL, paused INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE INDEX transmission_plan_operation ON transmission_plans(op,status);
--> statement-breakpoint
CREATE TABLE transmission_runs (
 plan TEXT NOT NULL REFERENCES transmission_plans(id), occurrence TEXT NOT NULL, token TEXT NOT NULL,
 issued TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(plan,occurrence)
);
--> statement-breakpoint
CREATE TABLE transmission_media (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, type TEXT NOT NULL, bytes INTEGER NOT NULL, created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE transmission_classifications (
 name TEXT PRIMARY KEY COLLATE NOCASE, sender TEXT NOT NULL, priority TEXT NOT NULL
);
--> statement-breakpoint
CREATE TABLE transmission_templates (
 id TEXT PRIMARY KEY, title TEXT NOT NULL, draft TEXT NOT NULL
);
--> statement-breakpoint
ALTER TABLE messages ADD COLUMN transmission TEXT;
--> statement-breakpoint
CREATE INDEX message_transmission ON messages(transmission,agent);
--> statement-breakpoint
ALTER TABLE messages ADD COLUMN metadata TEXT;
--> statement-breakpoint
ALTER TABLE messages ADD COLUMN expires TEXT;
--> statement-breakpoint
ALTER TABLE message_reads ADD COLUMN acknowledged TEXT;
