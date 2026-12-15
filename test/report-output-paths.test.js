import assert from 'node:assert/strict'
import { access, mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import { runCli } from '../lib/cli.js'
import { writeReportFiles } from '../lib/report.js'
import { createSampleReport } from './fixtures/sample-report.js'

const conflict = /JSON and HTML report paths must be different/

test('report writer rejects aliased output paths without replacing an existing report', async t => {
  const outDir = await mkdtemp(path.join(os.tmpdir(), 'insights-output-'))
  t.after(() => rm(outDir, { recursive: true, force: true }))
  const existing = path.join(outDir, 'report.json')
  await writeFile(existing, '{"previous":true}')
  await assert.rejects(writeReportFiles(createSampleReport(), {
    outDir,
    htmlPath: `${outDir}/./report.json`,
  }), conflict)
  assert.equal(await readFile(existing, 'utf8'), '{"previous":true}')
})

test('CLI rejects conflicting custom destinations before cleanup or collection', async t => {
  const tempDir = await mkdtemp(path.join(os.tmpdir(), 'insights-output-'))
  t.after(() => rm(tempDir, { recursive: true, force: true }))
  const dest = path.join(tempDir, 'custom-report')
  await assert.rejects(runCli([
    'report', '--local-only', '--codex-home', tempDir, '--out-dir', tempDir,
    '--json-path', dest, '--html-path', dest, '--no-open',
  ], {
    cleanupExpiredReportCopies: () => assert.fail('must not touch the output directory'),
    collectThreadData: () => assert.fail('must not collect session data'),
  }), conflict)
})

test('the same new file through a directory alias is rejected before writing', async t => {
  const outDir = await mkdtemp(path.join(os.tmpdir(), 'insights-output-'))
  t.after(() => rm(outDir, { recursive: true, force: true }))
  const alias = path.join(outDir, 'alias')
  await symlink(outDir, alias, 'junction')
  await assert.rejects(writeReportFiles(createSampleReport(), {
    outDir,
    htmlPath: path.join(alias, 'report.json'),
  }), conflict)
  await assert.rejects(readFile(path.join(outDir, 'report.json')), { code: 'ENOENT' })
})

test('rejects new case-only aliases on a case-insensitive volume', async t => {
  const outDir = await mkdtemp(path.join(os.tmpdir(), 'insights-output-'))
  t.after(() => rm(outDir, { recursive: true, force: true }))
  const probe = path.join(outDir, 'probe')
  await writeFile(probe, '')
  const insensitive = await access(path.join(outDir, 'PROBE')).then(() => true, () => false)
  const options = { outDir, htmlPath: path.join(outDir, 'REPORT.JSON') }
  if (insensitive) {
    await assert.rejects(writeReportFiles(createSampleReport(), options), conflict)
    await assert.rejects(access(path.join(outDir, 'report.json')), { code: 'ENOENT' })
  } else {
    await writeReportFiles(createSampleReport(), options)
    assert.notEqual(await readFile(path.join(outDir, 'report.json'), 'utf8'), await readFile(options.htmlPath, 'utf8'))
  }
})
