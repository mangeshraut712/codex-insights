import assert from 'node:assert/strict'
import test from 'node:test'
import { toEpochMs } from '../lib/time.js'
import { compareThreadsDesc, filterSubstantiveThreads, isSubstantiveThread } from '../lib/thread-filter.js'

test('toEpochMs treats small numbers as seconds and large numbers as milliseconds', () => {
  assert.equal(toEpochMs(1_700_000_000), 1_700_000_000_000)
  assert.equal(toEpochMs(1_700_000_000_123), 1_700_000_000_123)
  assert.equal(toEpochMs(' 1700000000.5 '), 1_700_000_000_500)
})

test('toEpochMs parses ISO strings and Date objects', () => {
  assert.equal(toEpochMs('2026-01-02T03:04:05.000Z'), Date.UTC(2026, 0, 2, 3, 4, 5))
  assert.equal(toEpochMs(new Date(Date.UTC(2025, 5, 1))), Date.UTC(2025, 5, 1))
})

test('toEpochMs returns null for unusable values', () => {
  for (const value of [undefined, null, '', '   ', 'not a date', 0, -5, Number.NaN, Infinity, new Date('bad'), {}, 9e15]) {
    assert.equal(toEpochMs(value), null, String(value))
  }
})

const base = { userMessages: 3, durationMinutes: 5, transcriptForAnalysis: 'user: hi' }

test('isSubstantiveThread needs two messages, one minute and a transcript', () => {
  assert.equal(isSubstantiveThread(base), true)
  assert.equal(isSubstantiveThread({ ...base, userMessages: '2', durationMinutes: '1' }), true)
  assert.equal(isSubstantiveThread({ ...base, userMessages: 1 }), false)
  assert.equal(isSubstantiveThread({ ...base, durationMinutes: 0.5 }), false)
  assert.equal(isSubstantiveThread({ ...base, durationMinutes: 'abc' }), false)
  assert.equal(isSubstantiveThread({ ...base, transcriptForAnalysis: '  \n ' }), false)
  assert.equal(isSubstantiveThread(null), false)
})

test('filterSubstantiveThreads drops thin threads and sorts newest first without mutating input', () => {
  const input = [
    { ...base, id: 'old', updatedAt: '2026-01-01T00:00:00Z' },
    { ...base, id: 'thin', userMessages: 1, updatedAt: '2026-03-01T00:00:00Z' },
    { ...base, id: 'new', updatedAt: 1_772_000_000 },
    { ...base, id: 'undated' }
  ]
  const before = input.map((t) => t.id)
  const result = filterSubstantiveThreads(input)
  assert.deepEqual(result.map((t) => t.id), ['new', 'old', 'undated'])
  assert.deepEqual(input.map((t) => t.id), before)
})

test('compareThreadsDesc puts dated threads first and breaks ties by id', () => {
  const sorted = [
    { id: 'b' },
    { id: 'z', updatedAt: '2026-02-01T00:00:00Z' },
    { id: 'a' },
    { id: 'y', updatedAt: '2026-02-01T00:00:00Z' }
  ].sort(compareThreadsDesc)
  assert.deepEqual(sorted.map((t) => t.id), ['y', 'z', 'a', 'b'])
})
