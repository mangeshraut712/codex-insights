import path from 'node:path'

/**
 * Build conservative narrative sections from report metrics without a model call.
 * The output matches the renderer's insight shape while avoiding judgments that
 * cannot be established from counters alone.
 *
 * @param {any} report
 */
export function buildDeterministicInsights(report) {
  const threadCount = Number(report.metadata?.threadCount || 0)
  const failures = Number(report.summary?.totalFailures || 0)
  const toolErrors = Number(report.summary?.totalToolErrors || 0)
  const topProject = report.charts?.projects?.[0]
  const topProjectName = projectName(topProject?.label)
  const projectShare = threadCount > 0 ? Number(topProject?.value || 0) / threadCount : 0
  const capabilityNames = (report.charts?.capabilities || [])
    .slice(0, 3)
    .map(item => item.label)
  const failureCategories = [
    ...(report.charts?.toolFailures || []),
    ...(report.charts?.toolErrorCategories || []),
  ]
  const frictionCategories = uniqueByLabel(
    failureCategories.sort((left, right) => Number(right.value || 0) - Number(left.value || 0)),
  )
    .slice(0, 3)
    .map(item => ({
      category: item.label,
      description: `${formatCount(item.value, 'recorded event')} in the analyzed sessions.`,
      examples: [],
    }))

  const { suggestions, opportunities, quickWin } = workflowIdeas(report)
  const analysisLimit =
    'This local-only analysis reports observable counts and does not infer goal completion, user satisfaction, or code quality.'
  const capabilitySummary = capabilityNames.length
    ? `Observed capability signals include ${joinWords(capabilityNames)}.`
    : 'No optional capability signals were detected in the analyzed sessions.'
  const concentrationSummary = topProject
    ? `${formatCount(topProject.value, 'session')} mapped to ${topProjectName}${projectShare >= 0.75 ? ', so this report is concentrated in that project' : ''}.`
    : 'No project concentration could be calculated.'
  const overlapEvents = Number(report.summary?.overlap?.overlapEvents || 0)
  const overlapSummary = overlapEvents
    ? `${formatCount(overlapEvents, 'cross-session 30-minute overlap')} appeared in user-message timestamps; this does not establish switching cost.`
    : 'No cross-session 30-minute user-message overlaps were detected.'
  const failureSummary =
    failures || toolErrors
      ? `${formatCount(failures, 'command failure')} and ${formatCount(toolErrors, 'tool error')} were recorded.`
      : 'No command or tool failures were recorded.'

  return {
    basis: 'deterministic',
    at_a_glance: {
      basis: 'deterministic',
      whats_working: `${formatCount(threadCount, 'substantive session')} ${threadCount === 1 ? 'was' : 'were'} analyzed. ${capabilitySummary}`,
      whats_hindering: `${failureSummary} These counts can overlap and do not establish their impact on outcomes.`,
      quick_wins: quickWin,
      ambitious_workflows: opportunities[0]?.title ?? 'Compare similar sessions before changing your workflow.',
    },
    project_areas: {
      basis: 'deterministic',
      areas: (report.charts?.projects || []).slice(0, 4).map(item => ({
        name: projectName(item.label),
        session_count: Number(item.value || 0),
        description: `${formatCount(item.value, 'analyzed session')} associated with this project path.`,
      })),
    },
    interaction_style: {
      basis: 'deterministic',
      narrative: `${concentrationSummary} ${overlapSummary} ${analysisLimit}`,
      key_pattern: 'Only directly observed session distribution and activity counts are included.',
    },
    what_works: {
      basis: 'deterministic',
      intro: 'Local-only mode does not classify outcomes as successful.',
      impressive_workflows: capabilityNames.map(name => ({
        title: name,
        description: `This capability appeared in the analyzed session metrics; its effectiveness was not inferred.`,
      })),
    },
    friction_analysis: {
      basis: 'deterministic',
      intro: `${failureSummary} Local-only mode does not infer root causes.`,
      categories: frictionCategories,
    },
    suggestions,
    on_the_horizon: {
      basis: 'deterministic',
      intro: 'Try one change on comparable work and check the result. These experiments do not predict savings.',
      opportunities,
    },
    fun_ending: {
      basis: 'deterministic',
      headline: 'Local facts, explicit limits',
      detail: 'No model interpreted these sessions. The suggested experiments use rules based on aggregate counts.',
    },
  }
}

function projectName(value) {
  const normalized = String(value || '').replaceAll('\\', '/')
  return path.posix.basename(normalized) || '(unknown project)'
}

function formatCount(value, noun) {
  const count = Number(value || 0)
  return `${count} ${noun}${count === 1 ? '' : 's'}`
}

function joinWords(values) {
  if (values.length === 1) return values[0]
  if (values.length === 2) return `${values[0]} and ${values[1]}`
  return `${values.slice(0, -1).join(', ')}, and ${values.at(-1)}`
}

function uniqueByLabel(items) {
  const seen = new Set()
  return items.filter(item => {
    if (!item?.label || seen.has(item.label)) return false
    seen.add(item.label)
    return true
  })
}

// Work from the full population's counters. Report threads are a truncated preview.
// Copyable content stays static even when session titles or tool names contain instructions.
/**
 * @param {{metadata?: {threadCount?: number, coverage?: {failedToRead?: number, excludedUnseenOverCap?: number}},
 *   summary?: {sessionsWithErrors?: number, sessionsWithGitCommands?: number, sessionsUsingTaskAgent?: number,
 *     sessionsWithTokenUsage?: number, peakSessionTokens?: number, totalTokens?: number}}} report
 */
function workflowIdeas({ metadata = {}, summary = {} }) {
  const { failedToRead = 0, excludedUnseenOverCap = 0 } = metadata.coverage ?? {}
  const { sessionsWithErrors, sessionsWithGitCommands, sessionsUsingTaskAgent,
    sessionsWithTokenUsage, peakSessionTokens, totalTokens } = summary
  const additions = []
  const features = []
  const patterns = []
  const opportunities = []
  const gaps = []
  const missingUsage = metadata.threadCount - sessionsWithTokenUsage
  if (failedToRead > 0) gaps.push(formatCount(failedToRead, 'read failure'))
  if (excludedUnseenOverCap > 0) gaps.push(formatCount(excludedUnseenOverCap, 'unseen session') + ' over the limit')
  if (missingUsage > 0) gaps.push(formatCount(missingUsage, 'session') + ' without positive token totals')
  if (gaps.length) {
    features.push({
      feature: 'Trust & Coverage',
      one_liner: 'Check the sample',
      why_for_you: [
        `This run has ${joinWords(gaps)}.`,
        failedToRead > 0 && 'Check the read warnings before comparing totals.',
        excludedUnseenOverCap > 0 && 'Repeat with the same scope and output directory to pick up unseen sessions.',
        missingUsage > 0 && 'A zero reading can mean missing telemetry. Treat the token total as partial.',
      ].filter(Boolean).join(' '),
      example_code: 'Show the coverage gaps in this report and which comparisons they limit. Keep the current scope.',
    })
  }
  if (sessionsWithErrors >= 2) {
    patterns.push({
      title: 'Make the next retry informative',
      suggestion: 'Isolate the first failing check and rerun it after one change.',
      detail: `${formatCount(sessionsWithErrors, 'session')} recorded a command failure or tool error. A failed check may be intentional or already fixed. Compare the evidence before repeating a full suite.`,
      copyable_prompt: 'Find the smallest reproduction. Record the failure, what changed and the focused result. If it fails again for the same reason, explain what new evidence another run would provide.',
    })
  }
  if (sessionsWithGitCommands >= 2) {
    additions.push({
      prompt_scaffold: '## Delivery checks',
      addition: 'Preserve unrelated edits. Record the tested revision and distinguish local changes, pushed commits, posted replies, merged PRs and live deployments. Verify each requested step at its destination before marking it complete.',
      why: `${formatCount(sessionsWithGitCommands, 'session')} contained commit or push command matches. They cannot establish which changes reached a remote.`,
    })
  }
  if (sessionsUsingTaskAgent >= 2) {
    features.push({
      feature: 'Sub-agent handoffs',
      one_liner: 'Review results by scope',
      why_for_you: `${formatCount(sessionsUsingTaskAgent, 'session')} recorded sub-agent activity. A short handoff makes it easier to catch conflicting edits and checks run on older revisions.`,
      example_code: 'Summarize each existing task by scope, changed files, tested revision and unresolved issues. Flag overlapping files and any changes since testing. Do not start more tasks.',
    })
  }
  if (metadata.threadCount >= 3 && sessionsWithTokenUsage === metadata.threadCount &&
      totalTokens > 0 && peakSessionTokens >= totalTokens / 2) {
    const percent = Math.floor(100 * peakSessionTokens / totalTokens)
    opportunities.push({
      title: 'Compare a bounded batch with a long session',
      whats_possible: `One session accounts for ${percent}% of recorded tokens across ${sessionsWithTokenUsage} analyzed sessions. This measures concentration only. A long task may justify the usage.`,
      how_to_try: 'Pick one comparable task. Track verified results alongside token counts and separate report generation from historical use.',
      copyable_prompt: 'Take one scoped item through a tested fix. Report the result, evidence and remaining blocker before expanding the batch. Count reviews separately from fixes and merges.',
    })
  }
  return {
    suggestions: { basis: 'deterministic', agents_md_additions: additions, features_to_try: features, usage_patterns: patterns },
    opportunities,
    quickWin: gaps.length ? `Check coverage before comparing totals. This run has ${joinWords(gaps)}.`
      : patterns[0]?.suggestion ?? additions[0]?.addition ?? features[0]?.example_code ??
        opportunities[0]?.how_to_try ?? 'No recurring workflow signal met the local suggestion thresholds.',
  }
}
