# Health-only staging deployment

The default Worker entry point is `src/staging.js`. It serves GET /health, rejects POST /telegram with HTTP 503, never invokes Telegram, AI, database operations or scheduled actions, and does not read secrets. No live bot or groups have been connected.

For a new isolated staging database, inspect and apply all six migrations in filename order. Keep all integration flags off, group and channel allowlists empty, no bot token, no webhook secret, no AI binding and no cron schedule. Run the node syntax checks and full local test suite before deployment. Use the health response to verify version, staging mode and integration disabled; this is not a Telegram delivery or uptime check.

The fifth migration protects original report reference fields and holds unresolved unsafe reports for independent review. The sixth migration enforces valid and immutable closure metadata. The local 1,000-request rehearsal tests the staging entry point in-process only; it is not a Cloudflare performance benchmark.

Live use is not authorized by staging. Independent review, lawful dedicated test community and separately verified test arrangements are prerequisites for any future integration. Do not use previously restricted communities or deploy functionality to facilitate illicit content distribution. Keep credentials out of GitHub, logs and chat. No paid plans or production changes are required by this staging deployment.
