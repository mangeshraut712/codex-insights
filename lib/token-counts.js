export function emptyTokenUsage() {
  return {
    inputTokens: 0,
    cachedInputTokens: 0,
    outputTokens: 0,
    reasoningOutputTokens: 0,
    totalTokens: 0,
  }
}

export function extractTokenSnapshot(payload) {
  const total = payload?.info?.total_token_usage
  if (!total || typeof total !== 'object' || Array.isArray(total)) return null
  // An explicit zero is a measurement. An empty or malformed record is not.
  const fields = [
    'input_tokens',
    'cached_input_tokens',
    'output_tokens',
    'reasoning_output_tokens',
    'total_tokens',
  ]
  if (!fields.some((field) => validCount(total[field]))) return null
  return {
    inputTokens: finiteCount(total.input_tokens),
    cachedInputTokens: finiteCount(total.cached_input_tokens),
    outputTokens: finiteCount(total.output_tokens),
    reasoningOutputTokens: finiteCount(total.reasoning_output_tokens),
    totalTokens: finiteCount(total.total_tokens),
  }
}

function validCount(value) {
  if (typeof value === 'string' && value.trim()) value = Number(value)
  return typeof value === 'number' && Number.isFinite(value) && value >= 0
}

function finiteCount(value) {
  return validCount(value) ? Number(value) : 0
}
