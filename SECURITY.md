# Security

This project reads local Codex session data on the machine where it runs. It does not upload reports by itself.

- Use `--local-only` (the `$insights` default) when you do not want model calls.
- Review `report.html`, `report.json`, and any timestamped copies in `~/.codex/usage-data/` before sharing them.
- See [docs/privacy-and-trust.md](docs/privacy-and-trust.md) for redaction limits and deletion.

To report a vulnerability, email **mbr63drexel@gmail.com**. Do not open a public issue for credential leaks or undisclosed collector bugs.

## Security review guidelines

- Check that exports exclude secrets, private prompts and local paths unless explicitly requested.
- Check that changes preserve access controls and keep each user's data isolated. For permission changes, look for tests covering both allowed and denied requests.
- Check how new inputs reach file operations, queries, rendered output, and external services. Use the project's validation and safe handling patterns.
- Keep credentials and personal data out of logs, examples, fixtures, and build artifacts. Review changes to dependencies and CI permissions for unnecessary access.
- Use synthetic data for verification. If a finding involves sensitive information, describe the impact privately through the project's reporting process and omit confidential details from public comments.
