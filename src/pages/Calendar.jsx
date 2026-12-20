import { useState, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { TaskTimerControl, useTaskTimers } from '../components/TaskTimers'
import { CategoryDot, useTaskCategories } from '../components/TaskCategories'
import { saveTaskDone } from '../lib/taskActions'
import TimeAnalytics from '../components/TimeAnalytics'
import { supabase } from '../lib/supabase'
import { Checkbox, TaskInput, TaskDifficultyIcon, parseTaskDifficulty, card, yellowBubble, purpleBubble, fredoka, P, PS, G, Y, WH, WHITE } from '../components/ui'

const DAYS   = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat']
const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December']

function toDateStr(y, m, d) {
  return `${y}-${String(m+1).padStart(2,'0')}-${String(d).padStart(2,'0')}`
}

export default function Calendar({ session }) {
  const userId = session.user.id
  const timers = useTaskTimers()
  const taskCategories = useTaskCategories()
  const [searchParams, setSearchParams] = useSearchParams()
  const requestedTask = searchParams.get('task')
  const todayDate = new Date()
  const todayStr = toDateStr(todayDate.getFullYear(), todayDate.getMonth(), todayDate.getDate())

  const [calMonth,     setCalMonth]     = useState(() => { const d = new Date(); return { y: d.getFullYear(), m: d.getMonth() } })
  const [selectedDay,  setSelectedDay]  = useState(null)
  const [taskMap,      setTaskMap]      = useState({}) // date → tasks[]
  const [loading,      setLoading]      = useState(true)
  const [actionError, setActionError] = useState('')

  useEffect(() => {
    function onTaskUpdated({ detail: task }) {
      if (task.user_id !== userId) return
      setTaskMap(prev => ({
        ...prev,
        [task.task_date]: (prev[task.task_date] || []).map(item => item.id === task.id ? task : item),
      }))
    }
    window.addEventListener('planner-task-updated', onTaskUpdated)
    return () => window.removeEventListener('planner-task-updated', onTaskUpdated)
  }, [userId])

  useEffect(() => { loadMonthTasks() }, [calMonth])

  useEffect(() => {
    if (!requestedTask) return
    let cancelled = false
    supabase.from('tasks').select('task_date').eq('id', requestedTask).eq('user_id', userId).maybeSingle()
      .then(({ data }) => {
        if (cancelled || !data?.task_date) return
        const [year, month, day] = data.task_date.split('-').map(Number)
        setCalMonth({ y: year, m: month - 1 })
        setSelectedDay(day)
        setSearchParams({}, { replace: true })
      })
    return () => { cancelled = true }
  }, [requestedTask, userId, setSearchParams])

  async function loadMonthTasks() {
    setLoading(true)
    const from = toDateStr(calMonth.y, calMonth.m, 1)
    const lastDay = new Date(calMonth.y, calMonth.m + 1, 0).getDate()
    const to   = toDateStr(calMonth.y, calMonth.m, lastDay)

    const { data } = await supabase
      .from('tasks')
      .select('*')
      .eq('user_id', userId)
      .gte('task_date', from)
      .lte('task_date', to)
      .order('created_at', { ascending: true })

    const map = {}
    ;(data || []).forEach(t => {
      if (!map[t.task_date]) map[t.task_date] = []
      map[t.task_date].push(t)
    })
    setTaskMap(map)
    setLoading(false)
  }

  const selKey   = selectedDay ? toDateStr(calMonth.y, calMonth.m, selectedDay) : null
  const selTasks = selKey ? (taskMap[selKey] || []) : []

  async function addTask(text, categoryId) {
    if (!selKey) return
    const { data, error } = await supabase
      .from('tasks')
      .insert({ user_id: userId, task_date: selKey, text, done: false })
      .select().single()
    if (error) throw error
    if (!data) throw new Error('The task was not returned after saving.')
    setTaskMap(prev => ({ ...prev, [selKey]: [...(prev[selKey] || []), data] }))
    if (categoryId) await taskCategories.assign(data.id, categoryId)
  }

  async function toggleTask(id, currentDone) {
    setActionError('')
    if (!currentDone) { await timers.complete(id); return }
    try {
      await saveTaskDone(userId, id, false)
    } catch (error) {
      setActionError(error.message || 'Could not update task.')
    }
  }

  async function deleteTask(id) {
    if (!(await timers.stop(id))) return
    await supabase.from('tasks').delete().eq('id', id)
    setTaskMap(prev => ({ ...prev, [selKey]: prev[selKey].filter(t => t.id !== id) }))
  }

  const firstDay    = new Date(calMonth.y, calMonth.m, 1).getDay()
  const daysInMonth = new Date(calMonth.y, calMonth.m + 1, 0).getDate()
  const cells       = Array.from({ length: 42 }, (_, i) => { const d = i - firstDay + 1; return d >= 1 && d <= daysInMonth ? d : null })

  const navBtn = {
    background: 'none', border: `0.5px solid ${PS}`, borderRadius: 8,
    padding: '7px 16px', cursor: 'pointer', fontSize: 16, color: 'var(--text-primary)',
    ...fredoka,
  }

  return (
    <div className="calendar-page">
    {actionError && <p role="alert">{actionError}</p>}
    <div className="calendar-layout" style={{ display: 'flex', gap: 20 }}>
      {/* Calendar grid */}
      <div className="calendar-month-column" style={{ flex: '0 0 380px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 }}>
          <button style={navBtn} onClick={() => setCalMonth(p => { const d = new Date(p.y, p.m - 1); return { y: d.getFullYear(), m: d.getMonth() } })}>‹</button>
          <span style={{ ...fredoka, fontSize: 18, color: P }}>{MONTHS[calMonth.m]} {calMonth.y}</span>
          <button style={navBtn} onClick={() => setCalMonth(p => { const d = new Date(p.y, p.m + 1); return { y: d.getFullYear(), m: d.getMonth() } })}>›</button>
        </div>

        <div style={card}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 4, marginBottom: 12 }}>
            {DAYS.map(d => <div key={d} style={{ textAlign: 'center', ...fredoka, fontSize: 13, color: 'var(--purple-light)', padding: '4px 0' }}>{d}</div>)}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 6 }}>
            {cells.map((day, i) => {
              if (!day) return <div key={i} />
              const key = toDateStr(calMonth.y, calMonth.m, day)
              const isToday = key === todayStr
              const isSel   = day === selectedDay
              const tasks   = taskMap[key] || []
              const allDone = tasks.length > 0 && tasks.every(t => t.done)
              return (
                <div key={i} onClick={() => setSelectedDay(day === selectedDay ? null : day)} style={{
                  textAlign: 'center', padding: '9px 2px', borderRadius: 12, cursor: 'pointer',
                  background: isSel ? P : isToday ? PS : 'transparent',
                  border: isToday && !isSel ? `2px solid ${P}` : '2px solid transparent',
                  transition: 'all .1s',
                }}>
                  <span style={{ ...fredoka, fontSize: 15, color: isSel ? WHITE : isToday ? P : 'var(--text-primary)' }}>{day}</span>
                  {tasks.length > 0 && <div style={{ width: 6, height: 6, borderRadius: '50%', margin: '3px auto 0', background: isSel ? 'rgba(255,255,255,.8)' : allDone ? G : Y, border: allDone ? 'none' : '1px solid #C49A10' }} />}
                </div>
              )
            })}
          </div>
        </div>
      </div>

      {/* Day panel */}
      <div className="calendar-day-column" style={{ flex: 1, minWidth: 0 }}>
        {!selectedDay ? (
          <div style={{ ...card, textAlign: 'center', padding: '4rem 2rem' }}>
            <div style={{ ...fredoka, fontSize: 18, color: 'var(--text-subtle)' }}>← Pick a day to view tasks</div>
          </div>
        ) : (
          <div style={card}>
            <div style={{ ...purpleBubble(18), color: P, textShadow: 'none', marginBottom: 16 }}>
              {DAYS[new Date(calMonth.y, calMonth.m, selectedDay).getDay()]}, {selectedDay} {MONTHS[calMonth.m]} {calMonth.y}
            </div>
            {selTasks.length === 0 && <p style={{ fontFamily: "'Nunito',sans-serif", fontWeight: 600, color: 'var(--text-muted)', fontSize: 15, margin: '0 0 16px' }}>No tasks for this day yet!</p>}
            <div style={{ display: 'flex', flexDirection: 'column', marginBottom: 18 }}>
              {selTasks.map(t => {
                const task = parseTaskDifficulty(t.text)
                return (
                  <div className="calendar-task-row" key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '11px 0', borderBottom: '2px dashed var(--border)' }}>
                    <Checkbox done={t.done} disabled={timers.busy} onToggle={() => toggleTask(t.id, t.done)} />
                    <CategoryDot taskId={t.id} />
                    <TaskDifficultyIcon difficulty={task.difficulty} />
                    <span className="task-label" style={{ flex: 1, fontFamily: "'Nunito',sans-serif", fontWeight: 700, fontSize: 15, textDecoration: t.done ? 'line-through' : 'none', color: t.done ? 'var(--text-subtle)' : 'var(--text-primary)' }}>{task.text}</span>
                    <TaskTimerControl task={t} />
                    <button onClick={() => deleteTask(t.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-subtle)', fontSize: 20, fontWeight: 700 }}>×</button>
                  </div>
                )
              })}
            </div>
            <TaskInput onAdd={addTask} placeholder="Add a task for this day…" showDifficulty categories={taskCategories.categories} categoriesReady={taskCategories.ready} suggestionUserId={userId} categoryFor={taskCategories.categoryFor} />
          </div>
        )}
      </div>
    </div>
    <TimeAnalytics date={selectedDay ? new Date(calMonth.y, calMonth.m, selectedDay) : new Date()} />
    </div>
  )
}
