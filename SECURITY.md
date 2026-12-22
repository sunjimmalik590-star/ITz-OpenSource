# Security and safe use

- The default deployable entry point is health-only staging. It never reads Telegram credentials, sends messages, or runs scheduled jobs.
- Routine closure of unsafe reports is denied by the command handler and an additive SQLite trigger; another trigger protects original reference fields against alteration. No automated removal of evidence.
- Use only for lawful, consent-based community administration. Do not use this project to facilitate exploitation, evasion of restrictions or dissemination of prohibited content.
- Default deny: explicitly permit a lawful test group in ALLOWED_CHAT_IDS. Private chats provide general read-only help, reviewed registration intake only when explicitly enabled, and role-checked admin/review for allowlisted test groups or test channel inspection. Intake creates only pending requests, never activates unknown or restricted groups.
- Configure a random webhook secret (24+ characters) separately from the Telegram token. Do not include either in commits, screenshots or issue reports.
- All administrative decisions are based on current Telegram membership; an API error is a denial. No global owner bypass.
- Every report query is chat-scoped. Private review rechecks the allowlist and current Telegram membership before querying. No report identities or attachments are returned. Both policy presets preserve the mandatory baseline. No raw text or attachments are collected; IDs are still user data and should be handled responsibly. Set a documented retention policy before production use.
- The alpha uses claim-before-processing for deduplication, not exactly-once delivery. Failed or uncertain operations are not silently retried once claimed.
- Admin dashboard callback actions validate private chat ownership, strict callback format, target allowlist and current Telegram membership; callbacks cannot perform group mutations. The optional private synthetic-preview timer stores only IDs for its own outgoing verified message.
- The Telegram API client permits sendMessage, getChat, getChatMember, getMe and answerCallbackQuery, plus a deleteMessage guard requiring positive numeric private-chat and message IDs. Cleanup is restricted to verified bot-generated fixed-sample messages recorded by the opt-in timer. No redistribution, automatic admission, mass actions, group or report deletion.
- Registration attempts are limited to three per requester and thirty account-wide per UTC day; requester keys are daily pseudonyms. Only a minimal pending request is written; no automatic admission, onboarding or activation.
- AI inference is disabled by default, uses anonymous capped report category counts, and cannot override a minimum human-review urgency level. A transactional account-wide budget limits calls to ten per UTC day; no tool actions or raw model text are exposed.
- Admin policy changes and report closures are captured atomically by SQLite triggers. No chat command can delete audit records or reports. Retention scheduling is not implemented; establish a lawful policy and preserve required evidence before any retention changes.
- Logs omit credentials and report content. Any additional telemetry must be privacy reviewed.
- To report a security issue, use the repository's private vulnerability reporting feature if available, or contact the maintainer privately. Do not publish tokens or harmful material.
- No production readiness or uptime guarantee. Independent review, integration tests, retention automation and deployment verification are required.

- Private own-report status matches the authenticated Telegram actor, report ID and explicit group allowlist; foreign and nonexistent reports use the same response. Aggregate backlog adds no original-message references or user data. The sixth migration rejects pre-closed report inserts, inconsistent closure metadata, and changes to existing closures.
