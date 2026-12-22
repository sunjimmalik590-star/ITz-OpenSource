# Deployment preparation (not deployed)

This repository has no production credentials and is not connected to a live bot. Before deployment, run the tests and independently inspect the Worker and database schema. Use a fresh BotFather bot and a lawful private test group only.

1. Install Node.js 24+ and the development dependencies with npm. Wrangler is configured but its live integration has not been tested.
2. Authenticate to your own Cloudflare account using the official Wrangler flow. Create a test D1 database and set its ID in wrangler.jsonc. Never commit credentials.
3. Set BOT_USERNAME to your test bot username without an @ and ALLOWED_CHAT_IDS to a comma-separated list of authorized negative numeric test chat IDs. Leaving it blank disables group processing. ALLOWED_CHANNEL_IDS is separate and defaults to empty; channel checks are read-only. MAINTENANCE_ENABLED, AI_ENABLED and PREVIEW_TIMER_ENABLED and REGISTRATION_ENABLED default to false. PUBLIC_HELP_ENABLED is read-only private help. Optional AI inference consumes Cloudflare quota; its code-level cap is ten calls per UTC day.
4. Configure BOT_TOKEN and a separate random WEBHOOK_SECRET through Wrangler secrets; do not write them in configuration files.
5. Apply migrations 0001, 0002, 0003 and 0004 in order to the newly created test database using Wrangler's documented D1 migration flow. Validate the DB and run a test Worker before production.
6. Verify Telegram webhook configuration against Telegram's official Bot API: the secret header must correspond to the Worker secret, only message and callback_query update types should be selected, and only the /telegram endpoint receives updates.

Official documentation:
- https://developers.cloudflare.com/workers/
- https://developers.cloudflare.com/d1/
- https://core.telegram.org/bots/api

The alpha does not automate live webhook registration or deployment. Do not deploy to previously restricted groups. Cloudflare plan limits apply to all components. No uptime or scale guarantee is implied.
