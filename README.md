# DCO recovery reference

Source: original DCO commit c65e506bb265d31676b890018b36a33116bf257e (2026-12-08). This is a reference snapshot, not a Cloudflare-ready deployment.

113 original files verified byte-for-byte by Git blob SHA. Includes Worker modules, migrations, build and regression scripts, release catalogue, transmission register, archive artwork and V47 parity documentation. Private operational documentation, historical verification records, original hosting configuration and scheduler relay are omitted. Standalone V3 HTML prototype and uploaded production recordings are not included.

Reconcile against the existing private Cloudflare project. Preserve Worker dco, D1 dco-db-staging, MEDIA_KV, ASSETS, existing credentials, native cron and disabled real-player/Slack flags. Never replay conflicting migration 0008; inspect schema and add new migrations. Use isolated candidate and run tests before deploying. Do not use real accounts or live endpoints in regression tests. Free tier only.
