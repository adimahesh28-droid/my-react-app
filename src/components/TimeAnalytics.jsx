import { useMemo, useState } from 'react'
import { formatDuration, useTaskTimers } from './TaskTimers'

const COLORS = ['#9274ff', '#58a6ff', '#3dcf83', '#f7b84b', '#f47a9c', '#4ec8c6']

function periodBounds(anchor, period) {
  const start = new Date(anchor.getFullYear(), anchor.getMonth(), anchor.getDate())
  if (period === 'week') start.setDate(start.getDate() - (start.getDay() + 6) % 7)
  if (period === 'month') start.setDate(1)
  const end = new Date(start)
  if (period === 'month') end.setMonth(end.getMonth() + 1)
  else end.setDate(end.getDate() + (period === 'week' ? 7 : 1))
  return [start.getTime(), end.getTime()]
}

export default function TimeAnalytics({ date }) {
  const { sessions, now, error } = useTaskTimers()
  const [period, setPeriod] = useState('day')
  const anchor = date || new Date()
  const [start, end] = periodBounds(anchor, period)
  const groups = useMemo(() => {
    const byTask = new Map()
    for (const row of sessions) {
      const from = Math.max(start, Date.parse(row.started_at))
      const to = Math.min(end, now, Date.parse(row.ended_at || row.freeze_at))
      if (to <= from) continue
      const key = row.task_id || row.task_name
      const entry = byTask.get(key) || { name: row.task_name, ms: 0 }
      entry.ms += to - from
      byTask.set(key, entry)
    }
    return [...byTask.values()].sort((a, b) => b.ms - a.ms)
  }, [sessions, now, start, end])
  const total = groups.reduce((sum, group) => sum + group.ms, 0)
  let position = 0
  const segments = groups.map((group, index) => {
    const from = position
    position += group.ms / total * 100
    return `${COLORS[index % COLORS.length]} ${from}% ${position}%`
  })
  return <section className="time-analytics">
    <header className="time-analytics-header">
      <div><h2>Time analytics</h2><p>Time recorded by task</p></div>
      <div className="time-period-options" aria-label="Analytics period">
        {['day', 'week', 'month'].map(option => <button type="button" key={option} aria-pressed={period === option} onClick={() => setPeriod(option)}>{option[0].toUpperCase() + option.slice(1)}</button>)}
      </div>
    </header>
    {error && <p role="alert">{error}</p>}
    {total ? <div className="time-analytics-content">
      <div className="time-donut" style={{ background: `conic-gradient(${segments.join(',')})` }}>
        <div><strong>{formatDuration(total)}</strong><small>Total time</small></div>
      </div>
      <div className="time-legend">{groups.map((group, index) => <div key={group.name}>
        <i style={{ background: COLORS[index % COLORS.length] }} /><span>{group.name}</span><strong>{formatDuration(group.ms)}</strong>
      </div>)}</div>
    </div> : <p className="time-empty">No time recorded for this {period} yet.</p>}
  </section>
}
