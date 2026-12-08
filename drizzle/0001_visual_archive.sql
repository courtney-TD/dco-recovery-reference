ALTER TABLE missions ADD COLUMN image TEXT;
--> statement-breakpoint
ALTER TABLE messages ADD COLUMN image TEXT;
--> statement-breakpoint
CREATE TABLE mission_images (
  key TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  created TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
