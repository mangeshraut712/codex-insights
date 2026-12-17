import { AppServerProtocolError, createAppServerClient, isAppServerProtocolError } from './app-server-client.js'
import { redactSessionSummary, redactSensitiveValue } from './redaction.js'
import { emptyTokenUsage, loadRolloutEvents } from './rollout-tokens.js'
import { agentInfo, reconcile, normalizeMessages, contains } from './usage.js'
import { createCoverage, loadUnseenAwarePopulation } from './seen-sessions.js'
import { toEpochMs } from './time.js'

const INTERACTIVE_SOURCE_KINDS = ['cli', 'vscode', 'exec', 'appServer']
const SUBAGENT_SOURCE_KINDS = new Set([
  'subAgent',
  'subAgentReview',
  'subAgentCompact',
  'subAgentThreadSpawn',
  'subAgentOther',
])
const ALL_SOURCE_KINDS = [...INTERACTIVE_SOURCE_KINDS, ...SUBAGENT_SOURCE_KINDS, 'unknown']
const DEFAULT_PAGE_SIZE = 100

export async function collectAppServerThreadSummaries(options = {}) {
  const createClient = options.createClient ?? createAppServerClient
  const client = await createClient({
    codexBin: options.codexBin,
    timeoutMs: options.appServerTimeoutMs ?? options.timeoutMs,
    spawnImpl: options.spawnImpl,
  })
  const coverage = createCoverage('app-server')

  try {
    const threads = await listThreads(client, options)
    const scopedThreads = threads.filter(thread => {
      if (options.sinceEpochSeconds) {
        const sinceMs = toEpochMs(Number(options.sinceEpochSeconds))
        const updatedMs = toEpochMs(thread.updatedAt)
        if (sinceMs != null && updatedMs != null && updatedMs < sinceMs) return false
      }
      return true
    })
    coverage.discovered = scopedThreads.length
    const eligibleThreads = scopedThreads.filter(thread => {
      if (shouldExcludeSource(thread, options.includeSubagents)) {
        coverage.excludedSource += 1
        return false
      }
      return true
    })
    coverage.eligible = eligibleThreads.length

    return await loadUnseenAwarePopulation({
      eligibleThreads,
      usageMode: options.localOnly,
      projectRoot: options.projectRoot,
      verifyIdentity: true,
      coverage,
      unseenLimit: toLimit(options.limit),
      reanalyze: options.reanalyze,
      usageDataDir: options.usageDataDir,
      homeDir: options.homeDir,
      isFatalReadError: isAppServerProtocolError,
      readSummary: async thread => {
        const response = await client.request('thread/read', {
          threadId: thread.id,
          includeTurns: thread.historyMode !== 'paginated',
        })
        const fullThread = { ...thread, ...response.thread }
        if (fullThread.historyMode === 'paginated') {
          fullThread.turns = await readPaginatedHistory(client, fullThread.id)
        }
        const file = fullThread.path ?? thread.path
        let events = []
        if (file) {
          try { events = await loadRolloutEvents(file, true) }
          catch { events = [{ type: 'unreadable' }] }
        }
        const { tokenUsage, accounting } = reconcile(normalizeMessages(events), fullThread, options.projectRoot)
        if (options.projectRoot) {
          const excluded = new Set(events.filter(e => e.type === 'turn_context' && !contains(options.projectRoot, e.payload?.cwd ?? fullThread.cwd)).map(e => e.payload?.turn_id))
          fullThread.turns = (fullThread.turns ?? []).filter(turn =>
            !excluded.has(turn.id) && contains(options.projectRoot, turn.cwd ?? fullThread.cwd))
          fullThread.name = 'Scoped session'
          fullThread.preview = ''
        }
        const info = agentInfo({ ...thread, ...fullThread }, shouldExcludeSource(thread, false))
        return { ...summarizeAppServerThread(fullThread, options, tokenUsage),
          ...redactSensitiveValue({ accounting, ...info }, options).value }
      },
    })
  } finally {
    client.close()
  }
}

async function readPaginatedHistory(client, threadId) {
  const turns = []
  for await (const page of historyPages(client, 'thread/turns/list', {
    threadId, limit: 100, sortDirection: 'asc', itemsView: 'notLoaded',
  })) {
    turns.push(...page.map(turn => ({ ...turn, items: [] })))
  }
  for (const turn of turns) {
    for await (const page of historyPages(client, 'thread/items/list', {
      threadId, turnId: turn.id, limit: 50, sortDirection: 'asc',
    })) {
      for (const entry of page) {
        if (!entry || typeof entry !== 'object' || !entry.item ||
            typeof entry.item !== 'object' || typeof entry.item.type !== 'string' || !entry.item.type) {
          throw new AppServerProtocolError('Codex app-server returned an invalid history item')
        }
        if (entry.turnId !== turn.id) {
          throw new AppServerProtocolError('Codex app-server returned an item for an unexpected turn')
        }
        turn.items.push(entry.item)
      }
    }
  }
  return turns
}

async function* historyPages(client, method, params) {
  let cursor = null
  const seen = new Set()
  do {
    const response = await client.request(method, { ...params, cursor })
    if (!Array.isArray(response.data)) {
      throw new AppServerProtocolError('Codex app-server returned an invalid history page')
    }
    yield response.data
    cursor = response.nextCursor ?? null
    if (cursor) {
      if (seen.has(cursor)) throw new AppServerProtocolError('Codex app-server repeated a history cursor')
      seen.add(cursor)
    }
  } while (cursor)
}

async function listThreads(client, options) {
  const pageSize = Math.min(toLimit(options.limit) || DEFAULT_PAGE_SIZE, DEFAULT_PAGE_SIZE)
  const sourceKinds = ALL_SOURCE_KINDS
  const threads = []
  const archivedValues = options.includeArchived ? [false, true] : [false]

  const seenCursors = new Set()

  for (const archived of archivedValues) {
    let cursor = null
    do {
      if (cursor) {
        const key = `${archived}:${String(cursor)}`
        if (seenCursors.has(key)) break
        seenCursors.add(key)
      }
      const params = {
        archived,
        limit: pageSize,
        sortKey: 'updated_at',
        sortDirection: 'desc',
        ...(cursor ? { cursor } : {}),
        sourceKinds,
      }
      const response = await client.request('thread/list', params)
      threads.push(...(response.data ?? []))
      cursor = response.nextCursor ?? null
    } while (cursor)
  }
  if (options.includeArchived) {
    // A thread can move between lists during collection. Keep its newest entry before applying the cap.
    threads.sort((a, b) => (toEpochMs(b?.updatedAt) ?? 0) - (toEpochMs(a?.updatedAt) ?? 0))
  }
  return dedupeThreads(threads)
}

function dedupeThreads(threads) {
  const seen = new Set()
  const unique = []
  for (const thread of threads) {
    const id = thread?.id == null ? '' : String(thread.id)
    if (!id || seen.has(id)) continue
    seen.add(id)
    unique.push(thread)
  }
  return unique
}

export function summarizeAppServerThread(thread, options = {}, tokenUsage = emptyTokenUsage()) {
  const toolCounts = {}
  const commandKindCounts = {}
  const toolFailures = {}
  const toolErrorCategories = {}
  const commandFailures = []
  const commandSamples = []
  const commandDurationsMs = []
  const transcriptLines = []
  const filesModified = new Set()
  const userMessageTimestamps = []
  let firstUserMessage = ''
  let userMessages = 0
  let assistantMessages = 0
  let commentaryMessages = 0
  let finalMessages = 0
  let reasoningItems = 0
  let gitCommits = 0
  let gitPushes = 0
  let toolErrors = 0
  let usesTaskAgent = false
  let usesMcp = false
  let usesWebSearch = false
  let usesWebFetch = false
  let linesAdded = 0
  let linesRemoved = 0

  const turns = Array.isArray(thread.turns) ? thread.turns : []
  for (const turn of turns) {
    const timestamp = toIso(turn.startedAt ?? turn.completedAt ?? thread.createdAt)
    for (const item of turn.items ?? []) {
      if (item.type === 'userMessage' || item.type === 'UserMessage') {
        const text = extractUserText(item.content)
        userMessages += 1
        if (!firstUserMessage) firstUserMessage = text
        if (text) transcriptLines.push(`[User] ${text}`)
        if (timestamp) userMessageTimestamps.push(timestamp)
        continue
      }

      if (item.type === 'agentMessage') {
        assistantMessages += 1
        if (item.phase === 'commentary') commentaryMessages += 1
        if (item.phase === 'final' || item.phase === 'final_answer') finalMessages += 1
        if (item.text) transcriptLines.push(`[Assistant] ${String(item.text).trim()}`)
        continue
      }

      if (item.type === 'reasoning') {
        reasoningItems += 1
        continue
      }

      if (item.type === 'commandExecution') {
        const key = String(item.commandActions?.[0]?.type ?? 'commandExecution')
        commandKindCounts[key] = (commandKindCounts[key] || 0) + 1
        if (/\bgit\s+commit\b/.test(item.command ?? '')) gitCommits += 1
        if (/\bgit\s+push\b/.test(item.command ?? '')) gitPushes += 1
        if (Number.isFinite(item.durationMs) && item.durationMs > 0) commandDurationsMs.push(item.durationMs)
        if (commandSamples.length < 8) {
          commandSamples.push({
            command: String(item.command ?? ''),
            status: String(item.status ?? ''),
            exitCode: Number(item.exitCode ?? 0),
          })
        }
        const exitCode = Number(item.exitCode)
        if (item.status === 'failed' || (Number.isFinite(exitCode) && exitCode !== 0)) {
          toolFailures[key] = (toolFailures[key] || 0) + 1
          toolErrorCategories[key] = (toolErrorCategories[key] || 0) + 1
          toolErrors += 1
          commandFailures.push({
            command: String(item.command ?? ''),
            exitCode: Number(item.exitCode ?? 1),
            output: String(item.aggregatedOutput ?? '').slice(0, 120),
          })
        }
        continue
      }

      if (item.type === 'fileChange') {
        for (const change of item.changes ?? []) {
          if (change.path) filesModified.add(change.path)
          const patch = String(change.diff ?? '')
          for (const line of patch.split('\n')) {
            if (line.startsWith('+') && !line.startsWith('+++')) linesAdded += 1
            if (line.startsWith('-') && !line.startsWith('---')) linesRemoved += 1
          }
        }
        continue
      }

      const tool = toolName(item)
      if (!tool) continue
      toolCounts[tool] = (toolCounts[tool] || 0) + 1
      transcriptLines.push(`[Tool: ${tool}]`)
      if (item.type === 'mcpToolCall') usesMcp = true
      if (item.type === 'collabAgentToolCall') usesTaskAgent = true
      if (item.type === 'webSearch') {
        if (item.action?.type === 'search' || !item.action) usesWebSearch = true
        else usesWebFetch = true
      }
      if (isFailedTool(item)) {
        toolFailures[tool] = (toolFailures[tool] || 0) + 1
        toolErrorCategories[tool] = (toolErrorCategories[tool] || 0) + 1
        toolErrors += 1
      }
    }
  }

  const startedAt = turns[0]?.startedAt ?? thread.createdAt
  const endedAt = turns.at(-1)?.completedAt ?? thread.updatedAt
  const startMs = toEpochMs(startedAt)
  const endMs = toEpochMs(endedAt)
  const sortedUserTimestamps = userMessageTimestamps.sort()
  const title = String(thread.name ?? thread.preview ?? '')
  const durationMinutes = startMs == null || endMs == null
    ? 0
    : Math.max(0, Math.round(((endMs - startMs) / 60_000) * 10) / 10)

  return redactSessionSummary({
    id: String(thread.id),
    title,
    firstUserMessage: firstUserMessage || String(thread.preview ?? ''),
    cwd: String(thread.cwd ?? ''),
    model: String(thread.model ?? ''),
    modelProvider: String(thread.modelProvider ?? ''),
    createdAt: toIso(thread.createdAt),
    updatedAt: toIso(thread.updatedAt),
    durationMinutes,
    userMessages,
    assistantMessages,
    commentaryMessages,
    finalMessages,
    reasoningItems,
    toolCounts,
    commandKindCounts,
    toolFailures,
    totalToolCalls: Object.values(toolCounts).reduce((sum, count) => sum + count, 0),
    totalCommandFailures: commandFailures.length,
    commandFailures: commandFailures.slice(0, 8),
    commandSamples,
    averageCommandDurationMs: average(commandDurationsMs),
    medianResponseTimeSeconds: 0,
    averageResponseTimeSeconds: 0,
    activeHours: sortedUserTimestamps.map(timestamp => new Date(timestamp).getHours()),
    userMessageTimestamps: sortedUserTimestamps,
    transcriptForAnalysis: transcriptLines.join('\n').slice(0, 30_000),
    gitCommits,
    gitPushes,
    userInterruptions: 0,
    toolErrors,
    toolErrorCategories,
    usesTaskAgent,
    usesMcp,
    usesWebSearch,
    usesWebFetch,
    linesAdded,
    linesRemoved,
    filesModified: filesModified.size,
    tokenUsage,
  }, options)
}

function shouldExcludeSource(thread, includeSubagents) {
  if (includeSubagents) return false
  const source = sourceKind(thread.source)
  return Boolean(thread.parentThreadId || thread.agentRole || thread.agentPath) || SUBAGENT_SOURCE_KINDS.has(source) || /^sub[_-]?agent/i.test(source)
}

function sourceKind(source) {
  if (typeof source === 'string') return source
  if (source && typeof source === 'object') return Object.keys(source)[0] ?? 'unknown'
  return 'unknown'
}

function extractUserText(content) {
  return (content ?? [])
    .filter(part => part?.type === 'text' && typeof part.text === 'string')
    .map(part => part.text.trim())
    .filter(Boolean)
    .join('\n')
}

function toolName(item) {
  if (item.type === 'mcpToolCall') return `mcp__${item.server}__${item.tool}`
  if (item.type === 'dynamicToolCall') return `${item.namespace ?? 'dynamic'}__${item.tool}`
  if (item.type === 'collabAgentToolCall') return String(item.tool)
  if (item.type === 'webSearch') return 'web.search_query'
  return ''
}

function isFailedTool(item) {
  return item.status === 'failed' || item.success === false
}

function toLimit(value) {
  const limit = Number(value ?? 0)
  return Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : 0
}

function toIso(value) {
  const ms = toEpochMs(value)
  return ms == null ? new Date(0).toISOString() : new Date(ms).toISOString()
}

function average(values) {
  if (!values.length) return 0
  return values.reduce((sum, value) => sum + value, 0) / values.length
}
