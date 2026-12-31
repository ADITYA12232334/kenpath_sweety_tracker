import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'

function TrendTooltip({ active, payload }) {
  const entry = payload?.[0]?.payload
  if (!active || !entry) return null
  return <div className="trend-tooltip" role="status">
    <strong>{entry.label} · {entry.average.toFixed(1)} mg/dL</strong>
    <p>{entry.count} {entry.count === 1 ? 'reading' : 'readings'}</p>
  </div>
}

export default function TrendChart({ report }) {
  const { trend, startDate, endDate } = report
  const month = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' }).format(new Date(startDate))
  const days = Number(endDate.slice(-2))
  const entries = new Map(trend.map((entry) => [Number(entry.date.slice(-2)), entry]))
  // Keep every calendar day on the axis so unrecorded days break the line.
  const points = Array.from({ length: days }, (_, index) => {
    const day = index + 1
    return { label: day + ' ' + month, average: null, ...entries.get(day) }
  })

  return <section className="panel trend-panel" aria-labelledby="trend-heading">
    <div className="panel-heading">
      <div><h2 id="trend-heading">Daily glucose trend</h2><p>Average glucose in mg/dL</p></div>
      <span className="count-pill">{trend.length} of {days} days logged</span>
    </div>
    <div className="plot">
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 10, right: 25, bottom: 5, left: 0 }}>
          <CartesianGrid vertical={false} stroke="#e4ebe5" strokeDasharray="4 4" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tickMargin={9}
            tick={{ fill: '#5b6d63', fontSize: 11 }} minTickGap={26} interval="preserveStartEnd" />
          <YAxis width={44} tickLine={false} axisLine={false} tick={{ fill: '#5b6d63', fontSize: 11 }}
            domain={['dataMin - 5', 'dataMax + 5']} />
          <Tooltip content={<TrendTooltip />} cursor={{ stroke: '#93bba6' }} isAnimationActive={false} />
          <Line dataKey="average" stroke="#197552" strokeWidth={2.5} dot={{ r: 3, fill: '#fff', strokeWidth: 2 }}
            activeDot={{ r: 5 }} isAnimationActive={false} />
        </LineChart>
      </ResponsiveContainer>
    </div>
  </section>
}
