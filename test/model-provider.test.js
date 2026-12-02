import test from 'node:test'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import assert from 'node:assert/strict'
import { __test as providerTest, callTextModel } from '../lib/model-provider.js'

test('parseFirstJsonObject extracts and repairs wrapped JSON', () => {
  const parsed = providerTest.parseFirstJsonObject(
    'preamble\n{"headline":"Line 1\nLine 2","detail":"ok"}\ntrailer',
  )

  assert.deepEqual(parsed, {
    headline: 'Line 1\nLine 2',
    detail: 'ok',
  })
})

test('extractCodexExecResult returns final agent text and normalized usage', () => {
  const stdout = [
    '{"type":"item.completed","item":{"type":"agent_message","text":"draft"}}',
    '{"type":"item.completed","item":{"type":"agent_message","text":"final answer"}}',
    '{"type":"turn.completed","usage":{"input_tokens":120,"cached_input_tokens":30,"output_tokens":12}}',
  ].join('\n')

  const result = providerTest.extractCodexExecResult(stdout)

  assert.equal(result.text, 'final answer')
  assert.deepEqual(result.usage, {
    inputTokens: 120,
    cachedInputTokens: 30,
    outputTokens: 12,
    totalTokens: 162,
  })
})

test('buildModelCandidates dedupes primary and fallback models', () => {
  assert.deepEqual(
    providerTest.buildModelCandidates('gpt-5.3-codex-spark', [
      'gpt-5.4-mini',
      'gpt-5.4',
      'gpt-5.4-mini',
    ]),
    ['gpt-5.3-codex-spark', 'gpt-5.4-mini', 'gpt-5.4'],
  )
})

test('assertHttpsApiBase allows https endpoints and rejects cleartext or embedded credentials', () => {
  assert.equal(providerTest.assertHttpsApiBase('https://api.openai.com/v1/'), 'https://api.openai.com/v1')
  assert.throws(() => providerTest.assertHttpsApiBase('http://api.openai.com/v1'), /https/)
  assert.throws(() => providerTest.assertHttpsApiBase('https://user:secret@api.openai.com/v1'), /credentials/)
})

test('isRetryableModelError matches unavailable model failures', () => {
  assert.equal(
    providerTest.isRetryableModelError(
      new Error('Model gpt-5.3-codex-spark not available for this account'),
    ),
    true,
  )
  assert.equal(
    providerTest.isRetryableModelError(new Error('Unexpected JSON parse failure')),
    false,
  )
})

test('provider=openai gives up on a stalled Responses API call', async () => {
  const originalFetch = globalThis.fetch
  const signals = []
  // AbortSignal.timeout uses an unref'd timer; a real fetch keeps the loop alive, the stub does not.
  const keepAlive = setInterval(() => {}, 1000)
  globalThis.fetch = (_url, init) => {
    signals.push(init?.signal)
    return new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => reject(init.signal.reason))
    })
  }
  try {
    await assert.rejects(
      callTextModel({
        provider: 'openai',
        model: 'gpt-test',
        systemPrompt: 'system',
        userPrompt: 'user',
        options: { apiKey: 'test-key', timeoutMs: 50 },
      }),
    )
    assert.ok(signals.length > 0)
    assert.ok(signals.every(signal => signal instanceof AbortSignal))
  } finally {
    clearInterval(keepAlive)
    globalThis.fetch = originalFetch
  }
})

test('normalizeTimeoutMs keeps sane values and clamps ones a timer would turn into 1 ms', () => {
  assert.equal(providerTest.normalizeTimeoutMs(5000), 5000)
  assert.equal(providerTest.normalizeTimeoutMs('250'), 250)
  assert.equal(providerTest.normalizeTimeoutMs(2 ** 31), 2 ** 31 - 1)
  assert.equal(providerTest.normalizeTimeoutMs(Number.MAX_SAFE_INTEGER), 2 ** 31 - 1)
  assert.equal(providerTest.normalizeTimeoutMs(Infinity), 2 ** 31 - 1)
  assert.equal(providerTest.normalizeTimeoutMs(0), 15 * 60 * 1000)
  assert.equal(providerTest.normalizeTimeoutMs(-1), 15 * 60 * 1000)
  assert.equal(providerTest.normalizeTimeoutMs(undefined), 15 * 60 * 1000)
  assert.equal(providerTest.normalizeTimeoutMs(NaN), 15 * 60 * 1000)
})

test('a very large timeoutMs does not make the codex-cli call time out immediately', { skip: process.platform === 'win32' }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'codex-stub-'))
  const stub = path.join(dir, 'codex')
  fs.writeFileSync(
    stub,
    '#!/bin/sh\nsleep 0.3\necho \'{"type":"item.completed","item":{"type":"agent_message","text":"{}"}}\'\n',
    { mode: 0o755 },
  )
  try {
    await assert.doesNotReject(
      callTextModel({
        provider: 'codex-cli',
        model: 'm',
        systemPrompt: 's',
        userPrompt: 'u',
        options: { codexBin: stub, timeoutMs: 2 ** 31 },
      }),
    )
  } finally {
    fs.rmSync(dir, { recursive: true, force: true })
  }
})
