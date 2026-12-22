# IT’z — Open Source

A Cloudflare Workers starter for lawful Telegram community safety and moderation. MIT licensed. No token, chat identifier, private group history or user data is included.

## Version 0.7.0 — alpha

Implemented in this version:

- Reporter-owned private status checks, administrator-only aggregate backlog and 15-language fixed safety guidance.
- Sixth additive migration enforces consistent and immutable report closure records.

- Isolated staging entry point: health check only, no Telegram or scheduled actions, even if credentials are accidentally supplied.
- Input validation hardening and an additive fifth migration protecting report reference integrity. Routine closure of unsafe reports is blocked pending independent safety review.

- Telegram webhook with a separately configured secret, bounded JSON parsing and strict opt-in chat allowlist.
- Group-scoped commands: /help, /rules, /privacy, /report, /reports, /resolve, /preview, /policy, /stats; administrator /review, /admin, /doctor, /diagnostics and /channelcheck are available only in the permitted private contexts.
- Reports are submitted by replying to a message; only necessary reference IDs and an allowlisted category are stored, never message or media contents. Current chat administrators can see pending counts and close eligible ordinary reports. Unsafe reports remain pending for independent review. No automatic penalties.
- Duplicate update claim via a D1 primary key; unsuccessful or ambiguous deliveries are not automatically repeated. Reissue an affected command if needed.
- Per-group rule presets (standard and strict; mandatory safety baseline), administrator-only changes, and aggregate report analytics.
- Private administrator review of report references without reporter IDs or content; audit triggers record changes and closures in the database.
- Private inline-button administrator dashboard, permission diagnostics, aggregate audit and report triage; every click rechecks authorization.
- Read-only permission inspection for explicitly allowlisted test channels; no post publishing or distribution.
- Opt-in hourly aggregate diagnostics, plus a five-minute scheduler for cleanup of explicitly requested, fixed synthetic previews in private chat only. No removal of group messages, reports or audit records.
- Optional Workers AI review-priority suggestion using only anonymous report-category counts, ten calls per UTC day at most, fixed allowlisted output, deterministic fallback, no automatic actions.
- Private consent verification demonstration that never admits or modifies real group members.
- Private multilingual /start, /help and /setup for users; opt-in test-group registration requests require verified administrator roles. Requests remain pending independent review and never enable a group automatically.
- Neutral localized HTML greeting **preview** using fixed sample data; no automatic join or messaging.
- English, Bengali and Arabic help text.
- SQLite/D1 migration, Node unit tests, real SQLite migration/invariant tests, and CI; a static command-menu manifest is included.

This is an alpha, not a fully featured equivalent of any third-party bot. The previous health-only staging deployment remains unchanged; this repository update is not deployed. The Telegram bot is not connected. No production load verification, mass forwarding, automatic approval, automatic onboarding or protection bypass is included. See [docs/COMMANDS.md](docs/COMMANDS.md), [ROADMAP.md](ROADMAP.md) and [SECURITY.md](SECURITY.md).

## Local verification

Requires Node.js 24+. Run `npm test`. Tests use simulated Telegram API and both mocked storage and real in-memory SQLite; they never contact a live group. Run `npm run check` for syntax checks. The local tests do not replace D1/Worker integration testing. Apply all six migrations in order to an authorized test database.

## Deployment preparation

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). Use a new test bot and only your own lawful test chat, with administrator permission and participation consent. Default configuration accepts no chats. Keep all secrets in Cloudflare's secret store, never in GitHub files. Do not configure production or previously restricted communities.

## License

MIT. This independent project is not affiliated with Group Help, Miss Rose, Junction Bot, Channel Help, Combot or Telegram.
