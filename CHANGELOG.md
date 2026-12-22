# Changelog

## 0.7.0 — alpha (reporter privacy and safety controls)

- Private own-report status lookup scoped to the original reporter, authorized group and report ID.
- Two new role-checked admin buttons: aggregate safety backlog and guidance.
- Static safety instructions in 15 languages; English fallback.
- Sixth additive migration validates closure metadata and prohibits changing an existing closure.
- Nine new regression tests, including authorization, scope, integrity and duplicate-update checks.
- Repository-only release; health-only staging mode and all opt-in defaults preserved.

## 0.6.0 — alpha (staging hardening)

- Isolated health-only staging entry point; no Telegram or background actions.
- Strict update, message, entity, actor and chat validation.
- Protect immutable report references and block ordinary closure of unsafe reports pending independent review.
- Added 11 regression/invariant tests, including a 1,000-request in-process staging rehearsal.

## 0.5.0 — alpha

- Private multilingual start/help/setup.
- Optional verified test-group registration intake, pending independent review only, with per-actor and global daily limits.
- No automatic group activation, member admission, public publishing or forwarding.
- Fourth migration and registration workflow tests.

## 0.4.0 — alpha

- Optional Workers AI aggregate report review with bounded inputs, daily budget and deterministic fallback; no live inference tested.
- Optional private synthetic preview timer with validated outgoing message reference, bounded job claims and no group deletion.
- Private consent verification demo with no live membership actions.
- Third migration and additional local SQLite and mocked Telegram/AI tests.

## 0.3.0 — alpha

- Private role-checked inline-button dashboard, read-only permission doctor and group-scoped diagnostics.
- Separate test-channel permission allowlist; no posting or forwarding.
- Fixed localized HTML sample previews and deterministic report triage.
- Optional hourly aggregate maintenance diagnostics, off by default, no message sends or purging.
- Additional admin, callback, and maintenance tests using SQLite and simulated Telegram.

## 0.2.0 — alpha

- Fixed safety rule presets per authorized test group with administrator checks.
- Group-scoped aggregate report statistics.
- Private administrator review of report references with no reporter identity, media, or original message content.
- Database audit triggers for policy changes and report closures.
- Second additive SQLite/D1 migration and ten integration tests using real in-memory SQLite.
- No production deployments or automated onboarding, distribution, or punishment.

## 0.1.0 — alpha

- Signed webhook, allowlist, basic report commands, update deduplication, sample welcome preview, multilingual help, schema and CI.
