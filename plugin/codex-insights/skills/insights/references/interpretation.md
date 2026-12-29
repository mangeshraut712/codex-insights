# Report interpretation and coverage

Honor user-supplied scope, output, language, data-source, archive, and subagent flags. Keep `--data-source auto` unless they ask to fail closed on app-server incompatibility (`--data-source app-server`) or to force the legacy reader.

Defaults that match Claude Code `/insights` population rules: this machine only, `--limit 200` unseen sessions, separate short sessions from conversations, reuse previously analyzed sessions, HTML header `analyzed sessions (discovered total)` when some are left out. `--days 0` includes all local sessions. `--since YYYY-MM-DD` limits the report to sessions updated on or after that local date and cannot be combined with `--days`. `--reanalyze` bypasses the journal and session summary cache.

## Interpret a report

Use the CLI output and only the relevant aggregate fields from the generated JSON. Never load the whole report into chat. When the user wants a review, lead with the strongest measured pattern, one limitation and one optional experiment with a way to check its effect. For a file-only request, keep the handoff short.

- Read [report modes](report-modes.md) for the rules behind local suggestions. If the wrapper reports a version before 0.8.0, explain that offline suggestions may be unavailable. Do not silently switch to a model.
- Separate historical session tokens, estimated analysis tokens and actual model usage. For surprising totals, compare machine, source, date window, timezone, missing readings, reuse and exclusions. A thread selected by update date can include earlier work. Never subtract account-wide totals from local rollouts or add cached input again.
- When a user asks what shipped, distinguish work attempted from outcomes verified. A local patch, green tests, a remote push, posted feedback, a formal review request, a merge and a working deployment each need different evidence. Report unknowns explicitly. Only check external sources when requested or authorized for that purpose.
- If the user asks how to improve, offer a copyable prompt or a proposed `AGENTS.md` line grounded in the report. Prefer one repeatable change and one measure, such as verified fixes per comparable batch. Avoid treating reviews, retries or calendar activity as completed fixes.

## After a report

- Give the HTML and JSON paths (`~/.codex/usage-data/report.html` and `report.json` unless `--out-dir` was set) and invite the user to open the HTML file. Mention that a timestamped copy is kept next to the latest files, and copies older than 30 days are removed at startup and when a new report is written.
- Summarize Trust & Coverage (source, analyzed vs discovered, reused, unseen, over-cap, warnings, analysis mode, redactions). Use the `N sessions (M total)` phrasing when discovered exceeds analyzed.
- Label deterministic findings vs model interpretations.
- Do not paste transcript-derived report contents unless the user asks.

## Compatibility and evidence

Use the installed CLI’s `--help` to confirm options. Keep local-only analysis independent of model availability. For model-assisted analysis, discover account-supported models and reasoning efforts through Codex `model/list` when available; do not substitute a marketing model name or higher reasoning level without checking compatibility and the requested budget. Report model/provider failures directly rather than silently changing providers.

Distinguish project adoption (public npm/GitHub counters) from the user’s private workflow metrics. Neither download counts nor successful fixture tests establish report accuracy or productivity gains.

For OSS work, use Insights to describe covered Codex activity and workflow patterns. Verify GitHub contribution counts, PR status, and merges through GitHub. Cite the GitHub snapshot and its date separately from the Insights report scope. A session or tool call does not establish a commit or other GitHub contribution.

## Project and usage diagnostics

For a scoped retrospective, use the bundled wrapper with `--local-only --project-root <directory> --days 0 --limit 0 --no-open`. Include delegated agents only when requested. Show primary and delegated usage, orphan workers, mixed and unattributed tokens, and the separate conversation sample. Short or promptless workers can contribute usage. Never add parent and child totals twice.

Use `doctor` for incomplete coverage and `compare --days 30` for adjacent windows by session update date. Both run locally. Use `--reanalyze` to bypass both caches. `--breakdown direction` labels response usage from prompt keywords. Directory filtering cannot separate unrelated topics within a single directory. Treat failure clusters as leads and ask for independent outcome evidence.
