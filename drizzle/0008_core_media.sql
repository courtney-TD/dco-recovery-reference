CREATE TABLE core_media_uploads (
  id TEXT PRIMARY KEY,
  op TEXT NOT NULL REFERENCES core_operations(id),
  actor TEXT NOT NULL,
  reference TEXT NOT NULL,
  filename TEXT NOT NULL,
  type TEXT NOT NULL,
  bytes INTEGER NOT NULL,
  upload_id TEXT NOT NULL,
  parts TEXT NOT NULL DEFAULT '{}',
  status TEXT NOT NULL DEFAULT 'uploading',
  created INTEGER NOT NULL,
  sha256 TEXT
);
--> statement-breakpoint
CREATE INDEX core_media_operation ON core_media_uploads(op,status);
