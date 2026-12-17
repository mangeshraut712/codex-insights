import datetime
import importlib.util
import io
import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch
import urllib.error

SPEC = importlib.util.spec_from_file_location('adoption', Path(__file__).with_name('update-adoption.py'))
adoption = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(adoption)


class AdoptionTests(unittest.TestCase):
    def series(self):
        end = datetime.date(2026, 3, 1)
        def date(offset):
            return str(end - datetime.timedelta(days=offset))

        def response(days, count, offset=0):
            return {'package': '@owner/pkg', 'start': date(offset + days - 1), 'end': date(offset),
                    'downloads': count}

        rows = [{'day': date(i), 'downloads': 29 - i} for i in range(30)]
        return end, [response(30, rows), response(30, 435), response(7, 182),
                     response(7, 133, 7), response(1, 29)]

    def test_fixed_windows_match_daily_counts_and_update_only_marked_table(self):
        end, responses = self.series()
        with patch.object(adoption, 'fetch', side_effect=responses):
            metrics = adoption.downloads('@owner/pkg', end)
        self.assertEqual(metrics['previous_week']['end'], '2026-02-22')
        self.assertEqual(metrics['last_month']['start'], '2026-01-31')
        template = 'Intro\n<!-- adoption:start -->old<!-- adoption:end -->\nFooter'
        data = {'npm': metrics}
        updated = adoption.update_readme(template, data)
        self.assertTrue(updated.startswith('Intro\n'))
        self.assertTrue(updated.endswith('\nFooter'))
        self.assertIn('[182](https://api.npmjs.org/downloads/point/2026-02-23:2026-03-01/@owner/pkg)', updated)
        self.assertEqual(adoption.update_readme(updated, data), updated)
        for broken in ('', template * 2, '<!-- adoption:end --><!-- adoption:start -->'):
            with self.assertRaises(ValueError):
                adoption.update_readme(broken, data)

    def test_rejects_incomplete_duplicate_malformed_or_inconsistent_counts(self):
        for case in ('missing', 'duplicate', 'negative', 'wrong date', 'wrong package', 'total', '404'):
            end, responses = self.series()
            rows = responses[0]['downloads']
            if case == 'missing':
                rows.pop()
            elif case == 'duplicate':
                rows.append(rows[-1])
            elif case == 'negative':
                rows[0]['downloads'] = -1
            elif case == 'wrong date':
                responses[2]['end'] = '2026-02-28'
            elif case == 'wrong package':
                responses[0]['package'] = '@owner/other'
            elif case == 'total':
                responses[3]['downloads'] += 1
            else:
                responses[-1] = None
            with self.subTest(case=case), patch.object(adoption, 'fetch', side_effect=responses):
                with self.assertRaises(ValueError):
                    adoption.downloads('@owner/pkg', end)

    def test_unavailable_counts_preserve_published_snapshot_and_readme(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / 'docs').mkdir()
            (root / 'package.json').write_text(json.dumps({'name': '@owner/pkg', 'repository': {'url': 'https://github.com/owner/repo.git'}}))
            target = root / 'docs/adoption.json'
            before = json.dumps({'npm': {'status': 'published'}})
            target.write_text(before)
            readme = root / 'README.md'
            readme.write_text('original')
            for results in ([None], [{'name': '@owner/pkg'}, None]):
                with patch.object(adoption, '__file__', str(root / 'scripts/update-adoption.py')), \
                        patch.object(adoption, 'github', side_effect=[{}, []]), \
                        patch.object(adoption, 'fetch', side_effect=results):
                    with self.assertRaises(ValueError):
                        adoption.main(datetime.date(2025, 2, 1))
                self.assertEqual(target.read_text(), before)
                self.assertEqual(readme.read_text(), 'original')

    def test_only_404_means_missing(self):
        with patch.object(adoption.urllib.request, 'urlopen', side_effect=urllib.error.HTTPError('https://example.com', 404, 'missing', {}, None)):
            self.assertIsNone(adoption.fetch('https://example.com'))
        for code in (401, 403, 429, 500):
            with self.subTest(code=code), patch.object(adoption.urllib.request, 'urlopen', side_effect=urllib.error.HTTPError('https://example.com', code, 'error', {}, None)):
                with self.assertRaises(urllib.error.HTTPError):
                    adoption.fetch('https://example.com')

    def test_missing_package_keeps_downloads_unknown_and_paginates(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / 'scripts').mkdir()
            (root / 'docs').mkdir()
            (root / 'package.json').write_text(json.dumps({'name': '@owner/pkg', 'repository': {'url': 'git+https://github.com/owner/repo.git'}}))
            responses = [{'stargazers_count': 2, 'forks_count': 3}, [{'assets': [{'download_count': 4}]}] * 100, [{'assets': [{'download_count': 1}]}, {'draft': True, 'assets': [{'download_count': 9}]}]]
            with patch.object(adoption, '__file__', str(root / 'scripts/update-adoption.py')), patch.object(adoption, 'github', side_effect=responses), patch.object(adoption, 'fetch', return_value=None) as fetch, patch('sys.stdout', new=io.StringIO()):
                adoption.main()
            snapshot = json.loads((root / 'docs/adoption.json').read_text())
            self.assertEqual(snapshot['github']['release_asset_downloads_lifetime'], 401)
            self.assertEqual(snapshot['github']['published_releases'], 101)
            self.assertEqual(snapshot['npm']['status'], 'not_published')
            self.assertIsNone(snapshot['npm']['last_month'])
            self.assertEqual(fetch.call_count, 1)

    def test_network_error_does_not_replace_previous_snapshot(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / 'scripts').mkdir()
            (root / 'docs').mkdir()
            (root / 'package.json').write_text(json.dumps({'name': '@owner/pkg', 'repository': {'url': 'https://github.com/owner/repo.git'}}))
            target = root / 'docs/adoption.json'
            target.write_text('previous snapshot')
            with patch.object(adoption, '__file__', str(root / 'scripts/update-adoption.py')), patch.object(adoption, 'github', side_effect=TimeoutError('network')):
                with self.assertRaises(TimeoutError):
                    adoption.main()
            self.assertEqual(target.read_text(), 'previous snapshot')


if __name__ == '__main__':
    unittest.main()
