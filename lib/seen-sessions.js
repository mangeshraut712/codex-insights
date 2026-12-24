import path from 'node:path'
import { promises as fs } from 'node:fs'
import { contains, fingerprint } from './usage.js'
import { isSubstantiveThread, compareThreadsDesc } from './thread-filter.js'
import { redactSessionSummary } from './redaction.js'
import { writePrivateCacheJson } from './cache-path.js'
import { toEpochMs } from './time.js'

export const SEEN_SESSIONS_SCHEMA_VERSION = 2

export function createCoverage(dataSource) {
  return {
    dataSource,
    discovered: 0,
    eligible: 0,
    analyzed: 0,
    excludedShort: 0,
    excludedSource: 0,
    failedToRead: 0,
    sampled: 0,
    unseen: 0,
    unseenAnalyzed: 0,
    reused: 0,
    excludedUnseenOverCap: 0,
    warnings: [],
  }
}

export function fingerprintUpdatedAt(value) {
  if (value == null || value === '') return ''
  const ms = toEpochMs(value)
  return ms == null ? String(value) : String(Math.trunc(ms / 1000))
}

export function seenStorePath(usageDataDir) {
  return path.join(usageDataDir, 'seen-sessions.json')
}

export function archivedSummaryPath(usageDataDir, threadId) {
  return path.join(usageDataDir, 'session-summaries', `${encodeURIComponent(String(threadId))}.json`)
}

export async function loadSeenStore(usageDataDir) {
  if (!usageDataDir) return emptySeenStore()
  try {
    const payload = JSON.parse(await fs.readFile(seenStorePath(usageDataDir), 'utf8'))
    const sessions = payload?.sessions
    if (
      payload?.schemaVersion !== SEEN_SESSIONS_SCHEMA_VERSION ||
      !sessions ||
      typeof sessions !== 'object' ||
      Array.isArray(sessions)
    ) {
      return emptySeenStore()
    }
    return { schemaVersion: SEEN_SESSIONS_SCHEMA_VERSION, sessions: payload.sessions }
  } catch (error) {
    if (error?.code === 'ENOENT' || error instanceof SyntaxError) return emptySeenStore()
    throw error
  }
}

export function canReuseSeenSession(store, threadId, updatedAt) {
  const entry = store?.sessions?.[String(threadId)]
  if (!entry) return false
  return fingerprintUpdatedAt(entry.updatedAt) === fingerprintUpdatedAt(updatedAt)
}

export async function readArchivedSummary(usageDataDir, threadId, redactionOptions = {}) {
  if (!usageDataDir) return null
  const filePath = archivedSummaryPath(usageDataDir, threadId)
  try {
    const payload = JSON.parse(await fs.readFile(filePath, 'utf8'))
    if (!payload?.summary) return null
    const summary = redactSessionSummary(payload.summary, redactionOptions)
    try {
      await writePrivateCacheJson(filePath, { ...payload, summary })
    } catch (error) {
      // A read-only archive can be reused only when no new redactions are needed.
      if (error?.code !== 'EROFS' || JSON.stringify(summary) !== JSON.stringify(payload.summary)) {
        throw error
      }
      if (process.platform !== 'win32' && ((await fs.stat(filePath)).mode & 0o077) !== 0) throw error
    }
    return summary
  } catch (error) {
    if (error?.code === 'ENOENT' || error instanceof SyntaxError) return null
    throw error
  }
}

export async function persistAnalyzedSessions(usageDataDir, summaries, options = {}) {
  if (!usageDataDir) return emptySeenStore()
  const store = options.store ?? (await loadSeenStore(usageDataDir))
  const analyzedAt = options.analyzedAt ?? new Date().toISOString()
  await fs.mkdir(path.join(usageDataDir, 'session-summaries'), { recursive: true })
  const journaled = new Set()
  for (const summary of summaries ?? []) {
    const id = String(summary.id)
    const sanitizedSummary = redactSessionSummary(summary, options)
    journaled.add(id)
    store.sessions[id] = {
      updatedAt: fingerprintUpdatedAt(summary.updatedAt),
      analyzedAt,
    }
    await writePrivateCacheJson(
      archivedSummaryPath(usageDataDir, id),
      { summary: sanitizedSummary },
    )
  }
  for (const seen of options.alsoSeen ?? []) {
    const id = String(seen.id)
    if (journaled.has(id)) continue
    journaled.add(id)
    store.sessions[id] = {
      updatedAt: fingerprintUpdatedAt(seen.updatedAt),
      analyzedAt,
    }
  }
  await writePrivateCacheJson(seenStorePath(usageDataDir), store)
  return store
}

export async function loadUnseenAwarePopulation(options) {
  const coverage = options.coverage
  const unseenLimit = Number(options.unseenLimit || 0)
  const store = options.reanalyze ? emptySeenStore() : await loadSeenStore(options.usageDataDir)
  const reused = []
  const fresh = []
  const seenEntries = []
  let unseenEligible = 0
  let unseenAnalyzed = 0
  let excludedShort = 0
  let failedToRead = 0
  let sampled = 0
  let excludedUnseenOverCap = 0

  const visited = new Set()
  const diagnostics = {}
  const count = key => { diagnostics[key] = (diagnostics[key] || 0) + 1 }
  const include = summary => isSubstantiveThread(summary) || (options.usageMode &&
    (summary.tokenUsage?.totalTokens > 0 || summary.delegated && summary.totalToolCalls > 0))
  for (const thread of options.eligibleThreads) {
    if (visited.has(thread.id)) { count('duplicate session'); continue }
    visited.add(thread.id)
    if (!contains(options.projectRoot, thread.cwd)) {
      coverage.eligible -= 1
      count('outside project')
      continue
    }
    const journalMatch = !options.reanalyze && canReuseSeenSession(store, String(thread.id), thread.updatedAt)
    if (options.verifyIdentity && (journalMatch || !unseenLimit || unseenAnalyzed < unseenLimit))
      thread.identity = await fingerprint(thread, [coverage.dataSource, options.projectRoot])

    const threadId = String(thread.id)
    const updatedAt = thread.updatedAt
    const reusable = journalMatch
    if (reusable) {
      const cached = await readArchivedSummary(options.usageDataDir, threadId, {
        homeDir: options.homeDir,
      })
      if (cached && (!options.verifyIdentity || thread.identity && cached.identity === thread.identity) && include(cached)) {
        reused.push(cached)
        continue
      }
    }

    if (reusable) count('journal entry stale or unavailable')
    unseenEligible += 1
    if (unseenLimit > 0 && unseenAnalyzed >= unseenLimit) {
      excludedUnseenOverCap += 1
      continue
    }

    sampled += 1
    try {
      const summary = await options.readSummary(thread)
      if (options.verifyIdentity) summary.identity = thread.identity
      if (summary.cacheHit) { count('summary cache reused'); delete summary.cacheHit }
      if (include(summary)) {
        fresh.push(summary)
        unseenAnalyzed += 1
      } else {
        if (summary.userMessages < 2) count('insufficient messages')
        if (summary.durationMinutes < 1) count('short duration')
        for (const reason of summary.accounting?.diagnostics ?? []) count(reason)
        excludedShort += 1
        seenEntries.push({ id: threadId, updatedAt })
      }
    } catch (error) {
      if (options.isFatalReadError?.(error)) throw error
      failedToRead += 1
    }
  }

  const summaries = [...reused, ...fresh].sort(compareThreadsDesc)
  for (const summary of summaries) {
    summary.conversationEligible = isSubstantiveThread(summary)
    if (!summary.conversationEligible) {
      count('usage only')
      if (summary.userMessages < 2) count('insufficient messages')
      if (summary.durationMinutes < 1) count('short duration')
    }
    for (const reason of summary.accounting?.diagnostics ?? []) count(reason)
    if (summary.delegated) count('delegated work')
  }
  coverage.conversations = summaries.filter(isSubstantiveThread).length
  coverage.diagnostics = diagnostics
  if (!coverage.discovered && options.usageMode) coverage.warnings.push('No sessions discovered. Check data source, date range and archive settings.')
  if (summaries.length && !coverage.conversations) coverage.warnings.push('No conversation sample. Usage is reported separately.')
  if (!summaries.length && coverage.discovered) coverage.warnings.push('Zero coverage. Check scope, source, filters and rollout access with doctor.')
  if (failedToRead) coverage.warnings.push('Unreadable sessions: ' + failedToRead)
  if (excludedUnseenOverCap) coverage.warnings.push('Session cap reached. Increase --limit for more coverage.')
  for (const [key, value] of Object.entries(diagnostics)) {
    if (!['delegated work', 'outside project', 'summary cache reused', 'usage only', 'insufficient messages', 'short duration'].includes(key))
      coverage.warnings.push(key + ': ' + value)
  }
  coverage.analyzed = summaries.length
  coverage.reused = reused.length
  coverage.unseen = unseenEligible
  coverage.unseenAnalyzed = unseenAnalyzed
  coverage.excludedShort = excludedShort
  coverage.failedToRead = failedToRead
  coverage.sampled = sampled + reused.length
  coverage.excludedUnseenOverCap = excludedUnseenOverCap
  return { summaries, coverage, seenEntries }
}

function emptySeenStore() {
  return { schemaVersion: SEEN_SESSIONS_SCHEMA_VERSION, sessions: {} }
}
