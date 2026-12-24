import test from 'node:test'
import assert from 'node:assert/strict'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import {
  archivedSummaryPath,
  createCoverage,
  loadSeenStore,
  loadUnseenAwarePopulation,
  persistAnalyzedSessions,
  readArchivedSummary,
  SEEN_SESSIONS_SCHEMA_VERSION,
} from '../lib/seen-sessions.js'

test('loadSeenStore recovers from corrupt JSON instead of failing the report', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'codex-insights-seen-'))
  await fs.writeFile(path.join(dir, 'seen-sessions.json'), '{', 'utf8')
  const store = await loadSeenStore(dir)
  assert.deepEqual(store.sessions, {})
})

test('loadSeenStore treats a wrong-shaped sessions field as corrupt', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'codex-insights-seen-'))
  try {
    for (const sessions of ['oops', [], 7]) {
      await fs.writeFile(
        path.join(dir, 'seen-sessions.json'),
        JSON.stringify({ schemaVersion: SEEN_SESSIONS_SCHEMA_VERSION, sessions }),
        'utf8',
      )
      const store = await loadSeenStore(dir)
      assert.deepEqual(store.sessions, {}, JSON.stringify(sessions))
    }
  } finally {
    await fs.rm(dir, { recursive: true, force: true })
  }
})

test('loadUnseenAwarePopulation refreshes a corrupt archived session summary', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'codex-insights-seen-'))
  const thread = { id: 'synthetic-thread', updatedAt: '2026-04-01T00:00:00.000Z' }
  const summary = {
    ...thread,
    userMessages: 2,
    durationMinutes: 2,
    transcriptForAnalysis: 'Synthetic substantive session.',
  }
  try {
    await persistAnalyzedSessions(dir, [summary])
    await fs.writeFile(archivedSummaryPath(dir, thread.id), '{', 'utf8')

    let reads = 0
    const result = await loadUnseenAwarePopulation({
      eligibleThreads: [thread],
      coverage: createCoverage('synthetic'),
      usageDataDir: dir,
      unseenLimit: 1,
      readSummary: async () => {
        reads += 1
        return summary
      },
    })

    assert.equal(reads, 1)
    assert.deepEqual(result.summaries, [summary])
    assert.equal(result.coverage.reused, 0)
    assert.equal(result.coverage.unseenAnalyzed, 1)
  } finally {
    await fs.rm(dir, { recursive: true, force: true })
  }
})

test('persistAnalyzedSessions redacts and privately stores archived summaries', async () => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'codex-insights-seen-'))
  const homeDir = '/Users/synthetic-archive'
  const secret = 'sk-proj-SYNTHETICARCHIVESECRET123456'
  const summary = {
    id: 'synthetic-private-thread',
    updatedAt: '2026-04-01T00:00:00.000Z',
    userMessages: 2,
    durationMinutes: 2,
    transcriptForAnalysis: `Use ${secret} from ${homeDir}/project.`,
  }
  try {
    await persistAnalyzedSessions(dir, [summary], { homeDir })

    const archivePath = archivedSummaryPath(dir, summary.id)
    const archiveText = await fs.readFile(archivePath, 'utf8')
    const restored = await readArchivedSummary(dir, summary.id, { homeDir })

    assert.doesNotMatch(archiveText, new RegExp(secret))
    assert.doesNotMatch(archiveText, new RegExp(homeDir))
    assert.match(archiveText, /\[REDACTED_API_KEY\]/)
    assert.doesNotMatch(JSON.stringify(restored), new RegExp(secret))
    assert.equal((await fs.stat(archivePath)).mode & 0o777, 0o600)
    assert.equal((await fs.stat(path.join(dir, 'seen-sessions.json'))).mode & 0o777, 0o600)
  } finally {
    await fs.rm(dir, { recursive: true, force: true })
  }
})

test('reuses a cached session when only its timestamp representation changes', async (t) => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'codex-insights-seen-'))
  t.after(() => fs.rm(dir, { recursive: true, force: true }))
  const summary = {
    id: 'synthetic-timestamp-thread',
    updatedAt: '2026-04-01T00:00:00.000Z',
    userMessages: 2,
    durationMinutes: 2,
    transcriptForAnalysis: 'Synthetic substantive session.',
  }
  await persistAnalyzedSessions(dir, [summary])
  const epochMs = Date.parse(summary.updatedAt)
  let reads = 0
  const load = (updatedAt) => loadUnseenAwarePopulation({
    eligibleThreads: [{ id: summary.id, updatedAt }],
    coverage: createCoverage('synthetic'),
    usageDataDir: dir,
    readSummary: async () => {
      reads += 1
      return { ...summary, updatedAt }
    },
  })

  const equivalent = await load(String(epochMs))
  assert.equal(equivalent.coverage.reused, 1)
  assert.equal(reads, 0)

  const changed = await load(String(epochMs + 1000))
  assert.equal(changed.coverage.reused, 0)
  assert.equal(reads, 1)
})

test('reuses a redacted summary on a read-only volume but requires new redactions to persist', async t => {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'codex-insights-seen-'))
  t.after(() => fs.rm(dir, { recursive: true, force: true }))
  const summary = { id: 'sample', transcriptForAnalysis: 'Safe example' }
  await persistAnalyzedSessions(dir, [summary])
  t.mock.method(fs, 'open', async () => {
    throw Object.assign(new Error('read only'), { code: 'EROFS' })
  })
  assert.equal((await readArchivedSummary(dir, summary.id)).id, summary.id)
  if (process.platform !== 'win32') {
    const file = archivedSummaryPath(dir, summary.id)
    await fs.chmod(file, 0o644)
    await assert.rejects(readArchivedSummary(dir, summary.id), { code: 'EROFS' })
    await fs.chmod(file, 0o600)
  }
  summary.transcriptForAnalysis = 'Read /Users/synthetic-home/project'
  await fs.writeFile(archivedSummaryPath(dir, summary.id), JSON.stringify({ summary }))
  await assert.rejects(readArchivedSummary(dir, summary.id, { homeDir: '/Users/synthetic-home' }), { code: 'EROFS' })
})
