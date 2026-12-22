# Commands and module scope

Use authorized lawful test groups only. No live token or IDs are included.

| Command | Context | Role |
| --- | --- | --- |
| /start, /help | opted-in group | member |
| /rules, /privacy, /preview | opted-in group | member |
| /report category (reply to a message) | opted-in group | member |
| /reports, /stats | opted-in group | admin |
| /policy standard or strict | opted-in group | admin |
| /resolve ID | opted-in group | admin |
| /review GROUP_ID REPORT_ID | private, authorized group | current group admin |
| /admin GROUP_ID | private, authorized group | current group admin |
| /doctor GROUP_ID | private, authorized group | current group admin |
| /diagnostics GROUP_ID | private, authorized group | current group admin |
| /channelcheck CHANNEL_ID | private, separately authorized test channel | current channel admin |

The private admin dashboard has eight buttons for scoped reports, policy, audit, permission check, diagnostics, rule-based report guidance, retention guidance, and synthetic welcome preview. Each click rechecks the Telegram membership role. Channel inspection is read-only and requires a separate explicit allowlist; it cannot post, copy, or forward messages. Report guidance is deterministic, not AI. No live onboarding or member admission is implemented.

The hourly Worker schedule is disabled by default (MAINTENANCE_ENABLED=false). If enabled for an authorized test deployment, it emits aggregate diagnostic counters and does not send Telegram messages or delete records. Use Telegram's built-in report mechanism for harmful or prohibited content.

The proposed Telegram command menu manifest is stored in [config/command-manifest.json](../config/command-manifest.json). It is not registered with any live bot.
