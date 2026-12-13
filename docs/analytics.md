# Adoption analytics

## Check the November 13 – December 12, 2026 snapshot

npm recorded [856 downloads](https://api.npmjs.org/downloads/point/2026-11-13:2026-12-12/@mangeshraut712/codex-insights) of `@mangeshraut712/codex-insights` over 30 days. These counts exclude the unscoped upstream package. The README badge and the snapshot’s rolling URL follow different moving windows. Use the fixed dates below to reproduce the historical count.

| UTC dates | npm downloads |
| --- | ---: |
| November 14 | 246 |
| November 20 | 103 |
| November 28 | 172 |
| Other 27 days | 335 |
| **Total** | **856** |

The first three dates are the days when versions were published. They account for 521 downloads. The timing alone cannot tell us who fetched the package or why. Automated and repeat downloads are possible on any day. Plugin installs through other channels and actual report runs are outside this measure.

Compare the [daily counts](https://api.npmjs.org/downloads/range/2026-11-13:2026-12-12/@mangeshraut712/codex-insights) with the [registry timestamps](https://registry.npmjs.org/%40mangeshraut712%2Fcodex-insights) using Python 3. This reads only public npm data.

```python
import json
from urllib.request import urlopen

def read(url):
    with urlopen(url, timeout=30) as response:
        return json.load(response)

package = "@mangeshraut712/codex-insights"
window = "2026-11-13:2026-12-12"
api = "https://api.npmjs.org/downloads"
daily = read(f"{api}/range/{window}/{package}")["downloads"]
total = read(f"{api}/point/{window}/{package}")["downloads"]
registry = read(f"https://registry.npmjs.org/{package}")
published = {registry["time"][v][:10] for v in registry["versions"]}
by_date = {row["day"]: row["downloads"] for row in daily}
on_release = {day: count for day, count in by_date.items() if day in published}
assert len(by_date) == len(daily) == 30
assert sum(by_date.values()) == total == 856
assert on_release == {"2026-11-14": 246, "2026-11-20": 103, "2026-11-28": 172}
assert total - sum(on_release.values()) == 335
```

## Refresh the aggregate counts

The machine-readable [snapshot](adoption.json) records its UTC retrieval time and source URLs. It contains public aggregate counts only; the installer sends no tracking events.

- **Stars and forks:** current GitHub repository counters, not people actively using the skill.
- **Release asset downloads:** sum across every page of GitHub releases. This excludes source archives, repository clones and npm downloads. Repeat downloads are included.
- **npm downloads:** the npm API’s last-month window, including its start/end dates when available. Downloads are not unique users or successful installs. A missing package is `not_published` and its download value is `null`, never an invented zero.
- API failures abort refresh and preserve the previous snapshot. Its date stays unchanged. Registry existence does not establish package quality or successful invocation.

Refresh from the repository root with `npm run metrics` (Python 3.9+, authenticated GitHub CLI and network access required). Review and commit `docs/adoption.json`; update any dated README summary from the same snapshot. No recurring job is installed.

Assess report accuracy and coverage separately using the [synthetic examples](examples.md) and [validation results](compatibility.md).
