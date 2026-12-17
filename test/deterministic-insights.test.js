import test from 'node:test'
import assert from 'node:assert/strict'
import os from 'node:os'
import path from 'node:path'
import { promises as fs } from 'node:fs'
import { buildReport, writeReportFiles } from '../lib/report.js'
import { buildDeterministicInsights } from '../lib/deterministic-insights.js'
import { createSampleReport } from './fixtures/sample-report.js'

test('buildDeterministicInsights derives conservative sections from report metrics', () => {
  const report = createSampleReport()
  const insights = buildDeterministicInsights(report)

  assert.equal(insights.basis, 'deterministic')
  assert.equal(insights.at_a_glance.basis, 'deterministic')
  assert.match(insights.at_a_glance.whats_working, /2 substantive sessions/)
  assert.match(insights.at_a_glance.whats_hindering, /command failure/)
  assert.equal(insights.project_areas.areas[0].name, 'codex-session-insights')
  assert.ok(insights.friction_analysis.categories.length > 0)
  assert.ok(insights.suggestions.agents_md_additions.length)
  assert.ok(insights.suggestions.features_to_try.length)
  assert.ok(insights.suggestions.usage_patterns.length)
})

test('buildDeterministicInsights states limitations instead of inferring outcomes', () => {
  const report = createSampleReport()
  report.summary.totalFailures = 0
  report.summary.totalToolErrors = 0
  report.charts.toolFailures = []
  report.charts.toolErrorCategories = []

  const insights = buildDeterministicInsights(report)

  assert.match(insights.friction_analysis.intro, /No command or tool failures were recorded/)
  assert.match(insights.interaction_style.narrative, /does not infer goal completion/)
  assert.match(insights.fun_ending.detail, /No model interpreted/)
})

test('buildDeterministicInsights uses singular grammar for one analyzed session', () => {
  const report = createSampleReport()
  report.metadata.threadCount = 1

  const insights = buildDeterministicInsights(report)

  assert.match(insights.at_a_glance.whats_working, /^1 substantive session was analyzed\./)
})

test('buildDeterministicInsights reports overlap without inferring switching cost', () => {
  const report = createSampleReport()
  report.summary.overlap.overlapEvents = 2

  const insights = buildDeterministicInsights(report)

  assert.match(insights.interaction_style.narrative, /2 cross-session 30-minute overlaps/)
  assert.match(insights.interaction_style.narrative, /does not establish switching cost/)
})


test('local-only friction includes the highest counts across both charts and renders them', async () => {
  const report = createSampleReport()
  report.charts.toolFailures = [
    { label: 'compile', value: 3 },
    { label: 'lint', value: 2 },
    { label: 'test', value: 1 },
  ]
  report.charts.toolErrorCategories = [{ label: 'timeout', value: 40 }]
  const before = structuredClone(report.charts)
  report.insights = buildDeterministicInsights(report)
  assert.deepEqual(report.insights.friction_analysis.categories.map(item => item.category),
    ['timeout', 'compile', 'lint'])
  assert.match(report.insights.friction_analysis.categories[0].description, /^40 recorded events/)
  assert.deepEqual(report.charts, before)

  const outDir = await fs.mkdtemp(path.join(os.tmpdir(), 'insights-friction-'))
  try {
    const { htmlPath, jsonPath } = await writeReportFiles(report, { outDir, archiveCopies: false })
    const html = await fs.readFile(htmlPath, 'utf8')
    const section = html.slice(html.indexOf('id="section-friction"'))
    const timeoutIndex = section.indexOf('<h3>timeout</h3>')
    const compileIndex = section.indexOf('<h3>compile</h3>')
    assert.ok(timeoutIndex >= 0 && compileIndex > timeoutIndex)
    assert.ok(section.includes('40 recorded events'))
    const saved = JSON.parse(await fs.readFile(jsonPath, 'utf8'))
    assert.equal(saved.insights.friction_analysis.categories[0].category, 'timeout')
  } finally {
    await fs.rm(outDir, { recursive: true, force: true })
  }
})

test('friction keeps the largest duplicate count without double-counting the charts', () => {
  const report = createSampleReport()
  report.charts.toolFailures = [{ label: 'timeout', value: 1 }]
  report.charts.toolErrorCategories = [{ label: 'timeout', value: 9 }]
  const categories = buildDeterministicInsights(report).friction_analysis.categories
  assert.equal(categories.length, 1)
  assert.equal(categories[0].category, 'timeout')
  assert.match(categories[0].description, /^9 recorded events/)
})

test('friction preserves command-before-tool ordering for equal counts', () => {
  const report = createSampleReport()
  report.charts.toolFailures = [{ label: 'compile', value: 5 }]
  report.charts.toolErrorCategories = [{ label: 'timeout', value: 5 }]
  assert.deepEqual(buildDeterministicInsights(report).friction_analysis.categories.map(item => item.category),
    ['compile', 'timeout'])
})

test('workflow signals use all sessions even without a thread preview and count errors once', async t => {
  const sessions = [600, 250, 150].map((totalTokens, i) => ({
    id: String(i), cwd: '/private/sentinel-project', title: 'sentinel-title',
    transcriptForAnalysis: 'sentinel-transcript', tokenUsage: { totalTokens },
    totalCommandFailures: i === 0 ? 12 : 0, toolErrors: i === 2 ? 0 : 12,
    gitPushes: i === 0 ? 5 : 0, gitCommits: i === 1 ? 1 : 0,
  }))
  const report = buildReport(sessions, { analysisMode: 'local-only', threadPreviewLimit: 0 })
  assert.deepEqual(report.threads, [])
  assert.equal(report.summary.sessionsWithErrors, 2)
  assert.equal(report.summary.sessionsWithGitCommands, 2)
  report.insights = buildDeterministicInsights(report)
  const { suggestions, on_the_horizon: horizon } = report.insights
  assert.match(suggestions.agents_md_additions[0].addition, /revision/)
  assert.match(suggestions.usage_patterns[0].detail, /2 sessions/)
  assert.match(horizon.opportunities[0].whats_possible, /60%/)
  assert.doesNotMatch(JSON.stringify([suggestions, horizon]), /sentinel/)
  const outDir = await fs.mkdtemp(path.join(os.tmpdir(), 'insights-workflow-'))
  t.after(() => fs.rm(outDir, { recursive: true, force: true }))
  const { htmlPath, jsonPath } = await writeReportFiles(report, { outDir, archiveCopies: false })
  const html = await fs.readFile(htmlPath, 'utf8')
  for (const id of ['section-features', 'section-patterns', 'section-horizon']) {
    assert.ok(html.includes('href="#' + id + '"') && html.includes('id="' + id + '"'))
  }
  const saved = JSON.parse(await fs.readFile(jsonPath, 'utf8'))
  assert.deepEqual(saved.insights.suggestions, suggestions)
})

test('one noisy session cannot establish recurrence, and sparse reports have no empty links', async t => {
  const report = buildReport([{ id: '1', gitPushes: 30, totalCommandFailures: 20,
    toolErrors: 20, tokenUsage: { totalTokens: 1000 } }], { analysisMode: 'local-only' })
  report.insights = buildDeterministicInsights(report)
  for (const items of Object.values(report.insights.suggestions)) {
    if (Array.isArray(items)) assert.deepEqual(items, [])
  }
  assert.deepEqual(report.insights.on_the_horizon.opportunities, [])
  const outDir = await fs.mkdtemp(path.join(os.tmpdir(), 'insights-sparse-'))
  t.after(() => fs.rm(outDir, { recursive: true, force: true }))
  const { htmlPath } = await writeReportFiles(report, { outDir, archiveCopies: false })
  assert.doesNotMatch(await fs.readFile(htmlPath, 'utf8'), /section-features|section-horizon/)
})

test('partial coverage takes priority and missing token readings suppress concentration', () => {
  const report = buildReport([1000, 1, 0].map((totalTokens, id) => ({
    id: String(id), tokenUsage: { totalTokens },
  })), { coverage: { failedToRead: 1, excludedUnseenOverCap: 7 } })
  const result = buildDeterministicInsights(report)
  assert.match(result.at_a_glance.quick_wins, /1 read failure/)
  assert.match(result.at_a_glance.quick_wins, /7 unseen sessions/)
  assert.match(result.at_a_glance.quick_wins, /1 session without positive token totals/)
  assert.deepEqual(result.on_the_horizon.opportunities, [])
})
