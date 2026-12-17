import { emptyTokenUsage } from './token-counts.js'
import { normalizeMessages, reconcile } from './usage.js'
export { emptyTokenUsage, extractTokenSnapshot } from './token-counts.js'
import { createReadStream } from 'node:fs'
import readline from 'node:readline'

export async function loadRolloutEvents(rolloutPath, usageOnly = false) {
  const stream = createReadStream(rolloutPath, { encoding: 'utf8' })
  const lines = readline.createInterface({ input: stream, crlfDelay: Infinity })
  const events = []
  try {
    for await (const line of lines) {
      if (!line.trim()) continue
      try {
        const event = JSON.parse(line)
        if (usageOnly && !['turn_context', 'token_usage_record', 'event_msg'].includes(event?.type))
          continue
        if (
          usageOnly &&
          event?.type === 'event_msg' &&
          !['user_message', 'item_completed', 'token_count', 'token_usage_record'].includes(
            event.payload?.type,
          )
        )
          continue
        events.push(event?.type ? event : { type: 'malformed' })
      } catch {
        events.push({ type: 'malformed' })
      }
    }
  } catch (error) {
    stream.destroy()
    throw error
  }
  return events
}

export async function readRolloutTokenUsage(rolloutPath, threadId = null) {
  if (!rolloutPath) return emptyTokenUsage()
  try {
    const events = await loadRolloutEvents(rolloutPath, true)
    const owner = threadId ?? events.find((e) => e.type === 'token_usage_record')?.payload?.thread_id
    return reconcile(normalizeMessages(events), { id: owner }).tokenUsage
  } catch {
    return emptyTokenUsage()
  }
}
