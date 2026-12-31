import { reportRanges } from './dates.js'

function average(readings) {
  if (!readings.length) return null
  const total = readings.reduce((sum, reading) => sum + reading.value, 0)
  return Math.round(total * 10 / readings.length) / 10
}

export async function getReports(pool, userId, date) {
  const ranges = reportRanges(date)
  const previousMonthStart = ranges[2][1]
  // One snapshot covers all three reports, at most 62 days × 4 slots.
  const { rows } = await pool.query(
    `SELECT id, date::text AS date, slot, value FROM readings
     WHERE user_id = $1 AND date BETWEEN $2 AND $3 ORDER BY date, slot`,
    [userId, previousMonthStart, date],
  )
  const reports = {}
  for (const [key, startDate, endDate] of ranges) {
    const readings = rows.filter(({ date }) => date >= startDate && date <= endDate)
    const values = readings.map(({ value }) => value)
    const summary = {
      startDate, endDate, count: readings.length,
      highest: readings.length ? Math.max(...values) : null,
      lowest: readings.length ? Math.min(...values) : null,
      average: average(readings),
    }
    if (key === 'daily') {
      summary.readings = readings
    } else {
      const byDay = Object.groupBy(readings, (reading) => reading.date)
      summary.trend = Object.entries(byDay).map(([date, entries]) => ({
        date, average: average(entries), count: entries.length,
      }))
    }
    reports[key] = summary
  }
  return reports
}
