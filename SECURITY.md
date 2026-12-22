# Security and safe use

- Use only for lawful, consent-based community administration. Do not use this project to facilitate exploitation, evasion of restrictions or dissemination of prohibited content.
- Default deny: explicitly permit a lawful test group in ALLOWED_CHAT_IDS. Private chats accept only role-checked admin/review requests for allowlisted test groups and explicitly allowlisted test channel permission inspection; no general private-chat services, protected/restricted content or unknown groups are enabled.
- Configure a random webhook secret (24+ characters) separately from the Telegram token. Do not include either in commits, screenshots or issue reports.
- All administrative decisions are based on current Telegram membership; an API error is a denial. No global owner bypass.
- Every report query is chat-scoped. Private review rechecks the allowlist and current Telegram membership before querying. No report identities or attachments are returned. Both policy presets preserve the mandatory baseline. No raw text or attachments are collected; IDs are still user data and should be handled responsibly. Set a documented retention policy before production use.
- The alpha uses claim-before-processing for deduplication, not exactly-once delivery. Failed or uncertain operations are not silently retried once claimed.
- Admin dashboard callback actions validate private chat ownership, strict callback format, target allowlist and current Telegram membership; no callback can perform a mutation.
- The Telegram API client permits only sendMessage, getChatMember, getMe and answerCallbackQuery. No redistribution, automatic admission, mass actions or record deletion.
- Admin policy changes and report closures are captured atomically by SQLite triggers. No chat command can delete audit records or reports. Retention scheduling is not implemented; establish a lawful policy and preserve required evidence before any retention changes.
- Logs omit credentials and report content. Any additional telemetry must be privacy reviewed.
- To report a security issue, use the repository's private vulnerability reporting feature if available, or contact the maintainer privately. Do not publish tokens or harmful material.
- No production readiness or uptime guarantee. Independent review, integration tests, retention automation and deployment verification are required.
