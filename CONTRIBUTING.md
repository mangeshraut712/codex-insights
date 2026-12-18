# Contributing

Read [docs/contributing-analyzers.md](docs/contributing-analyzers.md) before changing collectors, redaction, or report metadata. User-facing install and usage live in [README.md](README.md) and [docs/install.md](docs/install.md). Claude Code `/insights` mapping: [docs/claude-insights.md](docs/claude-insights.md).

```bash
npm ci
npm run ci
npm run generate:test-report
bash scripts/install.sh
```

GitHub Actions runs `npm test`, `npm run lint`, `npm run check`, and `npm pack --dry-run` on Node 22, 24, and 26 (supported versions: `^22.22.2 || ^24.15.0 || >=26.0.0`). `npm run lint` is ESLint. `npm run check` syntax-checks JS, typechecks `bin/` and `lib/`, and fails on broken relative documentation links and README images. Keep README, `docs/install.md`, `docs/claude-insights.md`, and the `$insights` skill in sync when install commands or default modes change. Vulnerability reports go to [SECURITY.md](SECURITY.md).

## Maintainers

This repository is maintained by **mangeshraut712** and **Cursor**. Do not enable Dependabot or other GitHub Apps that open bot pull requests. Do not merge `dependabot[bot]` or `cursor[bot]` commits. Dependency and Actions bumps happen in maintainer commits after review. Use the TypeScript version pinned in the lockfile.

Keep the GitHub About box in sync with `package.json`: description, homepage (`https://github.com/mangeshraut712/codex-insights#readme`), and topics matching `package.json` `keywords`.

Official Codex plugin-creator validator (vendored):

```bash
python3 -m pip install pyyaml
python3 scripts/validate_plugin.py plugin/codex-insights
```

If pip is blocked (PEP 668 / uv-managed Python):

```bash
uv run --with pyyaml python3 scripts/validate_plugin.py plugin/codex-insights
```

Directory packaging rules: [docs/plugin-directory.md](docs/plugin-directory.md). Do not set `developerName` to `OpenAI` or rename the marketplace to `openai-curated`.

Owner pushes from a Cursor environment need [docs/github-auth.md](docs/github-auth.md):

```bash
bash scripts/setup-github-auth.sh
unset GH_TOKEN GITHUB_TOKEN
bash scripts/check-github-auth.sh
```

## Documentation map

See [REPOSITORY_GUIDE.md](https://github.com/mangeshraut712/codex-insights/blob/main/REPOSITORY_GUIDE.md) for project references and documentation maintenance rules.
