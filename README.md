# Codex Insights

**See where your Codex tokens go and which commands you keep retrying.**

Review a week of local sessions in a private HTML report. Check how much history the report covered, find repeated command failures and pick one workflow change to try. Export the numbers as JSON to compare runs. Local-only analysis makes no model calls.

[Explore a sample report](https://mangeshraut712.github.io/mangeshs-merge-guide/insights/#example) · [Setup](https://mangeshraut712.github.io/mangeshs-merge-guide/insights/#install) · [Compare all three skills](https://mangeshraut712.github.io/mangeshs-merge-guide/#compare)

**[Get started with the three free tools](https://mangeshraut712.github.io/mangeshs-merge-guide/start/#usage)** · Review seven days of local sessions without a model call.

## What the benchmark measured

Both chats generated and checked the same local report for two synthetic sessions. Each report accounted for all 3,000 historical tokens, including 1,800 cached. The table measures the chats that ran the skill. The local analyzer itself made no model calls.

| Tokens per fresh chat | v0.9.0 | v0.9.1 | Change |
| --- | ---: | ---: | ---: |
| Startup input | 9,714 | 9,261 | 4.66% fewer |
| **Uncached input + output** | 13,849 | 11,155 | 19.45% fewer |
| Cached input | 47,629 | 19,694 | 58.65% fewer |
| Total including cache | 61,478 | 30,849 | 49.82% fewer |

One chat per version on the same task. Uncached input includes startup. The shared weekly meter stayed at 79% in both chats. Its rounded display cannot show exact usage per chat. **v0.9.3 is a documentation update** and was not benchmarked separately.

[Full comparison](https://mangeshraut712.github.io/mangeshs-merge-guide/insights/#benchmark) · [Per-call data](https://mangeshraut712.github.io/mangeshs-merge-guide/published-calls.csv)

[![CI](https://github.com/mangeshraut712/codex-insights/actions/workflows/ci.yml/badge.svg)](https://github.com/mangeshraut712/codex-insights/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/node-22%20%7C%2024%20%7C%2026-brightgreen.svg)](https://nodejs.org)
[![npm downloads per week](https://img.shields.io/npm/dw/@mangeshraut712/codex-insights)](https://www.npmjs.com/package/@mangeshraut712/codex-insights)

[All skills](https://mangeshraut712.github.io/mangeshs-merge-guide/) · [Try Codex Insights](https://mangeshraut712.github.io/mangeshs-merge-guide/insights/) · [Live npm downloads](https://mangeshraut712.github.io/mangeshs-merge-guide/analytics/) · [Share feedback](https://github.com/mangeshraut712/codex-insights/issues/new?template=skill-feedback.yml) (public, omit private data)

[Sample dashboard](https://mangeshraut712.github.io/codex-insights/) · [Install the skill](docs/install.md) · [Try synthetic data](docs/examples.md) · [Privacy and coverage](docs/privacy-and-trust.md) · [Maintenance and downloads](#project-status-and-adoption)

## Install or upgrade

[GitHub release](https://github.com/mangeshraut712/codex-insights/releases/tag/v0.9.3) · [npm package](https://www.npmjs.com/package/@mangeshraut712/codex-insights) · [Supported Node.js versions](#requirements)

For the CLI alone, use the same command for a fresh installation or an upgrade.

```sh
npm install --global @mangeshraut712/codex-insights@latest
codex-session-insights --version
```

For the CLI **and** the `$insights` skill, [review the installer](https://github.com/mangeshraut712/codex-insights/blob/main/scripts/install.sh) and follow [the plugin update steps](docs/install.md). Updating the CLI alone leaves an existing plugin unchanged. Start a new thread and type `$insights` for a local-only report.

## Optional compact CLI run

Use a trusted matching CLI and plugin. Point the prompt at the local SKILL.md and private output directories. Request local-only mode. Keep the default workspace protections and use an isolated folder for synthetic data.

For a fresh Codex CLI chat, save your task in `task.txt` with the explicit path to the local skill. Run from the trusted task directory. These flags apply to this process only.

```sh
codex exec -c 'personality="none"' --verbosity low --effort low \
  --no-read-memories --no-subagents --disable apps --disable plugins \
  --web-search disabled --sandbox workspace-write - < task.txt
```

The [source preview measurements](https://mangeshraut712.github.io/mangeshs-merge-guide/#compact) include startup and use additional CLI instrumentation. The published npm version has its own results. Check CLI flag support before use.

## Choose a starting point

| Goal | How to start | What to expect |
| --- | --- | --- |
| Explore without reading personal sessions | [Generate the sample report](docs/examples.md) | Synthetic data and a prewritten narrative. No model calls. |
| Review your own week | Run the command below | A private report from local history. Check **Trust & Coverage** for omitted sessions and read failures. |
| Share an activity summary | [Export a profile](docs/shareable-profile.md) | A separate page of aggregate statistics. Review it before publishing. [Live example](https://mangeshraut712.github.io/codex-insights/) |

With a [supported Node.js version](#requirements) and the Codex CLI installed, run this from a terminal.

```bash
npx @mangeshraut712/codex-insights@latest --local-only --days 7 --no-open
```

By default, the report is saved to `~/.codex/usage-data/report.html`. The report can contain project names and thread titles. The `--local-only` flag skips model calls. In Codex, the community `$insights` skill uses this mode by default.

## Try a workflow review

Ask `$insights` to “Review my last seven days locally. Show one recurring obstacle, a prompt I can reuse and how to tell whether it helped.”

[Codex Insights 0.9.0](docs/install.md) includes offline suggestions inspired by [Claude Code /insights](docs/claude-insights.md). For example, repeated Git activity can surface a proposed `AGENTS.md` check that distinguishes tested changes from verified delivery. Sessions with overlapping command and tool errors count once. Missing coverage takes priority, and one noisy session alone cannot trigger a recurring-workflow suggestion.

### Use it, contribute or support

- **Try it first.** Explore the [synthetic example](docs/examples.md) without reading your history, or use the local command below.
- **Help improve it.** [Contribute a test or example](CONTRIBUTING.md), or [star Codex Insights](https://github.com/mangeshraut712/codex-insights) to help others find it.
- **Support maintenance.** All three skills are free under the [MIT license](LICENSE). Optional support through [GitHub Sponsors](https://github.com/sponsors/mangeshraut712) or [Buy Me a Coffee](https://buymeacoffee.com/mangeshraut) helps me maintain them.
- **Explore the other skills.** Use [Merge Guide](https://mangeshraut712.github.io/mangeshs-merge-guide/merge-guide/) to test a fix and prepare a pull request, or [Actions Nurse](https://mangeshraut712.github.io/mangeshs-merge-guide/actions-nurse/) to investigate a CI failure.

## Project status and adoption

[Mangesh Raut](https://github.com/mangeshraut712) is the [primary maintainer](https://github.com/mangeshraut712/codex-insights/blob/main/.github/CODEOWNERS) of this community continuation of [cosformula/codex-session-insights](https://github.com/cosformula/codex-session-insights).

<!-- adoption:start -->

| UTC dates | npm downloads |
| --- | ---: |
| 2026-12-16 | [170](https://api.npmjs.org/downloads/point/2026-12-16:2026-12-16/@mangeshraut712/codex-insights) |
| 2026-12-10 to 2026-12-16 | [496](https://api.npmjs.org/downloads/point/2026-12-10:2026-12-16/@mangeshraut712/codex-insights) |
| 2026-12-03 to 2026-12-09 | [51](https://api.npmjs.org/downloads/point/2026-12-03:2026-12-09/@mangeshraut712/codex-insights) |
| 2026-11-17 to 2026-12-16 | [1,033](https://api.npmjs.org/downloads/point/2026-11-17:2026-12-16/@mangeshraut712/codex-insights) |

<!-- adoption:end -->

The windows overlap. Repeat and automated downloads count. The totals cannot tell us how many people installed the skill or ran a report. [Snapshot](docs/adoption.json) · [How to verify](docs/analytics.md)

## What changed in 0.9.1

Invoke `$insights` explicitly. Start with a private local report. The skill keeps privacy boundaries in the entry file and reads [specialized routes](plugin/codex-insights/skills/insights/references/routes.md) only for installation, models, profiles or schedules. Use the [interpretation guide](plugin/codex-insights/skills/insights/references/interpretation.md) for deeper analysis.

To try the source version after `npm ci`, run `node bin/codex-insights.js --local-only --no-open`. Use private, writable directories for `--cache-dir` and `--out-dir` in a restricted workspace. See the [two-session comparison](https://mangeshraut712.github.io/mangeshs-merge-guide/insights/#benchmark) for the published measurements and their limits.

## What changed in 0.9.0

Local reports now count modern user messages, reconcile response and cumulative token records, and separate usage from conversation eligibility. Add `--include-subagents` to account for delegated work without direct prompts. Run `codex-session-insights doctor` to inspect missing data or `codex-session-insights compare --days 30` to compare activity by session update date. See [coverage limits and project filtering](docs/usage-coverage.md).

## What changed in 0.8.0

- Private reports suggest workflow changes based on repeated patterns. For example, when several sessions hit errors, the report offers a reusable prompt for narrowing down a failure.
- The report counts sessions with errors, Git commands and token usage across all analyzed sessions, including those outside the preview.
- [Shared profiles](docs/shareable-profile.md) show exact daily activity and calendar totals. Workflow suggestions stay in the private report.

See the [release history](https://github.com/mangeshraut712/codex-insights/releases) and [package verification notes](docs/compatibility.md).

## Screenshots

The framed images below are illustrative captures with example data, not live usage or billing evidence. A [synthetic report capture](docs/screenshots/05-synthetic-report.png) shows the renderer as of November 14, 2026. Its dates and model-assisted labels come from a fixture.

<div align="center">

<img src="docs/screenshots/01-home.webp" alt="Codex Insights HTML report in a Mac frame: See how you work" width="720" />

<img src="docs/screenshots/02-report.webp" alt="Local-only Codex Insights report sections: Stays on this machine" width="720" />

<img src="docs/screenshots/03-profile.webp" alt="Shareable Codex profile page: Share a public page" width="720" />

<img src="docs/screenshots/04-activity.webp" alt="Codex profile daily heatmap and weekly token activity" width="720" />

</div>

Claude Code [`/insights`](https://code.claude.com/docs/en/costs) inspired this project. In Codex, invoke the [community plugin](docs/plugin-directory.md) with `$insights`. The [native command proposal](docs/upstream-rfc.md) is separate. See the [feature comparison](docs/claude-insights.md) for differences in coverage and model use.

## Install `$insights`

With the CLI installed, add the plugin to Codex.

```bash
codex plugin marketplace add mangeshraut712/codex-insights
codex plugin add codex-insights@codex-insights
```

Start a **new** Codex thread and type `$insights`.

CLI and skill together:

```bash
curl -fsSL https://raw.githubusercontent.com/mangeshraut712/codex-insights/HEAD/scripts/install.sh | bash
```

CLI only (no global install):

```bash
npx @mangeshraut712/codex-insights@latest --local-only
```

Update, uninstall, and from-source steps: [docs/install.md](docs/install.md).

## Use

In Codex, `$insights` with no extra wording builds a **local-only** report. Ask for an estimate or a model-assisted report when you want those routes. The skill does not share reports or apply recommendations unless you ask separately.

For a web-shareable activity profile, ask `$insights` to create a profile or run `codex-session-insights profile`. It exports the same stats as the Codex app's private Settings → Profile page (lifetime tokens, streaks, token activity, activity insights, most used skills and plugins) as a self-contained, aggregate-only page plus `profile.json`. See the [live example](https://mangeshraut712.github.io/codex-insights/) and [Shareable profile](docs/shareable-profile.md) for review and GitHub Pages publishing steps.

After the CLI is on `PATH`:

```bash
codex-session-insights --local-only      # private, zero model calls
codex-session-insights --estimate-only   # token range, no generation
codex-session-insights --yes             # model-assisted, skips the confirmation prompt
```

By default, the CLI writes these files under `~/.codex/usage-data/`.

- `report.html` / `report.json` — latest run
- `report-<stamp>.html` / `report-<stamp>.json` — timestamped copies; copies older than 30 days are removed at startup and on the next write
- `seen-sessions.json` / `session-summaries/` — journal of sessions already analyzed so later runs can reuse them

With `--since`, app-server coverage counts the date-scoped population before source exclusions, matching the legacy adapter. Threads with unknown update timestamps remain included because their age cannot be established.

HTML header coverage matches Claude: `200 sessions (412 total)` when some discovered sessions are left out (short threads, source filters, unseen cap, or reused history that still leaves newer sessions unread). HTML sections: Trust & Coverage, At a Glance, What You Work On, How You Use Codex, Impressive Things You Did, Where Things Go Wrong, Features to Try, On the Horizon, One More Thing.

The interactive CLI flow is:

1. Read your local Codex thread index on this machine
2. Estimate likely analysis token usage (skipped with `--local-only`)
3. Confirm the plan in a TTY (skipped with `--yes` or `--local-only`)
4. Write HTML and JSON, plus a timestamped copy
5. Try to open the latest HTML report

## Usage

For local accounting, see [project and worker diagnostics](docs/usage-coverage.md). Version 0.9.0 adds `doctor`, `compare --days 30`, `--project-root` and `--breakdown direction`. Local reports account for short sessions with measured usage and distinguish the conversation sample. Use `--reanalyze` to bypass both caches.

```bash
codex-session-insights --preset lite
codex-session-insights --days 7 --limit 20 --facet-limit 8 --estimate-only
codex-session-insights --days 0 --local-only
codex-session-insights --since 2026-09-01 --local-only
codex-session-insights --version
codex-session-insights schedule install --repo you/codex-profile   # auto-update skill + profile (macOS)
codex-session-insights --reanalyze --local-only
codex-session-insights --out-dir ./insights-output
codex-session-insights --stdout-json
codex-session-insights --include-archived
codex-session-insights --include-subagents
codex-session-insights --data-source app-server
codex-session-insights --data-source legacy
codex-session-insights --lang zh-CN
codex-session-insights --lang en
codex-session-insights --provider openai --api-key "$OPENAI_API_KEY"
codex-session-insights --no-open
codex-session-insights --open
```

`auto` is the default data source: app-server first, with a visible warning if it falls back to the legacy reader. `--app-server-timeout 30000` changes the per-request timeout.

Without a global install, prefix the same flags with `npx @mangeshraut712/codex-insights@latest` (or `npx github:mangeshraut712/codex-insights`). The unscoped `codex-session-insights` npm package is an older upstream release.

## Defaults

- `days`: `30` (`0` = all local sessions on this machine)
- `limit`: `200` (max **unseen** eligible sessions to read this run; earlier analyses are reused)
- `facet-limit`: `50` (uncached per-thread facet analyses in one report)
- `provider`: `codex-cli`
- `facet-model` / `fast-section-model`: `gpt-5.4-mini`
- `insight-model`: `gpt-5.4`
- `facet-effort` / `fast-section-effort`: `low`
- `insight-effort`: `high`
- `--preset lite` → `days=7`, `limit=20`, `facet-limit=8`, `preview=10`
- Report language follows a best-effort system locale
- Main threads only; pass `--include-subagents` to include delegated sources
- `$insights` defaults to `--local-only`; the CLI wizard still estimates before a model-assisted run

Override the model split:

```bash
codex-session-insights \
  --facet-model gpt-5.4-mini \
  --fast-section-model gpt-5.4-mini \
  --insight-model gpt-5.4 \
  --facet-effort low \
  --fast-section-effort low \
  --insight-effort high
```

## What it reads

- Codex app-server `thread/list`, `thread/read`, `thread/turns/list` and `thread/items/list` in default `auto` mode, plus each thread's rollout JSONL file for its `token_count` events (token totals only)
- `~/.codex/state_*.sqlite` and full rollout JSONL parsing only for `--data-source legacy` or a recorded `auto` fallback

Collection is read-only. The CLI does not start turns or change session state. See [App-server compatibility](docs/app-server-compatibility.md).

## Requirements

- Node.js `^22.22.2 || ^24.15.0 || >=26.0.0` (matches `package.json`)
- Codex CLI for `$insights` and for the default `codex-cli` provider
- `sqlite3` on `PATH` only for legacy mode

macOS and Linux are expected to work. Windows is not yet verified. On macOS, `$insights` looks for `codex` and `codex-session-insights` under `/opt/homebrew/bin`, `/usr/local/bin`, `~/.local/bin`, `~/.npm-global/bin`, `~/.cargo/bin`, and `~/.codex/bin` in addition to `PATH`, so Codex Desktop can still spawn app-server after Homebrew installs.

## Privacy

The tool reads local Codex data on your machine.

- `--local-only` (the `$insights` default): no model is called
- `provider=codex-cli`: analysis uses your local Codex CLI session
- `provider=openai`: prompts go to the OpenAI Responses API
- Recognized credentials (API keys, classic and fine-grained GitHub tokens, AWS access keys, Slack tokens, npm tokens, bearer tokens, password assignments, private keys, and URL userinfo) and both slash forms of the home path are redacted before caches, prompts, JSON, and HTML. Pattern-based redaction cannot guarantee every sensitive fact is removed
- Report and profile files are written so only your user can read them (mode `0600`)
- Reports may still contain project names, thread titles, and other local development context

Review `report.html` and `report.json` before sharing. See [Privacy and trust](docs/privacy-and-trust.md), the [privacy policy](docs/privacy-policy.md), and [terms](docs/terms.md).

## Limitations

- Rollout and app-server schemas may drift across Codex versions
- Token estimates are conservative, not billing-accurate
- Model-assisted narratives are interpretations; incomplete collection also limits deterministic reports
- This is not a generic agent-log analyzer
- Windows support is not yet verified

## Docs and contributing

User and contributor guides: [docs/README.md](docs/README.md).

```bash
npm ci
npm run ci
npm run generate:test-report
bash scripts/install.sh
```

Read the [contributor guide](CONTRIBUTING.md) and [analyzer guidelines](docs/contributing-analyzers.md) before proposing changes. Under the contribution policy, automated GitHub dependency bots are not used to merge dependency updates. Maintainers review those changes.

If a report misses a session, [open an issue](https://github.com/mangeshraut712/codex-insights/issues/new/choose) with a synthetic example and the version you ran. Keep private reports and session logs off public issues. You can also [support development](https://github.com/sponsors/mangeshraut712).

## End-to-end verification

Synthetic CLI and browser journeys exercise generated reports and profiles without real session data or model calls. Run `npm run test:tester-army`; setup and limits are in [the end-to-end guide](docs/tester-army.md).

## License

[MIT](LICENSE), including the [standalone skill license](plugin/codex-insights/skills/insights/LICENSE.txt). Contributions follow [CONTRIBUTING.md](CONTRIBUTING.md); report sensitive vulnerabilities through [SECURITY.md](SECURITY.md).

[Repository guide](https://github.com/mangeshraut712/codex-insights/blob/main/REPOSITORY_GUIDE.md) · [Contributing](CONTRIBUTING.md) · [Agent instructions](https://github.com/mangeshraut712/codex-insights/blob/main/AGENTS.md)
