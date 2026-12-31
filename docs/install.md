# Install Codex Insights and `$insights`

Requires [Node.js](https://nodejs.org) `^22.22.2 || ^24.15.0 || >=26.0.0`. The `$insights` skill also needs the [Codex CLI](https://github.com/openai/codex).

Check `node --version` before running the installer. If it shows an older Node, install a supported version from the [official Node.js download page](https://nodejs.org/en/download) and open a new terminal. Verify that `command -v node` points to the new installation, then retry. The installer does not replace your system Node automatically.

## Codex skill

```bash
codex plugin marketplace add mangeshraut712/codex-insights
codex plugin add codex-insights@codex-insights
```

Start a **new** Codex thread and type `$insights`. With no extra wording it builds a **local-only** report (zero model calls). That is stricter than Claude Code `/insights`, which is model-assisted. Ask for an estimate or a model-assisted report when you want those routes. See [Claude Code `/insights` mapping](claude-insights.md).

The 0.9.2 skill requires explicit invocation on hosts that respect its policy. The entry file routes advanced requests to its bundled references. Keep the complete plugin together.

## CLI

```bash
npm install --global @mangeshraut712/codex-insights@latest
codex-session-insights --local-only
```

Or without a global installation: `npx @mangeshraut712/codex-insights@latest --local-only`. Pin `@mangeshraut712/codex-insights@0.9.2` for a reproducible release. The unscoped `codex-session-insights` package is an older upstream release. The GitHub source route remains `npx github:mangeshraut712/codex-insights --local-only`.

After a global install, the same flags work as `codex-session-insights`.

## Both in one step

```bash
curl -fsSL https://raw.githubusercontent.com/mangeshraut712/codex-insights/HEAD/scripts/install.sh | bash
```

That installs `codex-session-insights` and enables `$insights`. From a git checkout, `bash scripts/install.sh` installs from the files you already have.

## From source

```bash
git clone https://github.com/mangeshraut712/codex-insights.git
cd codex-insights
npm ci
bash scripts/install.sh
```

## Verify

```bash
codex-session-insights --help
codex plugin list
```

`$insights` is ready when `codex-insights@codex-insights` is installed and enabled **and** `codex-session-insights` is on the PATH the Codex app can see. Packaging matches the official Codex plugin contract; it is still a community marketplace listing. See [Plugin directory](plugin-directory.md).

On **macOS**, Homebrew Node often lives at `/opt/homebrew/bin` and a user npm prefix at `~/.local/bin`. Codex Desktop may spawn `$insights` with a PATH that includes neither. `scripts/install.sh` looks for `codex` in those locations, and the `$insights` wrapper checks them after the caller’s PATH when it runs `codex-session-insights`. If a terminal can run the CLI but `$insights` cannot, add the install prefix to `~/.zshrc` and start a **new** Codex thread:

```bash
export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
```

## Update

Update both the CLI and the installed `$insights` plugin with one command:

```bash
curl -fsSL https://raw.githubusercontent.com/mangeshraut712/codex-insights/HEAD/scripts/install.sh | bash
```

The installer refreshes the marketplace snapshot and reinstalls the plugin. Start a new Codex thread afterward. From a checkout, run `git pull origin main` and then `bash scripts/install.sh`.

For a plugin-only refresh after the CLI is already current, run `codex plugin marketplace upgrade codex-insights`, then remove and re-add `codex-insights@codex-insights`.

Verify with `codex-session-insights --version` (compare with `npm view @mangeshraut712/codex-insights@latest version`) and `codex plugin list`, then start a fresh thread and invoke `$insights` for a local-only report.

In an interactive zsh terminal, paste `codex-session-insights --version` on its own line. Text such as `# should print 0.4.1` after the command can be passed as CLI arguments unless zsh's `interactivecomments` option is enabled.

To stop updating by hand, run `codex-session-insights schedule install` (add `--repo owner/name` to also publish your profile). It checks for new releases every 12 hours and reinstalls the CLI and `$insights` skill when one appears. See [Keep it updated automatically](shareable-profile.md#keep-it-updated-automatically).

0.6.0 adds `auto` and `schedule` for automatic updates of the CLI, the skill, and the published profile.

0.5.0 made `codex-session-insights profile` read your account-wide Codex stats, so the page matches the Codex app's Settings → Profile (which is private) instead of only this machine's sessions. See [Shareable profile](shareable-profile.md).

0.4.1 fixed reports built from the Codex app-server, which is the default source. In 0.4.0 those reports showed `(unknown model)` and zero tokens. The first run after updating from 0.4.0 re-reads previously analyzed sessions once so they get correct model and token data. Regenerate any profile page you exported with 0.4.0. See [Shareable profile](shareable-profile.md) for the report and web publishing steps.

## Uninstall

```bash
codex plugin remove codex-insights@codex-insights
codex plugin marketplace remove codex-insights
npm uninstall --global @mangeshraut712/codex-insights
```

## First report

```bash
codex-session-insights --local-only
codex-session-insights --estimate-only
```

Model-assisted CLI runs still estimate first unless you pass `--yes`. Latest reports land in `~/.codex/usage-data/report.html` with a timestamped copy beside them. See [Privacy and trust](privacy-and-trust.md) before sharing a report.

## Diagnose a missing CLI or npm login

Installing this public package does not require npm sign-in. `npm ping` checks registry connectivity; `npm whoami` checks publisher authentication and can report `ENEEDAUTH` even when installation works. Maintainers who need to publish can use `npm login --auth-type=web` and complete verification in the browser. Never paste email codes, passwords or tokens into a chat or issue.

An enabled plugin does not guarantee its companion CLI is installed. If the skill reports that it cannot locate `codex-session-insights`, run:

```bash
npm install --global @mangeshraut712/codex-insights@latest
codex-session-insights --version
codex-session-insights --help
npm config get prefix
```

On macOS/Linux, global executables live in the prefix's `bin` directory; on Windows they live directly in the prefix. If installation succeeds but the command is missing, check that directory against the terminal and agent PATH. The wrapper checks the common directories listed above, but a custom npm prefix must be added to the agent's PATH. Start a new Codex thread after changing its environment.

If an explicit `--data-source app-server` run reports that a response exceeds the buffer limit, it stops rather than returning a partial success. The default `--data-source auto` can fall back to local legacy data and records the fallback in the report. Check Trust & Coverage before treating a report as complete; an empty report is not proof that no sessions exist. The 8 MiB per-response bound remains in place, including unfinished responses spread across chunks. Several individually valid responses arriving together do not share one size allowance. Modern threads with `historyMode: paginated` are read through turn and item pages instead of a single full-history response. Item pages are scoped to the turns enumerated for that run; turns created afterward are picked up on the next run. Older threads keep their existing full-read path. A single oversized item or legacy response can still exceed the bound. Repeated history cursors and items for an unexpected turn fail explicitly instead of returning partial history.

For an uncapped deterministic collection of the history exposed by app-server, use `--local-only --data-source app-server --days 0 --limit 0 --include-archived --reanalyze --no-open`. Add `--include-subagents` to request delegated threads. Discovery is limited to the inventory returned by app-server: some server versions can omit locally stored subagents from `thread/list` even though individual reads work. A zero failed-read count does not prove that those omitted threads were discovered. Local reports separate measured short sessions from conversations and bound transcript excerpts; local-only mode makes no model calls.

See [release verification and compatibility](compatibility.md) for the published package, the changes on `main` and the earlier app-server checks.

See [local project and worker diagnostics](usage-coverage.md) for the checkout commands and limitations.
