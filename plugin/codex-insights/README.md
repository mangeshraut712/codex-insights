# Codex Insights

Private, trust-aware reports from local Codex sessions. Invoke `$insights` after installing this plugin.

This is a community plugin. It follows the official Codex plugin ingestion contract (`plugin.json` interface, skill `agents/openai.yaml`, and `validate_plugin.py`). It is not published by OpenAI and is not on the Codex official directory tab until OpenAI lists it.

## Install

```bash
codex plugin marketplace add mangeshraut712/codex-insights
codex plugin add codex-insights@codex-insights
```

Start a new Codex thread and type `$insights`. With no extra wording it builds a **local-only** report (zero model calls).

`$insights` runs the `codex-session-insights` CLI. Install that CLI as well (`npm install --global @mangeshraut712/codex-insights@latest`). On macOS, the wrapper also searches `/opt/homebrew/bin` and `~/.local/bin` because Codex Desktop often has a stripped `PATH`.

Ask `$insights` to create a shareable profile to export an aggregate-only `index.html` from Codex account aggregates, with a fallback to the latest local report when account stats are unavailable. Use `--source local` for machine-only data. Publishing is a separate, explicit step; see the [profile guide](https://github.com/mangeshraut712/codex-insights/blob/main/docs/shareable-profile.md).

With the matching 0.9.3 CLI, the private report suggests experiments based on repeated signals, such as a focused retry or a delivery checklist. See the [selection rules](skills/insights/references/report-modes.md). For a source build install both parts from the same checkout.

For an existing installation, [refresh the plugin and CLI](https://github.com/mangeshraut712/codex-insights/blob/v0.9.3/docs/install.md) and start a new thread.

## Capabilities

- **Interactive**: choose local-only, estimate, or a confirmed model-assisted report
- **Read**: local Codex session metadata and transcript excerpts on this machine

The plugin does not write repository files from report recommendations.

## Privacy

Local-only is the default. Estimate does not send session text to a model. Model-assisted mode sends redacted excerpts only after you confirm. Policy: [privacy policy](https://github.com/mangeshraut712/codex-insights/blob/main/docs/privacy-policy.md). Terms: [terms](https://github.com/mangeshraut712/codex-insights/blob/main/docs/terms.md).
