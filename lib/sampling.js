import { toEpochMs } from './time.js'

export function selectRepresentativeThreads(threads, limit) {
  const max = Math.max(0, Math.floor(Number(limit) || 0))
  if (!max) return []

  const strataByProject = new Map()
  for (const thread of threads) {
    const project = normalizeProject(thread.cwd)
    const week = calendarWeek(thread.updatedAt)
    if (!strataByProject.has(project)) strataByProject.set(project, new Map())
    const weeks = strataByProject.get(project)
    if (!weeks.has(week)) weeks.set(week, [])
    weeks.get(week).push(thread)
  }

  const projects = [...strataByProject.entries()]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([, weeks]) => ({
      dated: [...weeks.entries()]
        .filter(([week]) => week !== null)
        .sort(([left], [right]) => right.localeCompare(left))
        .map(([, strata]) => sortThreads(strata)),
      undated: sortThreads(weeks.get(null) ?? []),
    }))
  const orderedStrata = []
  for (let layer = 0; ; layer += 1) {
    let added = false
    for (let projectIndex = 0; projectIndex < projects.length; projectIndex += 1) {
      const { dated, undated } = projects[projectIndex]
      if (layer < dated.length) {
        orderedStrata.push(dated[(layer + projectIndex) % dated.length])
      } else if (layer === dated.length && undated.length) {
        // Expand to undated sessions only once this project's known weeks are represented.
        orderedStrata.push(undated)
      } else continue
      added = true
    }
    if (!added) break
  }
  const selected = []
  for (let itemIndex = 0; selected.length < max; itemIndex += 1) {
    let added = false
    for (const stratum of orderedStrata) {
      if (selected.length >= max) break
      if (!stratum[itemIndex]) continue
      selected.push(stratum[itemIndex])
      added = true
    }
    if (!added) break
  }

  return selected
}

function normalizeProject(value) {
  const path = String(value ?? '')
    .trim()
    .replace(/\\/g, '/')
    .replace(/\/+$/, '')
    .toLowerCase()
  return path || '(unknown project)'
}

function calendarWeek(value) {
  const ms = toEpochMs(value)
  if (ms == null) return null
  const date = new Date(ms)

  const utcDate = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
  const day = utcDate.getUTCDay() || 7
  utcDate.setUTCDate(utcDate.getUTCDate() + 4 - day)
  const yearStart = new Date(Date.UTC(utcDate.getUTCFullYear(), 0, 1))
  const week = Math.ceil(((utcDate.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7)
  return `${utcDate.getUTCFullYear()}-W${String(week).padStart(2, '0')}`
}

function sortThreads(threads) {
  return [...threads].sort((left, right) => {
    const rightMs = toEpochMs(right.updatedAt)
    const leftMs = toEpochMs(left.updatedAt)
    if (rightMs != null && leftMs != null && rightMs !== leftMs) return rightMs - leftMs
    if ((rightMs != null) !== (leftMs != null)) return rightMs != null ? 1 : -1
    return String(left.id ?? '').localeCompare(String(right.id ?? ''))
  })
}
