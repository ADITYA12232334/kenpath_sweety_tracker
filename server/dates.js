export function todayIn(timeZone) {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone, year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts()
  const { year, month, day } = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return [year, month, day].join('-')
}

export function isDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value < '0002-01-01') {
    return false
  }
  const date = new Date(value + 'T00:00:00Z')
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

export function shiftDate(value, days) {
  const date = new Date(value + 'T00:00:00Z')
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

export function reportRanges(date) {
  const monthStart = date.slice(0, 7) + '-01'
  const previousEnd = shiftDate(monthStart, -1)
  return [
    ['daily', date, date],
    ['monthToDate', monthStart, date],
    ['monthly', previousEnd.slice(0, 7) + '-01', previousEnd],
  ]
}
