# Adoption analytics

[Compare both skills on the public dashboard](https://mangeshraut712.github.io/mangeshs-merge-guide/analytics/). Select a period, inspect daily counts or download a CSV. Every time you open the dashboard, your browser checks both packages directly with npm for the same 35 complete UTC days. The dated snapshot stays visible if the request fails. No private GitHub traffic or skill activity is included.


## Read the [current snapshot](adoption.json)

The [README table](../README.md#project-status-and-adoption) uses one UTC cutoff for the last complete day, the seven days ending on that day, the preceding seven days and the last 30 days. Compare the two weeks directly. Adding all four rows would count some downloads more than once.

The npm badge can lag behind fixed-date queries. For example, on December 17, 2026 the rolling week ended December 15 with [328 downloads](https://api.npmjs.org/downloads/point/2026-12-09:2026-12-15/@mangeshraut712/codex-insights). The week ending December 16 had [496](https://api.npmjs.org/downloads/point/2026-12-10:2026-12-16/@mangeshraut712/codex-insights). Both windows predate version 0.8.0. A release date alone cannot establish which version people downloaded.

## Refresh the counts

Run `npm run metrics` from the repository root with Python 3.9+, an authenticated GitHub CLI and network access. The default cutoff is yesterday in UTC. To reproduce a prior window, run `npm run metrics -- --through 2026-12-16`. The date controls download windows only. GitHub counters and the registry version reflect retrieval time.

The script compares all four fixed-date totals with 30 daily values. Missing dates, duplicate days, mismatched packages and conflicting totals stop the update before either file changes. If npm is still processing yesterday's figures, retry later. Review `git diff -- README.md docs/adoption.json` before publishing. No scheduled task or tracking code is installed.

- npm counts downloads of the scoped package across versions. Repeated and automated requests can count. These totals cannot measure unique users, plugin installs through GitHub or reports generated.
- GitHub stars, forks and published release counts describe the repository. Release asset counts exclude drafts, automatic source archives, clones and npm downloads.
- Private traffic data and session history stay out of the public snapshot. See [validation](compatibility.md) for installation and report checks.

## Historical example for November 13 – December 12, 2026

npm recorded [856 downloads](https://api.npmjs.org/downloads/point/2026-11-13:2026-12-12/@mangeshraut712/codex-insights) of `@mangeshraut712/codex-insights` over 30 days. These counts exclude the unscoped upstream package. Use the fixed dates below to reproduce the historical count.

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
