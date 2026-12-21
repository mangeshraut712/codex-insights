import { test } from 'node:test'
import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { access, mkdir, mkdtemp, symlink, writeFile, appendFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import {
  reconcile,
  normalizeMessages,
  usageReport,
  contains,
  canonical,
  fingerprint,
} from '../lib/usage.js'
import { summarizeThread } from '../lib/codex-data.js'
import { collectAppServerThreadSummaries } from '../lib/app-server-data.js'

const cwd = path.resolve('demo')
const thread = { id: 'main', createdAt: 10, updatedAt: 130, cwd, tokensUsed: 0 }
const msg = (message) => ({
  type: 'event_msg',
  timestamp: '2026-01-01T00:00:00Z',
  payload: { type: 'user_message', message },
})
const modern = (id, text) => ({
  ...msg(''),
  payload: { type: 'item_completed', item: { type: 'UserMessage', id, content: [{ text }] } },
})
const usage = (n) => ({
  input_tokens: n - 10,
  cached_input_tokens: 15,
  output_tokens: 10,
  reasoning_output_tokens: 5,
  total_tokens: n,
})
const row = (id, n, snapshot, owner = 'main') => ({
  type: 'token_usage_record',
  payload: {
    thread_id: owner,
    response_id: id,
    usage: usage(n),
    thread_token_usage: snapshot && usage(snapshot),
  },
})

test('legacy SQLite regression through the checkout CLI', (t) => {
  const python = process.platform === 'win32' ? 'python' : 'python3'
  if ([python, 'sqlite3'].some((bin) => spawnSync(bin, ['--version']).error?.code === 'ENOENT'))
    return t.skip('Integration requires Python and sqlite3')
  const result = spawnSync(python, [fileURLToPath(new URL('./fixtures/usage.py', import.meta.url))], {
    encoding: 'utf8',
  })
  assert.equal(result.status, 0, result.stdout + result.stderr)
})

test('paired formats count once and genuine repeated multiline prompts survive', () => {
  const text = 'Verify\nthis'
  const items = normalizeMessages([
    null,
    msg(text),
    modern('a', text),
    modern('a', text),
    modern('b', text),
    msg(text),
    modern(null, 'next'),
    modern(null, 'next'),
    modern(null, null),
  ])
  assert.deepEqual(
    items.filter((e) => e.payload).map((e) => e.payload.message),
    [text, text, 'next', 'next'],
  )
  assert.equal(items.at(-1).type, 'unsupported_message')
})

test('response ownership and overlapping sources survive abort, compaction and resets', () => {
  const events = [
    row('a', 100, 100),
    row('a', 100, 100),
    row('b', 100, 200),
    row('worker', 90, 90, 'worker'),
    { type: 'compacted' },
    { type: 'event_msg', payload: { type: 'turn_aborted' } },
    row('c', 100, 100),
  ]
  const r = reconcile(events, thread)
  assert.equal(r.tokenUsage.totalTokens, 300)
  assert.equal(r.tokenUsage.inputTokens, 270)
  assert.equal(r.tokenUsage.reasoningOutputTokens, 15)
  assert.equal(r.tokenUsage.outputTokens, 30)
  assert.match(r.accounting.diagnostics.join(' '), /reset/)
  assert.equal(reconcile([row('a', 100, 300)], thread).tokenUsage.totalTokens, 300)
  assert.equal(reconcile([], { ...thread, tokensUsed: 83 }).tokenUsage.totalTokens, 83)
  assert.equal(reconcile([], thread).accounting.source, 'unknown')
  assert.equal(reconcile([row(null, 100), row(null, 100)], thread).tokenUsage.totalTokens, 100)
  assert.match(
    reconcile([row('a', 100), row('a', 150)], thread).accounting.diagnostics.join(' '),
    /conflict/,
  )
})

test('canonical project roots match symlink and case-only aliases', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'InsightsCase-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const nested = path.join(dir, 'src')
  await mkdir(nested)
  const link = path.join(path.dirname(dir), `${path.basename(dir)}-link`)
  await symlink(dir, link)
  t.after(() => rm(link, { force: true }))
  const alias = path.join(path.dirname(dir), path.basename(dir).toUpperCase())
  const insensitive = await access(alias).then(() => true, () => false)

  assert.equal(contains(canonical(dir), nested), true)
  assert.equal(contains(dir, nested), true)
  assert.equal(contains(link, nested), true)
  assert.equal(contains(canonical(dir), path.join(link, 'src')), true)
  if (!insensitive) {
    assert.equal(contains(alias, nested), false)
    return
  }
  assert.equal(canonical(alias), canonical(dir))
  assert.equal(contains(canonical(alias), nested), true)
  assert.equal(contains(alias, nested), true)
})

test('canonical boundaries exclude sibling turns, summaries and overlapping cumulative totals', () => {
  const root = canonical(cwd)
  assert.equal(contains(root, path.join(cwd, 'nested')), true)
  assert.equal(contains(root, cwd + '-other'), false)
  const events = [
    msg('test feature'),
    row('a', 100, 100),
    { type: 'turn_context', payload: { cwd: cwd + '-other' } },
    msg('unrelated content'),
    row('b', 120, 220),
  ]
  const mixed = summarizeThread(thread, events)
  assert.equal(mixed.accounting.mixed, true)
  const scoped = summarizeThread(thread, events, { projectRoot: root })
  assert.equal(scoped.tokenUsage.totalTokens, 100)
  assert.doesNotMatch(JSON.stringify(scoped), /unrelated content/)
  assert.equal(scoped.userMessages, 1)
  assert.equal(
    reconcile(
      [row('a', 100, 200), { type: 'turn_context', payload: { cwd: cwd + '-other' } }],
      thread,
    ).accounting.ledger.at(-1).project,
    'ambiguous',
  )
})

test('agent references retain nested and orphan workers without adding child totals to parents', () => {
  const agents = [null, '0', '1', 'absent'].map((parentId, i) => ({
    id: String(i),
    parentId,
    delegated: !!parentId,
    commandFailures: [{ command: 'npm test', exitCode: 1 }],
    tokenUsage: { totalTokens: 100 },
  }))
  const r = usageReport(agents)
  assert.equal(r.primary, 100)
  assert.equal(r.delegated, 300)
  assert.equal(r.orphans, 1)
  assert.equal(r.agents[2].parentId, '1')
  assert.equal(r.repeated[0].count, 4)
  assert.ok(r.agents.every((a) => a.outcome === 'unverified'))
})

test('mock app-server worker uses owned records with no direct messages and handles appended rollout', async (t) => {
  const dir = await mkdtemp(path.join(tmpdir(), 'usage-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const worker = {
    ...thread,
    path: path.join(dir, 'worker.jsonl'),
    source: 'subAgent',
    parentThreadId: 'parent',
    turns: [],
  }
  await writeFile(worker.path, JSON.stringify(row('a', 100)) + '\n')
  const before = await fingerprint(worker, null)
  await appendFile(worker.path, JSON.stringify(row('b', 100)) + '\n')
  assert.notEqual(await fingerprint(worker, null), before)
  const createClient = async () => ({
    request: async (method) => (method === 'thread/list' ? { data: [worker] } : { thread: worker }),
    close() {},
  })
  const result = await collectAppServerThreadSummaries({
    createClient,
    includeSubagents: true,
    localOnly: true,
  })
  assert.equal(result.summaries[0].tokenUsage.totalTokens, 200)
  assert.equal(result.coverage.conversations, 0)
})

test('prompt secrets do not survive normalization into summaries', () => {
  const secret = 'sk-' + 'A'.repeat(48)
  const s = summarizeThread(thread, [modern('abc', 'API key ' + secret), row('a', 100)])
  assert.ok(!JSON.stringify(s).includes(secret))
})

test('rollout helper accepts response-only usage and selects the requested owner', async (t) => {
  const { readRolloutTokenUsage } = await import('../lib/rollout-tokens.js')
  const dir = await mkdtemp(path.join(tmpdir(), 'owner-'))
  t.after(() => rm(dir, { recursive: true, force: true }))
  const file = path.join(dir, 'rollout.jsonl')
  await writeFile(
    file,
    [row('a', 100), row('c', 80, 80, 'worker')].map((e) => JSON.stringify(e)).join('\n'),
  )
  assert.equal((await readRolloutTokenUsage(file, 'worker')).totalTokens, 80)
  assert.equal((await readRolloutTokenUsage(file, 'main')).totalTokens, 100)
})

test('late response stays with its original project and direction', () => {
  const context = (turn_id, cwd) => ({ type: 'turn_context', payload: { turn_id, cwd } })
  const a = row('a', 100)
  a.payload.turn_id = 'first'
  const prompt = msg('test result')
  prompt.payload.turn_id = 'first'
  const r = reconcile([context('first', cwd), prompt, context('next', cwd + '-other'), a], thread)
  assert.deepEqual(r.accounting.ledger, [{ project: cwd, tokens: 100, direction: 'validation' }])
})
