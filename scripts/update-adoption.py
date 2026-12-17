#!/usr/bin/env python3
"""Refresh public, aggregate adoption data. Never reads account/session history."""
import argparse
import datetime
import json
from pathlib import Path
import subprocess
import urllib.error
import urllib.parse
import urllib.request


def fetch(url):
    request = urllib.request.Request(url, headers={'User-Agent': 'skill-adoption-report'})
    try:
        with urllib.request.urlopen(request, timeout=30) as response:
            return json.load(response)
    except urllib.error.HTTPError as error:
        if error.code == 404:
            return None
        raise


def github(path):
    return json.loads(subprocess.check_output(['gh', 'api', path], text=True, timeout=60))


def window(package, start, end, kind):
    url = f'https://api.npmjs.org/downloads/{kind}/{start}:{end}/{package}'
    result = fetch(url)
    if not result or (result.get('package'), result.get('start'), result.get('end')) != (
            package, str(start), str(end)):
        raise ValueError(f'Missing or mismatched npm data for {url}')
    return result, url


def downloads(package, end):
    """Use one UTC cutoff and compare every total with the daily series."""
    delta = datetime.timedelta
    start = end - delta(days=29)
    daily, source = window(package, start, end, 'range')
    counts = {}
    for row in daily['downloads']:
        day, count = row['day'], row['downloads']
        if day in counts or type(count) is not int or count < 0:
            raise ValueError(f'Invalid daily npm count for {day}')
        counts[day] = count
    expected = [str(start + delta(days=i)) for i in range(30)]
    if sorted(counts) != expected:
        raise ValueError('Incomplete npm daily series')
    result = {'daily_source': source}
    for key, days, offset in [('last_month', 30, 0), ('last_week', 7, 0),
                              ('previous_week', 7, 7), ('last_day', 1, 0)]:
        last = end - delta(days=offset)
        first = last - delta(days=days - 1)
        total, url = window(package, first, last, 'point')
        value = total['downloads']
        if type(value) is not int or value != sum(counts[str(first + delta(days=i))] for i in range(days)):
            raise ValueError(f'Inconsistent npm totals for {key}')
        result[key] = total
        result['downloads_source' if key == 'last_month' else key + '_source'] = url
    return result


def update_readme(text, data):
    begin, end = '<!-- adoption:start -->', '<!-- adoption:end -->'
    if text.count(begin) != 1 or text.count(end) != 1 or text.index(begin) > text.index(end):
        raise ValueError('Expected one adoption section in README.md')
    npm = data['npm']
    lines = [begin, '', '| UTC dates | npm downloads |', '| --- | ---: |']
    for key in ('last_day', 'last_week', 'previous_week', 'last_month'):
        row = npm[key]
        source = npm['downloads_source' if key == 'last_month' else key + '_source']
        period = row['start'] if key == 'last_day' else f"{row['start']} to {row['end']}"
        lines.append(f"| {period} | [{row['downloads']:,}]({source}) |")
    lines.extend(['', end])
    return text.split(begin)[0] + '\n'.join(lines) + text.split(end)[1]


def main(through=None):
    root = Path(__file__).resolve().parent.parent
    package = json.loads((root / 'package.json').read_text())
    repo = package['repository']['url'].removeprefix('git+').removeprefix('https://github.com/').removesuffix('.git')
    checked = datetime.datetime.now(datetime.timezone.utc).isoformat()
    info = github('repos/' + repo)
    assets = 0
    release_count = 0
    page = 1
    while True:
        releases = github(f'repos/{repo}/releases?per_page=100&page={page}')
        for release in releases:
            if release.get('draft'):
                continue
            release_count += 1
            assets += sum(asset['download_count'] for asset in release['assets'])
        if len(releases) < 100:
            break
        page += 1
    encoded = urllib.parse.quote(package['name'], safe='')
    registry_url = 'https://registry.npmjs.org/' + encoded
    registry = fetch(registry_url)
    readme = root / 'README.md'
    target = root / 'docs/adoption.json'
    metrics = {'last_month': None, 'downloads_source': None}
    if registry is not None:
        if registry['name'] != package['name']:
            raise ValueError('Unexpected npm package')
        today = datetime.datetime.fromisoformat(checked).date()
        end = through if through is not None else today - datetime.timedelta(days=1)
        if end >= today:
            raise ValueError('Choose a completed UTC day')
        metrics = downloads(package['name'], end)
        metrics['latest_version'] = registry['dist-tags']['latest']
    elif target.exists() and json.loads(target.read_text())['npm']['status'] == 'published':
        raise ValueError('Previously published npm package unavailable')
    data = {
        'checked_at': checked,
        'repository': repo,
        'github': {'source': 'https://api.github.com/repos/' + repo,
                   'stars': info['stargazers_count'], 'forks': info['forks_count'],
                   'published_releases': release_count,
                   'release_asset_downloads_lifetime': assets},
        'npm': {'package': package['name'], 'source': registry_url,
                'status': 'published' if registry is not None else 'not_published',
                **metrics},
    }
    # Fetches complete before replacing the snapshot; network failures never become zeros.
    summary = update_readme(readme.read_text(), data) if registry is not None else None
    temporary = target.with_suffix('.json.tmp')
    temporary.write_text(json.dumps(data, indent=2) + '\n')
    if summary is not None:
        readme_temp = readme.with_suffix('.md.tmp')
        readme_temp.write_text(summary)
        readme_temp.replace(readme)
    temporary.replace(target)
    print(json.dumps(data, indent=2))


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--through', type=datetime.date.fromisoformat, help='Last completed UTC date (YYYY-MM-DD)')
    main(parser.parse_args().through)
