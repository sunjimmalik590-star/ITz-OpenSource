# Roadmap — v0.7.0

| Module | Status |
| --- | --- |
| Webhook, validation, opt-in and update dedupe | Implemented (alpha) |
| Group rules, report workflow and audit | Implemented (alpha) |
| Private admin inline-button menu | Implemented (alpha) |
| Permission doctor and scoped diagnostics | Implemented (alpha) |
| Aggregate report analytics and rule-based triage | Implemented (alpha) |
| Read-only owned test channel permission check | Implemented (alpha) |
| EN / BN / AR fixed HTML previews and help | Implemented (alpha) |
| Optional Workers AI aggregate review | Implemented code, mocked inference tests; disabled by default |
| Private fixed synthetic preview timer | Implemented code and local tests; disabled by default |
| Consent verification demonstration | Implemented (no real member actions) |
| Opt-in hourly aggregate diagnostics | Implemented (alpha) |
| D1 schema, simulated Telegram, SQLite tests and CI | Implemented (alpha) |
| Private start/help/setup and reviewed test-group registration intake | Implemented code and local tests; registration disabled by default |
| Isolated health-only staging deployment | Implemented; Telegram and scheduler intentionally inactive |
| Report reference integrity and unsafe report review hold | Implemented (additive fifth migration) |
| Local synthetic concurrency rehearsal | Implemented; 1,000 in-process staging requests (not live load testing) |
| Reporter-owned private report status, aggregate safety backlog, 15-language safety guide, closure integrity | Implemented (alpha; local tests) |
| Live Telegram deployment, production load testing and independent security audit | Not completed |
| Channel publishing, media relay, automatic welcome, live captcha/admission, group message deletion | Not implemented |

Safety scope: no automatic audience growth, dissemination of media, access or content-protection bypass, arbitrary cross-chat distribution, group message deletion, removal of report or audit evidence, or automated reactivation of restricted communities. The timer only targets bot-generated synthetic private samples; AI uses counts and never original content. Admin tools are opt-in with current role checks. This is not a production-ready or live Telegram deployment.
