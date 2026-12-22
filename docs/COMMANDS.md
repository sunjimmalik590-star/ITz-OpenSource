# Commands and module scope

These are simulated and locally tested commands, not live bot functions. The health-only staging deployment does not accept Telegram updates.

| Command | Context | Role |
| --- | --- | --- |
| /start, /help | opted-in group or private | member |
| /setup | private | user |
| /requestchat GROUP_ID confirm, /requeststatus GROUP_ID | private, intake enabled | verified test-group admin |
| /safety [language] | opted-in group or enabled private help | member/user |
| /reportstatus GROUP_ID REPORT_ID | private, authorized group only | original reporter |
| /rules, /privacy, /preview | opted-in group | member |
| /report category (reply to a message) | opted-in group | member |
| /reports, /stats | opted-in group | admin |
| /policy standard or strict | opted-in group | admin |
| /resolve ID | opted-in group, eligible ordinary reports only | admin |
| /review GROUP_ID REPORT_ID | private, authorized group | current group admin |
| /admin GROUP_ID | private, authorized group | current group admin |
| /doctor GROUP_ID | private, authorized group | current group admin |
| /diagnostics GROUP_ID | private, authorized group | current group admin |
| /channelcheck CHANNEL_ID | private, separately authorized test channel | current channel admin |

The registration intake is opt-in (REGISTRATION_ENABLED=false by default), stores a pending request only, verifies both the requesting administrator and bot in a private test group, and never alters the chat allowlist. Independent review is required before any separately configured test group is activated. The private admin dashboard has thirteen buttons for scoped reports, policy, audit, permission check, diagnostics, rule-based report guidance, retention guidance, synthetic welcome preview, optional AI report guidance, temporary synthetic private preview, consent verification demonstration, aggregate safety backlog and fixed safety guidance. Each click rechecks the Telegram membership role. Channel inspection is read-only and requires a separate explicit allowlist; it cannot post, copy, or forward messages. The regular report guidance is deterministic. The separate AI option requires AI_ENABLED=true, uses only anonymized category counts, and has a global ten-call daily cap. No raw model text is sent. No live onboarding or member admission is implemented.

The staging Worker has no schedule. The locally simulated optional maintenance and preview handlers are designed for a five-minute scheduler only in a separately reviewed setup. Aggregate diagnostics are off by default (MAINTENANCE_ENABLED=false) and are checked hourly. PREVIEW_TIMER_ENABLED also defaults to false. When explicitly enabled, the temporary preview button sends a fixed sample in the actor's private chat and schedules cleanup for at least ten minutes later; timing depends on the scheduler. The timer never deletes group messages, reports, audit records, or user messages. Use Telegram's built-in report mechanism for harmful or prohibited content.

The proposed Telegram command menu manifest is stored in [config/command-manifest.json](../config/command-manifest.json). It is not registered with any live bot.

The safety guide is available in en, bn, ar, hi, ur, es, fr, de, pt, tr, id, ms, ru, zh and ja. These are static safety texts, not full interface translations. The status command only returns the original reporter’s own pending/resolved state and never returns message references. The backlog reports pending, independently held safety reports, and pending reports aged at least 24 hours.
