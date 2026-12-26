import path from 'node:path'
import { realpathSync, createReadStream } from 'node:fs'
import { createHash } from 'node:crypto'
import { emptyTokenUsage, extractTokenSnapshot } from './token-counts.js'

export async function fingerprint(thread, scope) {
  const file = thread.rolloutPath ?? thread.path
  const hash = createHash('sha256').update(
    JSON.stringify([
      4,
      scope,
      file,
      thread.cwd,
      thread.source,
      thread.parentThreadId,
      thread.agentRole,
      thread.tokensUsed,
      thread.model,
      thread.updatedAt,
    ]),
  )
  if (file) {
    try {
      for await (const chunk of createReadStream(file)) hash.update(chunk)
    } catch {
      return null
    }
  }
  return hash.digest('hex')
}

export function canonical(dir) {
  if (typeof dir !== 'string' || !path.isAbsolute(dir)) return null
  try {
    return realpathSync.native(dir)
  } catch {
    const parent = path.dirname(dir)
    if (parent === dir) return dir
    return path.join(canonical(parent), path.basename(dir))
  }
}

export function contains(root, dir) {
  if (!root) return true
  const cwd = canonical(dir)
  if (!cwd) return false
  const base = path.isAbsolute(root) ? canonical(root) ?? root : root
  const rel = path.relative(base, cwd)
  return rel !== '..' && !rel.startsWith('..' + path.sep) && !path.isAbsolute(rel)
}

export function agentInfo(thread, delegated) {
  let s = thread.source
  if (typeof s === 'string') {
    try {
      s = JSON.parse(s)
    } catch {
      s = null
    }
  }
  const agent = s?.subagent ?? s?.subAgent
  const parentId =
    thread.parentThreadId ??
    agent?.thread_spawn?.parent_thread_id ??
    agent?.threadSpawn?.parentThreadId ??
    s?.subAgentThreadSpawn?.parentThreadId ??
    null
  return { delegated: Boolean(delegated || parentId), parentId }
}

export function normalizeMessages(events) {
  const ids = new Set()
  let last
  const result = []
  for (const event of events) {
    if (!event || typeof event.type !== 'string') continue
    const p = event.payload
    const modern = p?.type === 'item_completed' && p.item?.type === 'UserMessage'
    if (event.type !== 'event_msg' || (!modern && p?.type !== 'user_message')) {
      result.push(event)
      if (event.type === 'turn_context' || (event.type === 'response_item' && p?.role === 'assistant'))
        last = null
      continue
    }
    const item = modern ? p.item : p
    const text =
      modern && Array.isArray(item.content)
        ? item.content
            .map((c) => (typeof c?.text === 'string' ? c.text : ''))
            .filter(Boolean)
            .join('\n')
        : (item.message ?? item.text)
    if (typeof text !== 'string' || !text.trim()) {
      result.push({ type: 'unsupported_message' })
      continue
    }
    const id = item.id || p.item_id || p.message_id
    if (id && ids.has(id)) continue
    if (id) ids.add(id)
    const turn = p.turn_id ?? event.turn_id
    const time = Date.parse(event.timestamp)
    if (
      last &&
      last.modern !== modern &&
      last.text === text &&
      !(turn && last.turn && turn !== last.turn) &&
      !(id && last.id && id !== last.id) &&
      ((turn && turn === last.turn) || Math.abs(time - last.time) <= 1000 || !Number.isFinite(time))
    ) {
      last = null
      continue
    }
    last = { modern, text, turn, time, id }
    result.push({ ...event, payload: { type: 'user_message', message: text } })
  }
  return result
}

function measure(raw) {
  const counts = extractTokenSnapshot({ info: { total_token_usage: raw } })
  if (counts && raw.total_tokens == null) counts.totalTokens = counts.inputTokens + counts.outputTokens
  return counts
}

function direction(text) {
  if (/\b(test|verify|validate|check|tests)\b/i.test(text)) return 'validation'
  if (/\b(fix|build|implement|edit)\b/i.test(text)) return 'implementation'
  if (/\b(research|investigate|explore|prove)\b/i.test(text)) return 'research'
  return 'unattributed'
}

// Response deltas and cumulative snapshots observe overlapping activity.
export function reconcile(events, thread, root = null) {
  const diagnostics = new Set()
  const ids = new Map()
  const responses = emptyTokenUsage()
  const ledger = []
  const projects = new Set()
  const contexts = new Map()
  // Responses may arrive after another turn has already changed the working directory.
  for (const e of events) {
    if (e.type === 'turn_context' && e.payload?.turn_id)
      contexts.set(e.payload.turn_id, e.payload.cwd ?? thread.cwd)
  }
  const buckets = new Map()
  let cwd = thread.cwd
  let label = 'unattributed'
  let peak = null
  let last = 0
  const scopeCache = new Map()
  let missing = 0
  let outside = false
  const scoped = []
  for (const e of events) {
    const p = e.payload ?? e
    if (e.type === 'turn_context') {
      cwd = p.cwd ?? thread.cwd
      label = 'unattributed'
    }
    const record =
      e.type === 'token_usage_record' || (e.type === 'event_msg' && p.type === 'token_usage_record')
    if (e.type === 'unreadable') diagnostics.add('unreadable rollout')
    if (
      (record || p.type === 'token_count') &&
      (p.thread_id ?? e.thread_id) &&
      (p.thread_id ?? e.thread_id) !== thread.id
    )
      continue
    if (e.type === 'malformed' || e.type === 'unsupported_message')
      diagnostics.add('unsupported or malformed events')
    const turn = p.turn_id ?? e.turn_id
    if (e.type === 'event_msg' && p.type === 'task_started') label = 'unattributed'
    if (p.type === 'user_message') {
      label = direction(p.message)
      if (turn) buckets.set(turn, label)
    }
    const active = p.cwd ?? contexts.get(turn) ?? cwd
    if (record || p.type === 'user_message' || e.type === 'turn_context')
      projects.add(active || 'unattributed')
    if (!scopeCache.has(active)) scopeCache.set(active, contains(root, active))
    if (!scopeCache.get(active)) {
      outside = true
      continue
    }
    scoped.push(e)
    const raw = record
      ? p.thread_token_usage
      : e.type === 'event_msg' && p.type === 'token_count'
        ? p.info?.total_token_usage
        : null
    const snapshot = measure(raw)
    if (p.type === 'token_count' && !snapshot && p.info?.last_token_usage)
      diagnostics.add('only a last-turn count available')
    if (record && !(p.thread_id ?? e.thread_id))
      diagnostics.add('missing owner ID, assumed current rollout')
    if (raw && !snapshot) diagnostics.add('invalid usage snapshot')
    if (snapshot) {
      if (snapshot.totalTokens < last) diagnostics.add('counter reset or out-of-order snapshot')
      last = snapshot.totalTokens
      if (!peak || last > peak.totalTokens) peak = snapshot
    }
    if (!record) continue
    const delta = measure(p.usage)
    if (!delta) {
      diagnostics.add('missing response usage')
      continue
    }
    const id = p.response_id ?? e.response_id
    if (!id) diagnostics.add('missing response ID')
    const key = id || JSON.stringify([e.timestamp, p.turn_id, p.usage, raw])
    if (ids.has(key)) {
      if (ids.get(key) !== JSON.stringify(delta)) diagnostics.add('conflicting response ID')
      continue
    }
    ids.set(key, JSON.stringify(delta))
    if (!id) missing++
    for (const k of Object.keys(delta)) responses[k] += delta[k]
    ledger.push({
      project: active || 'unattributed',
      direction: buckets.get(turn) ?? label,
      tokens: delta.totalTokens,
    })
  }
  if (outside) {
    peak = null
    diagnostics.add('mixed scope, excluded cumulative totals')
  }
  const db =
    !outside && Number.isSafeInteger(thread.tokensUsed) && thread.tokensUsed > 0 ? thread.tokensUsed : 0
  if (peak && ids.size && peak.totalTokens !== responses.totalTokens)
    diagnostics.add('response and cumulative totals differ')
  const preferResponses = ids.size && (!peak || (responses.totalTokens > peak.totalTokens && !missing))
  const source = preferResponses ? 'responses' : peak ? 'snapshot' : db > 0 ? 'database' : 'unknown'
  const tokenUsage = preferResponses ? responses : (peak ?? { ...emptyTokenUsage(), totalTokens: db })
  if (peak && responses.totalTokens && peak.totalTokens === responses.totalTokens) {
    for (const k of Object.keys(responses)) {
      if (!peak[k]) peak[k] = responses[k]
      else if (responses[k] && peak[k] !== responses[k]) diagnostics.add('conflicting component counts')
    }
  }
  if (db && db !== tokenUsage.totalTokens) diagnostics.add('database and rollout totals differ')
  if (source === 'unknown') diagnostics.add('missing usage')
  if (
    tokenUsage.cachedInputTokens > tokenUsage.inputTokens ||
    tokenUsage.reasoningOutputTokens > tokenUsage.outputTokens ||
    (source !== 'database' && tokenUsage.inputTokens + tokenUsage.outputTokens !== tokenUsage.totalTokens)
  )
    diagnostics.add('token components do not reconcile')
  if (source === 'database') diagnostics.add('component counts unavailable')
  if (tokenUsage.totalTokens < responses.totalTokens) ledger.length = 0
  const remainder = tokenUsage.totalTokens - (ledger.length ? responses.totalTokens : 0)
  if (remainder)
    ledger.push({
      project: projects.size > 1 ? 'ambiguous' : [...projects][0] || thread.cwd || 'unattributed',
      direction: 'unattributed',
      tokens: remainder,
    })
  const grouped = new Map()
  for (const row of ledger) {
    const key = JSON.stringify([row.project, row.direction])
    if (!grouped.has(key)) grouped.set(key, { ...row, tokens: 0 })
    grouped.get(key).tokens += row.tokens
  }
  return {
    scoped,
    tokenUsage,
    accounting: {
      source,
      ledger: [...grouped.values()],
      mixed: projects.size > 1,
      diagnostics: [...diagnostics],
    },
  }
}

export function usageReport(threads, breakdown = false) {
  const projects = new Map()
  const directions = new Map()
  const failures = new Map()
  const population = new Set(threads.map((t) => t.id))
  const add = (group, key, n) => group.set(key, (group.get(key) || 0) + n)
  let primary = 0
  let delegated = 0
  let mixed = 0
  const agents = threads.map((t) => {
    const tokens = t.tokenUsage?.totalTokens || 0
    if (t.delegated) delegated += tokens
    else primary += tokens
    if (t.accounting?.mixed) mixed += tokens
    for (const row of t.accounting?.ledger ?? [{ project: t.cwd, tokens, direction: 'unattributed' }]) {
      add(projects, row.project || 'unattributed', row.tokens)
      if (breakdown) add(directions, row.direction, row.tokens)
    }
    for (const fail of t.commandFailures ?? []) {
      // No command arguments or output in the grouping key.
      const name = String(fail.command || '')
        .trim()
        .split(/\s+/)[0]
      const key = /^[a-z][a-z0-9_.-]{0,30}$/i.test(name) ? name : 'command'
      add(failures, key + ' exit ' + fail.exitCode, 1)
    }
    return {
      id: t.id,
      parentId: t.parentId ?? null,
      delegated: Boolean(t.delegated),
      orphan: !!t.delegated && !population.has(t.parentId),
      tokens,
      reason: t.conversationEligible ? 'conversation' : 'usage only',
      source: t.accounting?.source ?? 'unknown',
      outcome: 'unverified',
    }
  })
  const children = new Map()
  for (const agent of agents) {
    if (!children.has(agent.parentId)) children.set(agent.parentId, [])
    children.get(agent.parentId).push(agent.id)
  }
  for (const agent of agents) Object.assign(agent, { childIds: children.get(agent.id) ?? [] })
  const ranked = (map) =>
    [...map].map(([label, tokens]) => ({ label, tokens })).sort((a, b) => b.tokens - a.tokens)
  const repeated = [...failures].filter(([, n]) => n >= 2).map(([signal, count]) => ({ signal, count }))
  const highUsage = agents.filter((a) => a.tokens && a.tokens >= (primary + delegated) / 4).map((a) => a.id)
  return {
    primary,
    delegated,
    mixed,
    conversationIds: agents.filter((a) => a.reason === 'conversation').map((a) => a.id),
    projects: ranked(projects),
    directions: ranked(directions),
    agents,
    highUsage,
    repeated,
    orphans: agents.filter((a) => a.orphan).length,
    prompt: repeated.length
      ? 'Compare the repeated failure logs. Identify the first differing input before retrying.'
      : 'Check the largest sessions for a saved artifact and independent verification. List missing evidence.',
    guidance:
      'AGENTS.md suggestion — Record a reproducible check, result and remaining blocker before handing off expensive work.',
  }
}

export function usageLines(report) {
  const u = report.usageBreakdown
  if (!u) return []
  const c = report.metadata.coverage
  const comparison = report.comparison
  return [
    'Total tokens ' +
      (u.primary + u.delegated) +
      ' · Cached input ' +
      report.summary.totalCachedInputTokens +
      ' · Uncached input ' +
      report.summary.totalUncachedInputTokens +
      ' · Output ' +
      report.summary.totalOutputTokens +
      ' (including ' +
      report.summary.totalReasoningOutputTokens +
      ' reasoning)',
    'Conversation sample ' +
      (c?.conversations ?? 0) +
      ' · Primary tokens ' +
      u.primary +
      ' · Delegated tokens ' +
      u.delegated +
      ' · Orphaned workers ' +
      u.orphans +
      ' · Mixed-session tokens ' +
      u.mixed,
    ...Object.entries(c?.diagnostics ?? {}).map(([k, v]) => k + ' · ' + v),
    ...u.projects.map((r) => 'Project · ' + r.label + ' · ' + r.tokens + ' tokens'),
    ...u.directions.map((r) => 'Direction · ' + r.label + ' · ' + r.tokens + ' tokens'),
    ...u.agents.map(
      (a) =>
        (a.parentId ? a.parentId + ' → ' : '') +
        a.id +
        ' · ' +
        a.tokens +
        ' tokens · ' +
        a.reason +
        ' · ' +
        a.source,
    ),
    ...u.repeated.map((r) => 'Possible retries · ' + r.signal + ' × ' + r.count),
    ...(comparison
      ? [
          'Sessions by last update · ' +
            comparison.days +
            ' days each · Current ' +
            comparison.current +
            ' tokens · Prior ' +
            comparison.previous +
            ' tokens' +
            (comparison.unassigned ? ' · Outside windows or undated: ' + comparison.unassigned + ' tokens' : ''),
        ]
      : []),
    'Delivery unverified. Sessions using at least 25% of usage: ' + (u.highUsage.join(', ') || 'none'),
    u.prompt,
    u.guidance,
  ]
}
