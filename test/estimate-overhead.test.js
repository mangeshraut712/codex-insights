import test from 'node:test'
import assert from 'node:assert/strict'
import os from 'node:os'
import path from 'node:path'
import { promises as fs } from 'node:fs'
import { estimateLlmAnalysisCost } from '../lib/llm-insights.js'

test('estimate total includes the codex-cli overhead of chunk and combine summary calls', async () => {
  const cacheDir = await fs.mkdtemp(path.join(os.tmpdir(), 'codex-insights-estimate-'))
  try {
    // clampTranscript caps a transcript at 30,000 chars and appends a marker,
    // so every truncated transcript is over the long-transcript threshold.
    const estimate = await estimateLlmAnalysisCost({
      threadSummaries: [{
        id: 'long',
        cwd: '/repo/alpha',
        updatedAt: '2026-01-05T12:00:00.000Z',
        title: 'long',
        firstUserMessage: 'hi',
        transcriptForAnalysis: 'x'.repeat(30_023),
        userMessages: 2,
        durationMinutes: 2,
      }],
      options: { provider: 'codex-cli', cacheDir, facetLimit: 5 },
    })
    assert.ok(estimate.byStage.some(bucket => bucket.label === 'transcript_summary:chunk'))
    const stageSum = estimate.byStage.reduce((sum, bucket) => sum + bucket.totalTokens, 0)
    const modelSum = estimate.byModel.reduce((sum, bucket) => sum + bucket.totalTokens, 0)
    // Each bucket is rounded on its own, so allow a few tokens of drift.
    assert.ok(
      Math.abs(stageSum - estimate.estimatedTotalTokens) <= 8,
      `byStage sums to ${stageSum} but estimatedTotalTokens is ${estimate.estimatedTotalTokens}`,
    )
    assert.ok(
      Math.abs(modelSum - estimate.estimatedTotalTokens) <= 8,
      `byModel sums to ${modelSum} but estimatedTotalTokens is ${estimate.estimatedTotalTokens}`,
    )
  } finally {
    await fs.rm(cacheDir, { recursive: true, force: true })
  }
})
