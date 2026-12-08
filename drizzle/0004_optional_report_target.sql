CREATE TABLE reports_with_optional_target (
 id TEXT PRIMARY KEY, assignment TEXT NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
 agent TEXT NOT NULL REFERENCES users(id), target TEXT REFERENCES users(id), description TEXT NOT NULL, evidence TEXT,
 status TEXT NOT NULL DEFAULT 'Pending', submitted TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 decided TEXT, decision_key TEXT, verifier TEXT, response TEXT NOT NULL DEFAULT '', featured INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
INSERT INTO reports_with_optional_target (rowid,id,assignment,agent,target,description,evidence,status,submitted,decided,decision_key,verifier,response,featured)
SELECT rowid,id,assignment,agent,target,description,evidence,status,submitted,decided,decision_key,verifier,response,featured FROM reports;
--> statement-breakpoint
DROP TABLE reports;
--> statement-breakpoint
ALTER TABLE reports_with_optional_target RENAME TO reports;
--> statement-breakpoint
CREATE UNIQUE INDEX pending_assignment ON reports(assignment) WHERE status IN ('Pending','Needs information');
