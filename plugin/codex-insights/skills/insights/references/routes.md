# Installation, models and profile exports

## Run

Use `<plugin-root>/scripts/run-insights.mjs`. The plugin root is the directory that contains `.codex-plugin/` and `scripts/`. The wrapper looks for `codex-session-insights` on PATH and in common install dirs (`/opt/homebrew/bin`, `/usr/local/bin`, `~/.local/bin`) so Codex Desktop can find a global CLI even when its PATH is stripped. If the CLI is missing, install it with `npm install --global @mangeshraut712/codex-insights` and start a new thread. The wrapper honors the caller’s PATH before checking fallback directories. Do not install the unscoped `codex-session-insights` npm package; it is an older upstream release.

## Choose a route

If the user does not name a mode, use **local-only**.

| User intent | Command |
| --- | --- |
| Unspecified, private, offline, deterministic, no-model | `node <plugin-root>/scripts/run-insights.mjs --local-only --no-open` |
| Cost, tokens, or scope of a **model-assisted** run | `node <plugin-root>/scripts/run-insights.mjs --estimate-only --no-open` |
| Model-assisted / narrative / interpreted | Estimate first and show it. Confirm if the provider, scope or budget is not already authorized. Then `node <plugin-root>/scripts/run-insights.mjs --yes --no-open` |
| Shareable activity profile | `node <plugin-root>/scripts/run-insights.mjs profile`. This matches the Codex app profile: lifetime and peak tokens, longest chat, streaks, daily/weekly/cumulative token activity, activity insights, and most used skills and plugins. Name and handle default to the Codex display name and username; pass `--name` / `--handle` only if the user picks different ones. If account stats are unavailable it falls back to the local report (generate one first with `--local-only --days 0 --no-open`). Use `--source local` when the user wants a machine-only profile, and `--source account` to fail instead of falling back. |
| Keep the profile and skill updated automatically | Only when the user asks for automatic or scheduled updates. With a publish target the user named: `node <plugin-root>/scripts/run-insights.mjs schedule install --repo <owner/name> [--every <hours>] [--name "<name>"] [--handle "<handle>"]`. Without one, omit `--repo` (updates the skill and the local profile only). Check with `schedule status`; stop with `schedule remove`. |

## After a profile export

- Give the local `index.html` and `profile.json` paths (default `~/.codex/usage-data/profile/`) and say which source was used (the command prints `Codex account stats` or `local report`). Explain that it is a static snapshot of aggregate data and omits titles, paths, prompts, and narrative text. For a local-report profile, state analyzed vs discovered coverage and do not present those counts as lifetime totals. If the command printed an activity-insights warning, tell the user those panels are empty.
- Scheduling with `--repo` authorizes the tool to push the profile's `index.html` and `profile.json` to that repository on every run where the stats changed. Confirm the repository with the user before installing it; never add `--repo` on your own.
- The Codex app's own profile has a Private setting. This page does not change that setting; it makes a separate static copy that is public only once the user publishes it.
- Ask the user to review the page before publication. For a web link, follow the [profile publishing guide](https://github.com/mangeshraut712/codex-insights/blob/main/docs/shareable-profile.md); publish only if the user explicitly asks for that step. Do not upload `report.json` or `report.html` as part of profile publishing.
