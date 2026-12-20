import { useMemo, useState } from 'react'
import { formatDuration, useTaskTimers } from './TaskTimers'
import { useTaskCategories } from './TaskCategories'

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
  const { categories, categoryFor } = useTaskCategories()
  const [period, setPeriod] = useState('day')
  const anchor = date || new Date()
  const [start, end] = periodBounds(anchor, period)
  const groups = useMemo(() => {
    const byCategory = new Map()
    for (const row of sessions) {
      const from = Math.max(start, Date.parse(row.started_at))
      const to = Math.min(end, now, Date.parse(row.ended_at || row.freeze_at))
      if (to <= from) continue
      const category = categoryFor(row.task_id)
      const categoryKey = category?.id || 'uncategorized'
      const group = byCategory.get(categoryKey) || {
        id: categoryKey, name: category?.name || 'Uncategorized', color: category?.color || '#8996b8', ms: 0, tasks: new Map(),
      }
      const key = row.task_id || row.task_name
      const task = group.tasks.get(key) || { id: key, name: row.task_name.replace(/^#[HME](?:\s+|$)/i, ''), ms: 0 }
      task.ms += to - from
      group.ms += to - from
      group.tasks.set(key, task)
      byCategory.set(categoryKey, group)
    }
    return [...byCategory.values()].sort((a, b) => b.ms - a.ms)
  }, [sessions, now, start, end, categories, categoryFor])
  const total = groups.reduce((sum, group) => sum + group.ms, 0)
  let position = 0
  const segments = groups.map(group => {
    const from = position
    position += group.ms / total * 100
    return `${group.color} ${from}% ${position}%`
  })
  return <section className="time-analytics">
    <header className="time-analytics-header">
      <div><h2>Time analytics</h2><p>Time recorded by category and task</p></div>
      <div className="time-period-options" aria-label="Analytics period">
        {['day', 'week', 'month'].map(option => <button type="button" key={option} aria-pressed={period === option} onClick={() => setPeriod(option)}>{option[0].toUpperCase() + option.slice(1)}</button>)}
      </div>
    </header>
    {error && <p role="alert">{error}</p>}
    {total ? <div className="time-analytics-content">
      <div className="time-donut" style={{ background: `conic-gradient(${segments.join(',')})` }}>
        <div><strong>{formatDuration(total)}</strong><small>Total time</small></div>
      </div>
      <div className="category-breakdown">{groups.map(group => <details key={group.id} className="category-group">
        <summary>
          <span className="category-chevron" aria-hidden="true">›</span>
          <i style={{ background: group.color }} /><strong>{group.name}</strong>
          <span className="category-bar"><span style={{ width: `${group.ms / total * 100}%`, background: group.color }} /></span>
          <b>{formatDuration(group.ms)}</b>
        </summary>
        <div className="category-group-tasks">{[...group.tasks.values()].sort((a, b) => b.ms - a.ms).map(task => <div key={task.id}>
          <i style={{ background: group.color }} /><span>{task.name}</span><strong>{formatDuration(task.ms)}</strong>
        </div>)}</div>
      </details>)}</div>
    </div> : <p className="time-empty">No time recorded for this {period} yet.</p>}
  </section>
}
