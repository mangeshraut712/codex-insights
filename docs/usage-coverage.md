# Audit a local project

Use the CLI from version 0.9.0 or later.

```bash
codex-session-insights doctor --days 0 --limit 0 --include-subagents
codex-session-insights report --project-root . --days 0 --limit 0 --include-subagents --local-only --breakdown direction --exclude-unrelated --reconcile-tokens --no-open
codex-session-insights compare --days 30 --include-subagents --limit 0
```

Use a private output folder. The diagnostic commands `doctor` and `compare` print local findings without opening or replacing report files. They may refresh local caches. Add `--stdout-json` for structured output. No model calls are needed. The comparison groups whole sessions by last update across two adjacent windows. An old session updated today contributes its lifetime usage to the current window. Tokens from sessions with missing update dates or dates outside both windows appear separately in `comparison.unassigned` when nonzero. They remain in the overall usage total. Check the cap and exclusions before interpreting a difference.

## Interpret the report

- Read Trust & Coverage first. Inspect the source, sessions discovered and included, skipped workers, short conversations, unreadable files, unknown usage, cap and cache hits. A missing inventory entry cannot be reconstructed. Compare source inventories separately if appropriate. Never add overlapping reports.
- Local usage includes measured short sessions. The conversation sample requires two user messages, a minute of activity and transcript content. Agents require `--include-subagents`. Parent and child links show individual totals. An orphan has no included parent. The thread preview may be truncated. The [accounting schema](../lib/usage.schema.json) describes the full local report extension.
- Each rollout uses owned response IDs once. Classic token counts and thread snapshots are cumulative. The largest valid snapshot is compared with the response sum. A larger identified response sum can survive a counter reset. Missing IDs use a best-effort event fingerprint. SQLite supplies a fallback total when no measurement exists. Unknown totals contribute zero to arithmetic and are flagged. Missing components, missing IDs and snapshot-only resets can leave incomplete breakdowns.
- Cached input is included in input and reasoning is included in output. These are activity counts. Pricing, delivery, novelty and the quality of research require separate evidence.
- Project scope requires an indexed working directory inside the canonical root. Explicit turn directories can narrow this further. Unknown work in the same directory cannot be isolated by topic. Mixed sessions retain in-scope response deltas and drop overlapping cumulative totals under filtering. Without a filter, ambiguous residuals get their own bucket. The mixed-session subtotal overlaps project totals.
- Direction labels use case-insensitive prompt words in priority order. Validation matches test, tests, verify, validate or check. Implementation matches fix, build, implement or edit. Research matches research, investigate, explore or prove. Other usage remains unattributed. No prompts are added for workers.
- Two sampled failures with the same leading command and exit code suggest a retry to inspect. Command samples are bounded. Sessions using at least a quarter of the measured total are candidates for checking artifacts. Neither signal establishes waste or verified delivery. Use the suggested prompt to collect independent evidence before editing project guidance.

Use `--reanalyze` to bypass both summary reuse and the journal. Ordinary reuse checks the parser identity, source, scope and rollout content when a file path is available. Hashing reads those files even on a cache hit. For sources without a rollout path, the available metadata limits change detection.
