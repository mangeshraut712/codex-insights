# Compatibility and validation

## Version 0.9.3

Use `npm install --global @mangeshraut712/codex-insights@latest` to install or upgrade the CLI. [Refresh the plugin separately](install.md).

## Previous version 0.9.2

Install or update the CLI with `npm install --global @mangeshraut712/codex-insights@0.9.2`. Verify `codex-session-insights --version` prints `0.9.2`. [Refresh the plugin separately](install.md) for the explicit `$insights` prompts and on-demand references.

## Previous version 0.9.1

[0.9.1](https://github.com/mangeshraut712/codex-insights/releases/tag/v0.9.1) introduced the local-first skill used in the [published comparison](https://mangeshraut712.github.io/mangeshs-merge-guide/insights/#benchmark). The 0.9.2 documentation patch keeps that workflow.

## Previous version 0.9.0

Install with `npm install -g @mangeshraut712/codex-insights@0.9.0` and verify that `codex-session-insights --version` prints `0.9.0`. See the [skill installation instructions](install.md) to use `$insights`.

The offline report adds optional workflow experiments and four aggregate fields under `summary` in schema 2. Older reports may lack `sessionsWithErrors`, `sessionsWithGitCommands`, `sessionsWithTokenUsage` and `peakSessionTokens`. A session with no positive token reading is excluded from concentration analysis by suppressing that comparison for the whole report. Existing `totalGitCommits` and `totalGitPushes` count command matches and cannot verify outcomes.

## Previous package · v0.7.4

Install the pinned version with `npm install -g @mangeshraut712/codex-insights@0.7.4`. Run `codex-session-insights --version` to check the installed binary. The [examples](examples.md) include synthetic data for testing without reading personal sessions.

## Previous package · v0.7.3

On November 28, 2026, the [release workflow](https://github.com/mangeshraut712/codex-insights/actions/runs/46178229448) published [v0.7.3](https://github.com/mangeshraut712/codex-insights/releases/tag/v0.7.3). The [registry metadata](https://registry.npmjs.org/%40mangeshraut712%2Fcodex-insights) and [provenance record](https://registry.npmjs.org/-/npm/v1/attestations/@mangeshraut712%2fcodex-insights@0.7.3) both identify [commit c3b3a11](https://github.com/mangeshraut712/codex-insights/commit/c3b3a1172e337421764610d51bd6e95327552b72).

On December 13 UTC, the SHA-512 digest of the [published archive](https://registry.npmjs.org/@mangeshraut712/codex-insights/-/codex-insights-0.7.3.tgz) matched the registry integrity value and the provenance subject. A fresh-cache run of `npx @mangeshraut712/codex-insights@0.7.3 --version` returned `0.7.3`. These checks verified artifact consistency and CLI startup. They did not authenticate the signing chain independently or access personal session history.

## Changes on main after v0.7.3

The following fixes landed on December 8, 2026. The published 0.7.3 archive predates all three.

| User-visible issue | Change | Regression test |
| --- | --- | --- |
| A thread moves to the archive during collection | [Keep its most recent listing](https://github.com/mangeshraut712/codex-insights/pull/34) | [Active and archived threads](https://github.com/mangeshraut712/codex-insights/blob/121bdcd2cbc49a624e974a7164993787a8cf489d/test/app-server-data.test.js#L266-L297) |
| The total estimate for a long session omits CLI overhead | [Include the cost of summary calls](https://github.com/mangeshraut712/codex-insights/pull/35) | [Stage and model totals](https://github.com/mangeshraut712/codex-insights/blob/121bdcd2cbc49a624e974a7164993787a8cf489d/test/estimate-overhead.test.js) |
| A very large timeout can become a one-millisecond timer | [Limit the value to the maximum supported delay](https://github.com/mangeshraut712/codex-insights/pull/37) | [Timer bounds](https://github.com/mangeshraut712/codex-insights/blob/121bdcd2cbc49a624e974a7164993787a8cf489d/test/model-provider.test.js#L96-L129) |

[CI on commit 121bdcd](https://github.com/mangeshraut712/codex-insights/actions/runs/47997277684) passed on Linux with Node 22, 24 and 26, plus a separate job for [synthetic CLI and browser journeys](tester-army.md). The three linked test files passed 27 tests locally on Node 24.22.0. All 13 CLI and seven browser journeys also passed on that runtime using synthetic inputs. Live account access and model quality remain outside those tests.

## Runtime and validation scope

The CLI requires Node 22.22.2+, Node 24.15+ or Node 26+. The interactive dependencies are Inquirer Prompts 8.8 and Ora 10. Development uses TypeScript 7, ESLint 10 and Node 26 type declarations. A targeted minimatch 11 override addresses [GHSA-g3hv-75wg-m249](https://github.com/advisories/GHSA-g3hv-75wg-m249) while retaining supported ESLint; keep it under review when ESLint updates its own dependency range.

The Codex plugin includes its wrapper, manifest, skill and assets. Copying only SKILL.md loses the wrapper. Install the plugin using the documented marketplace route and open a new thread. LaunchAgent scheduling is macOS-specific and remains opt-in; installation does not authorize publishing a profile.

Model defaults are pinned behavior, not a claim to use the newest or best model. Use the supported CLI model overrides only with models available to your account. Codex [app-server model/list](https://learn.chatgpt.com/docs/app-server) is the source for available models and reasoning efforts. Higher reasoning is not evidence of better report quality. Deterministic local-only mode requires no model calls.

Run `npm ci && npm run ci` for tests, lint, JavaScript/type checks, documentation links and package inspection. The suite uses fixtures; it does not prove generated narrative quality or inspect your personal sessions.

## Historical checks · November 14, 2026

On 14 November 2026, the source candidate passed 128 JavaScript tests, 20 synthetic CLI/browser journeys, lint, typechecking and documentation/package checks. Hosted Node 22/24/26 tests and CodeQL passed on the merged source. Earlier plugin validation passed; this documentation refresh does not change the plugin. See [app-server compatibility](app-server-compatibility.md) for the separately verified live collection and discovery limits. Windows runtime support and model-quality benchmarks remain unverified.

On that date, npm’s `latest` tag pointed to **0.7.1**. The [release workflow](https://github.com/mangeshraut712/codex-insights/actions/runs/43574434577) passed and published with provenance. Fresh-cache npx returned version 0.7.1 and generated a local-only app-server HTML/JSON report with one analyzed session, zero read failures, no coverage warnings and JSON permissions 0600. The bounded check discovered four sessions and left three over the explicit one-session cap; it is not a full-history analysis. The published tarball SHA-1 is `2f7fba6b63ec3d452f1b2176aad6651516aebe17`.
