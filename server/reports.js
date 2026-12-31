import { reportRanges } from './dates.js'

function average(readings) {
  if (!readings.length) return null
  const total = readings.reduce((sum, reading) => sum + reading.value, 0)
  return Math.round(total * 10 / readings.length) / 10
}

export async function getReports(pool, viewerId, patientId, date) {
  const ranges = reportRanges(date)
  const previousMonthStart = ranges[2][1]
  // One snapshot covers all three reports, at most 62 days × 4 slots.
  // Check access in the same query as the readings. A left join distinguishes
  // an authorized empty report from an unknown or unassigned patient.
  const { rows } = await pool.query(
    `SELECT r.id, r.date::text AS date, r.slot, r.value
     FROM users p
     JOIN users viewer ON viewer.id = $1
     LEFT JOIN readings r ON r.user_id = p.id AND r.date BETWEEN $3 AND $4
     WHERE p.id = $2 AND p.role = 'patient'
       AND (p.id = viewer.id OR (viewer.role = 'doctor' AND EXISTS (
         SELECT 1 FROM doctor_patients WHERE doctor_id = viewer.id AND patient_id = p.id
       )))
     ORDER BY r.date, r.slot`,
    [viewerId, patientId, previousMonthStart, date],
  )
  if (!rows.length) return null
  const entries = rows.filter((row) => row.id !== null)
  const reports = {}
  for (const [key, startDate, endDate] of ranges) {
    const readings = entries.filter(({ date }) => date >= startDate && date <= endDate)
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
