CREATE TABLE operations (
 id TEXT PRIMARY KEY, name TEXT NOT NULL, reference TEXT NOT NULL, briefing TEXT NOT NULL DEFAULT '',
 status TEXT NOT NULL DEFAULT 'Preparing', mission_count INTEGER NOT NULL DEFAULT 6,
 win_count INTEGER NOT NULL DEFAULT 3, auto_verify INTEGER NOT NULL DEFAULT 0, repeats INTEGER NOT NULL DEFAULT 1,
 starts TEXT, ends TEXT, winner TEXT, published INTEGER NOT NULL DEFAULT 0, created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE users (
 id TEXT PRIMARY KEY, designation TEXT NOT NULL UNIQUE, role TEXT NOT NULL CHECK (role IN ('admin','agent')),
 hash TEXT NOT NULL, salt TEXT NOT NULL, revoked INTEGER NOT NULL DEFAULT 0, generation INTEGER NOT NULL DEFAULT 0,
 real_name TEXT NOT NULL, codename TEXT NOT NULL, division TEXT NOT NULL DEFAULT 'Covert Field Operations',
 clearance INTEGER NOT NULL DEFAULT 5, assessment TEXT NOT NULL DEFAULT '', photo TEXT, demo INTEGER NOT NULL DEFAULT 0,
 created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, last_seen TEXT
);
--> statement-breakpoint
CREATE TABLE participants (
 op TEXT NOT NULL REFERENCES operations(id), agent TEXT NOT NULL REFERENCES users(id), joined TEXT DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(op,agent)
);
--> statement-breakpoint
CREATE TABLE missions (
 id TEXT PRIMARY KEY, reference TEXT NOT NULL UNIQUE, title TEXT NOT NULL, codename TEXT NOT NULL,
 objective TEXT NOT NULL, instructions TEXT NOT NULL DEFAULT '', difficulty TEXT NOT NULL,
 category TEXT NOT NULL, archived INTEGER NOT NULL DEFAULT 0, demo INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE assignments (
 id TEXT PRIMARY KEY, op TEXT NOT NULL REFERENCES operations(id), agent TEXT NOT NULL REFERENCES users(id),
 mission TEXT NOT NULL REFERENCES missions(id), position INTEGER NOT NULL, reference TEXT NOT NULL,
 codename TEXT NOT NULL, title TEXT NOT NULL, objective TEXT NOT NULL, instructions TEXT NOT NULL,
 status TEXT NOT NULL DEFAULT 'Active' CHECK (status IN ('Active','Awaiting verification','Accomplished','Compromised')),
 created TEXT DEFAULT CURRENT_TIMESTAMP, closed TEXT, UNIQUE(op,agent,position), UNIQUE(op,agent,mission)
);
--> statement-breakpoint
CREATE TABLE reports (
 id TEXT PRIMARY KEY, assignment TEXT NOT NULL REFERENCES assignments(id) ON DELETE CASCADE,
 agent TEXT NOT NULL REFERENCES users(id), target TEXT NOT NULL REFERENCES users(id), description TEXT NOT NULL, evidence TEXT,
 status TEXT NOT NULL DEFAULT 'Pending', submitted TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
 decided TEXT, decision_key TEXT, verifier TEXT, response TEXT NOT NULL DEFAULT '', featured INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE UNIQUE INDEX pending_assignment ON reports(assignment) WHERE status IN ('Pending','Needs information');
--> statement-breakpoint
CREATE TABLE messages (
 id TEXT PRIMARY KEY, op TEXT NOT NULL REFERENCES operations(id), agent TEXT REFERENCES users(id),
 subject TEXT NOT NULL, content TEXT NOT NULL, classification TEXT NOT NULL DEFAULT 'Restricted',
 created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TABLE message_reads (
 message TEXT NOT NULL REFERENCES messages(id) ON DELETE CASCADE, agent TEXT NOT NULL REFERENCES users(id),
 read_at TEXT DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(message,agent)
);
--> statement-breakpoint
CREATE TABLE sessions (
 token TEXT PRIMARY KEY, user TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE, generation INTEGER NOT NULL, expires INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE attempts (key TEXT PRIMARY KEY, window INTEGER NOT NULL, hits INTEGER NOT NULL);
--> statement-breakpoint
CREATE TABLE activity (
 id INTEGER PRIMARY KEY AUTOINCREMENT, op TEXT REFERENCES operations(id), user TEXT, action TEXT NOT NULL,
 detail TEXT NOT NULL, created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
--> statement-breakpoint
CREATE TRIGGER award_victory AFTER UPDATE OF status ON assignments
WHEN NEW.status = 'Accomplished' AND OLD.status <> 'Accomplished'
BEGIN
 UPDATE operations SET status='Completed', winner=NEW.agent
 WHERE id=NEW.op AND status='Active' AND winner IS NULL
 AND (SELECT COUNT(*) FROM assignments WHERE op=NEW.op AND agent=NEW.agent AND status='Accomplished') >= win_count;
END;
--> statement-breakpoint
CREATE TRIGGER announce_victory AFTER UPDATE OF winner ON operations
WHEN OLD.winner IS NULL AND NEW.winner IS NOT NULL
BEGIN
 INSERT INTO messages(id,op,agent,subject,content,classification)
 VALUES(lower(hex(randomblob(16))),NEW.id,NEW.winner,'ELITE OPERATIVE STATUS','Final objective verified. The Directorate hereby grants you Elite Operative status. Your permanent record has been updated.','Priority');
 INSERT INTO messages(id,op,subject,content,classification)
 SELECT lower(hex(randomblob(16))),NEW.id,'OPERATION COMPLETE','Agent '||codename||' has completed the required classified objectives. All field operations are concluded.','Priority' FROM users WHERE id=NEW.winner;
 INSERT INTO activity(op,user,action,detail) VALUES(NEW.id,NEW.winner,'Victory','Elite Operative status awarded');
END;
