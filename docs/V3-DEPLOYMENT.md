# DCO V3 deployment and acceptance handover

Base: published Sites v46, commit b848fc517830089c80740ce15ec29d374e5d7722.
Branch: dco-v3-interface. Integrate its verified head as a single release.

## Approved interface direction
Four primary operative destinations: Operation, Transmissions, Personnel and Archive. The Operation screen is phase-aware and contains private assignments, progress, issued/spent protocols and the combined supplementary allocation / Special Operation. Inbox groups outstanding requests above ordinary correspondence; History retains submitted and resolved activity. Archive combines authorised documents, exhibits, delivered recordings, photographs and private gameplay intelligence. Past operations is separate from Archive. Old links to Missions, Protocols and Intelligence remain compatible. Mission Control retains dedicated management pages, with readiness and service status, dynamic catalogue counts, focused forms and grouped adjudication.

The approved V3 HTML is a visual reference; this implementation deliberately uses the existing production shell, logo, typography and authorised assets. Synthetic prototype objects and sample data are not copied to the live application. Exhibit labels originate in the server's existing private register. The previously requested Slack identity GET correction is included.

## Safety and data
Use the existing Sites project appgprj_6b102d6482a88191a286958371bd0ccb. Preserve production database, domain, secrets, existing accounts, uploaded 18 archive pages, published/draft state, historical operations, media, transmission decisions and Slack configuration. No migrations or asset imports are required by this branch. Do not reset or re-import production data. Keep real-player activation disabled and test with an isolated rehearsal. Do not enable production Slack delivery or send to real operatives.

## Required validation
Run:
- npm run build && npm run validate
- node scripts/interface-render-check.mjs
- node scripts/interface-state-check.mjs
- node scripts/terminal-time-check.mjs
- node scripts/core-engine.mjs
- node scripts/core-practice-check.mjs
- node scripts/combined-account-check.mjs
- node scripts/catalogue-release-check.mjs
- node scripts/transmission-engine-check.mjs
- node scripts/transmission-api-check.mjs
- node scripts/local-delivery-check.mjs
- node scripts/archive-check.mjs
- node scripts/archive-api-check.mjs
- node scripts/slack-check.mjs
- python scripts/browser-playtest.py

Some integration scripts need the existing supported Node runtime (node:sqlite), Playwright and Chromium. Use synthetic data, local memory or isolated storage. Run applicable existing acceptance checks as well. Resolve any test failures against the intended journey, without weakening privacy or rule assertions.

Browser acceptance: at 1366x768 and 1024x720 inspect login, enrolment, starting rankings, mission cards and detail/confirmation/dispute, all seven protocol actions, contextual RECON/REASSIGN, inbox with multiple requests and deadline order, history, resupply/qualification/exchange, debrief, Archive list/grid/search, related exhibits, keyboard and mouse image inspection, identity switching, administrative readiness, media and archive publishing, configuration, system health. Verify no unintended nested content scrolling or horizontal overflow, and that focus returns after closing overlays. Test the full operation with synthetic identities. Check protected archive and media URLs against other identities and finale gating. Confirm pending requests stay visible while editing a form or playing media. Test Slack only with the configured test recipient.

## Verification performed in Chat
Parsed the concatenated 11-module client bundle; 57 source-level fixture assertions passed (nine phases, mission cards, inbox priority, route aliases, count, archive collection/inspection, recipient isolation and administrator readiness). The existing archive rule regression was executed successfully after exhibit metadata changes. The source-only environment does not have an authenticated checkout for the actual Node build, SQLite integration or hosted browser tests; those checks must run in Work before publishing. The browser test script has been updated for V3 and remains to be executed. Never claim the full suite passed until it has run.

## Publish
After all required checks pass, publish to the existing Sites project and synchronise the exact resulting source to GitHub. Verify production data and safety locks with read-only checks; do not activate BLACKBIRD.
