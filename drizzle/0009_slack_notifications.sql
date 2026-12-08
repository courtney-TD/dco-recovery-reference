CREATE TABLE dco_slack_settings (
 op TEXT PRIMARY KEY REFERENCES core_operations(id), enabled INTEGER NOT NULL DEFAULT 0,
 team_id TEXT, bot_id TEXT, bot_user_id TEXT, token_digest TEXT, verified_at INTEGER,
 config TEXT NOT NULL DEFAULT '{}', updated INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE dco_slack_links (
 op TEXT NOT NULL REFERENCES core_operations(id), actor TEXT NOT NULL, slack_user TEXT NOT NULL,
 team_id TEXT NOT NULL, display_name TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1,
 verified_at INTEGER NOT NULL, version TEXT NOT NULL,
 PRIMARY KEY(op,actor), UNIQUE(op,slack_user)
);
--> statement-breakpoint
CREATE TABLE dco_slack_outbox (
 id TEXT PRIMARY KEY, delivery_key TEXT NOT NULL UNIQUE, op TEXT NOT NULL REFERENCES core_operations(id),
 actor TEXT NOT NULL, notice TEXT, kind TEXT NOT NULL, stage TEXT NOT NULL DEFAULT 'initial',
 slack_user TEXT NOT NULL, team_id TEXT NOT NULL, mapping_version TEXT NOT NULL,
 state TEXT NOT NULL DEFAULT 'pending', due INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0,
 lease TEXT, locked_until INTEGER, created INTEGER NOT NULL, delivered INTEGER,
 channel TEXT, slack_ts TEXT, last_error TEXT
);
--> statement-breakpoint
CREATE INDEX dco_slack_due ON dco_slack_outbox(state,due);
--> statement-breakpoint
CREATE INDEX dco_slack_operation ON dco_slack_outbox(op,created);
--> statement-breakpoint
CREATE TABLE dco_slack_rate_limits (method TEXT PRIMARY KEY, until_ms INTEGER NOT NULL);
