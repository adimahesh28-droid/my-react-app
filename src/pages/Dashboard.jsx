import { useState, useEffect } from 'react'
import { supabase } from '../lib/supabase'
import { useTaskTimers } from '../components/TaskTimers'
import { CategoryChips, CategoryDot, useTaskCategories } from '../components/TaskCategories'
import { saveTaskDone } from '../lib/taskActions'
import { Ring, Checkbox, TaskInput, TaskDifficultyIcon, parseTaskDifficulty, card, yellowBubble, purpleBubble, fredoka, describeError, P, Y, AM, GS, G, BG, PS, WH } from '../components/ui'
import flowStateImage from '../assets/moods/flow-state.png'
import peakDayImage from '../assets/moods/peak-day.png'
import encouragementImage from '../assets/moods/encouragement.png'
import overwhelmedImage from '../assets/moods/overwhelmed.png'
import './Dashboard.css'

const DAYS   = ['Sun','Mon','Tue','Wed','Thu','Fri','Sat']
const MONTHS = ['January','February','March','April','May','June','July','August','September','October','November','December']

function todayStr() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function localDateStr(date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function computeStreak(tasksByDate) {
  let streak = 0
  for (let i = 0; i < 365; i++) {
    const d = new Date()
    d.setDate(d.getDate() - i)
    const key = localDateStr(d)
    const tasks = tasksByDate[key] || []
    if (tasks.length === 0) { if (i === 0) continue; break }
    if (!tasks.every(t => t.done)) { if (i > 0) break; continue }
    streak++
  }
  return streak
}

export default function Dashboard({ session }) {
  const timers = useTaskTimers()
  const taskCategories = useTaskCategories()
  const [categoryFilter, setCategoryFilter] = useState('')
  const userId = session.user.id
  const today  = todayStr()
  const now    = new Date()

  const [todayTasks,  setTodayTasks]  = useState([])
  const [habits,      setHabits]      = useState([])
  const [habitLogs,   setHabitLogs]   = useState({}) // habitId → bool
  const [tasksByDate, setTasksByDate] = useState({})
  const [loading,     setLoading]     = useState(true)
  const [loadError,   setLoadError]   = useState('')

  // ── Load all data ─────────────────────────────────────
  useEffect(() => {
    loadAll()
  }, [])

  useEffect(() => {
    function onTaskUpdated({ detail: task }) {
      if (task.user_id !== userId) return
      setTodayTasks(prev => prev.map(item => item.id === task.id ? task : item))
      setTasksByDate(prev => ({
        ...prev,
        [task.task_date]: (prev[task.task_date] || []).map(item => item.id === task.id ? { ...item, done: task.done } : item),
      }))
    }
    window.addEventListener('planner-task-updated', onTaskUpdated)
    return () => window.removeEventListener('planner-task-updated', onTaskUpdated)
  }, [userId])

  async function loadAll() {
    setLoading(true)
    setLoadError('')
    try {
      await Promise.all([loadTasks(), loadHabits(), loadHabitLogs(), loadAllTasks()])
    } catch (error) {
      setLoadError(describeError(error))
    } finally {
      setLoading(false)
    }
  }

  async function loadTasks() {
    const { data, error } = await supabase
      .from('tasks')
      .select('*')
      .eq('user_id', userId)
      .eq('task_date', today)
      .order('created_at', { ascending: true })
    if (error) throw error
    setTodayTasks(data || [])
  }

  async function loadAllTasks() {
    const { data, error } = await supabase
      .from('tasks')
      .select('task_date, done')
      .eq('user_id', userId)
    if (error) throw error
    const map = {}
    ;(data || []).forEach(t => {
      if (!map[t.task_date]) map[t.task_date] = []
      map[t.task_date].push(t)
    })
    setTasksByDate(map)
  }

  async function loadHabits() {
    const { data, error } = await supabase
      .from('habits')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: true })
    if (error) throw error
    setHabits(data || [])
  }

  async function loadHabitLogs() {
    const { data, error } = await supabase
      .from('habit_logs')
      .select('*')
      .eq('user_id', userId)
      .eq('log_date', today)
    if (error) throw error
    const map = {}
    ;(data || []).forEach(l => { map[l.habit_id] = l.done })
    setHabitLogs(map)
  }

  // ── Task actions ──────────────────────────────────────
  async function addTask(text, categoryId) {
    const { data, error } = await supabase
      .from('tasks')
      .insert({ user_id: userId, task_date: today, text, done: false })
      .select().single()
    if (error) throw error
    if (!data) throw new Error('The task was not returned after saving.')
    setTodayTasks(prev => [...prev, data])
    if (categoryId) await taskCategories.assign(data.id, categoryId)
  }

  async function toggleTask(id, currentDone) {
    if (!currentDone) { await timers.complete(id); return }
    try {
      await saveTaskDone(userId, id, false)
    } catch (error) {
      setLoadError(describeError(error) || 'Could not update task.')
    }
  }

  async function deleteTask(id) {
    if (!(await timers.stop(id))) return
    await supabase.from('tasks').delete().eq('id', id)
    setTodayTasks(prev => prev.filter(t => t.id !== id))
  }

  // ── Habit actions ─────────────────────────────────────
  async function toggleHabit(habitId) {
    const current = habitLogs[habitId]
    if (current === undefined) {
      // Insert new log
      await supabase.from('habit_logs').insert({ user_id: userId, habit_id: habitId, log_date: today, done: true })
      setHabitLogs(prev => ({ ...prev, [habitId]: true }))
    } else {
      // Toggle existing
      await supabase.from('habit_logs').update({ done: !current }).eq('user_id', userId).eq('habit_id', habitId).eq('log_date', today)
      setHabitLogs(prev => ({ ...prev, [habitId]: !current }))
    }
  }

  const done = todayTasks.filter(t => t.done).length
  const pct  = todayTasks.length ? (done / todayTasks.length) * 100 : 0
  const streak = computeStreak(tasksByDate)
  const completedHabits = habits.filter(h => habitLogs[h.id]).length
  const habitCompletionPct = habits.length ? (completedHabits / habits.length) * 100 : 0
  const accountName = session.user.user_metadata?.full_name || session.user.user_metadata?.name || session.user.email?.split('@')[0] || 'you'
  const mood = habitCompletionPct < 20
    ? { title: 'I’m Overwhelmed', message: 'Take a breath. Start with one small habit.', image: overwhelmedImage, alt: 'Tired anime character resting at a desk', tone: 'overwhelmed' }
    : habitCompletionPct <= 60
      ? { title: `Come on, ${accountName}!`, message: 'You can do it — one step at a time.', image: encouragementImage, alt: 'Anime character encouraging you to keep going', tone: 'encourage' }
      : habitCompletionPct <= 90
        ? { title: 'Peak Day!', message: 'You’re building great momentum. Keep it up!', image: peakDayImage, alt: 'Calm and confident anime character', tone: 'peak' }
        : { title: 'Flow State', message: 'You’re in the zone — keep that rhythm!', image: flowStateImage, alt: 'Focused and confident anime character', tone: 'flow' }

  if (loading) return <div style={{ ...fredoka, fontSize: 20, color: P, padding: '3rem', textAlign: 'center' }}>Loading your day...</div>

  return (
    <div className="dashboard-page" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {loadError && <div role="alert" style={{ background: '#fee2e2', color: '#991b1b', padding: '12px 16px', borderRadius: 12, fontWeight: 700 }}>Could not load planner data: {loadError}</div>}
      {/* Stat row */}
      <div className="dashboard-stat-grid" style={{ display: 'grid', gridTemplateColumns: '1.1fr 1fr 1fr', gap: 14 }}>
        {/* Date */}
        <div style={{ background: `linear-gradient(135deg,#6B67D4,#4B47B0)`, borderRadius: 16, padding: '1.25rem 1.5rem', border: '3px solid #1A1560', boxShadow: '5px 5px 0 #1A1560' }}>
          <div style={{ ...fredoka, fontSize: 13, color: 'rgba(255,255,255,.75)', textTransform: 'uppercase', letterSpacing: 2, marginBottom: 6 }}>{DAYS[now.getDay()]}</div>
          <div style={{ ...purpleBubble(54), lineHeight: 1 }}>{now.getDate()}</div>
          <div style={{ ...fredoka, fontSize: 16, color: 'rgba(255,255,255,.85)', marginTop: 8 }}>{MONTHS[now.getMonth()]} {now.getFullYear()}</div>
        </div>

        {/* Streak */}
        <div style={card}>
          <div style={{ ...fredoka, fontSize: 11, color: P, textTransform: 'uppercase', letterSpacing: 2, marginBottom: 6 }}>Streak</div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 4 }}>
            <span style={{ ...fredoka, fontSize: 48, lineHeight: 1, color: streak > 0 ? Y : 'var(--text-subtle)', textShadow: streak > 0 ? '3px 3px 0 #7A5A00' : 'none' }}>{streak}</span>
            <span style={{ ...fredoka, fontSize: 16, color: 'var(--text-muted)' }}>days</span>
          </div>
          <div style={{ marginTop: 8, fontFamily: "'Nunito',sans-serif", fontWeight: 700, fontSize: 13, color: streak > 0 ? AM : 'var(--text-subtle)' }}>
            {streak === 0 ? 'Start your streak!' : streak > 13 ? 'On fire! 🔥' : streak > 6 ? 'Great run!' : 'Keep going!'}
          </div>
        </div>

        {/* Progress ring */}
        <div style={{ ...card, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4 }}>
          <Ring pct={pct} size={110} />
          <div style={{ textAlign: 'center' }}>
            <div style={{ ...fredoka, fontSize: 22, lineHeight: 1, color: P }}>
              {done}<span style={{ fontSize: 15, color: 'var(--text-muted)' }}> / {todayTasks.length}</span>
            </div>
            <div style={{ fontFamily: "'Nunito',sans-serif", fontWeight: 700, fontSize: 12, color: 'var(--text-muted)', marginTop: 4 }}>tasks done</div>
          </div>
        </div>
      </div>

      {/* Habits */}
      {habits.length > 0 && (
        <div style={card}>
          <div className="dashboard-habits-layout">
            <section className="dashboard-habits-list">
              <div style={{ ...yellowBubble(20), marginBottom: 16 }}>Daily Habits</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                {habits.map(h => {
                  const checked = habitLogs[h.id]
                  return (
                    <button className="dashboard-habit-button" key={h.id} onClick={() => toggleHabit(h.id)} style={{
                      padding: '9px 20px', borderRadius: 24, cursor: 'pointer',
                      background: checked ? GS : BG, color: checked ? G : P,
                      border: `2px solid ${checked ? G : 'var(--border-strong)'}`,
                      ...fredoka, fontSize: 15, boxShadow: checked ? '2px 2px 0 #15803d' : '2px 2px 0 var(--border-strong)',
                      transition: 'all .15s',
                    }}>
                      {checked ? '✓ ' : ''}{h.name}
                    </button>
                  )
                })}
              </div>
            </section>
            <aside className="dashboard-habit-mood" aria-live="polite">
              <img className="dashboard-mood-avatar" src={mood.image} alt={mood.alt} />
              <div className="dashboard-mood-copy">
                <div className={`dashboard-mood-title dashboard-mood-title--${mood.tone}`}>{mood.title}</div>
                <div className="dashboard-mood-message">{mood.message}</div>
                <div className="dashboard-mood-count">
                  <span className="dashboard-mood-check" aria-hidden="true">✓</span>
                  {completedHabits} / {habits.length} habits completed · {Math.round(habitCompletionPct)}%
                </div>
              </div>
            </aside>
          </div>
        </div>
      )}

      {/* Tasks */}
      <div style={card}>
        <div style={{ ...yellowBubble(22), marginBottom: 16 }}>Today's Tasks</div>
        <CategoryChips selected={categoryFilter} onSelect={setCategoryFilter} />
        {todayTasks.length === 0 && <p style={{ fontFamily: "'Nunito',sans-serif", fontWeight: 600, color: 'var(--text-muted)', fontSize: 15, margin: '0 0 16px' }}>Nothing yet — add your first task!</p>}
        <div style={{ display: 'flex', flexDirection: 'column', marginBottom: 18 }}>
          {todayTasks.filter(t => !categoryFilter || taskCategories.categoryFor(t.id)?.id === categoryFilter).map(t => {
            const task = parseTaskDifficulty(t.text)
            return (
              <div key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 14, padding: '12px 0', borderBottom: '2px dashed var(--border)' }}>
                <Checkbox className="dashboard-task-checkbox" done={t.done} disabled={timers.busy} onToggle={() => toggleTask(t.id, t.done)} />
                <CategoryDot taskId={t.id} />
                <TaskDifficultyIcon difficulty={task.difficulty} />
                <span style={{ flex: 1, fontFamily: "'Nunito',sans-serif", fontWeight: 700, fontSize: 16, textDecoration: t.done ? 'line-through' : 'none', color: t.done ? 'var(--text-subtle)' : 'var(--text-primary)', transition: 'all .15s' }}>{task.text}</span>
                <button className="dashboard-task-delete" onClick={() => deleteTask(t.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-subtle)', fontSize: 20, padding: '2px 8px', fontWeight: 700 }}>×</button>
              </div>
            )
          })}
        </div>
        <TaskInput onAdd={addTask} placeholder="Add a task for today…" showDifficulty categories={taskCategories.categories} categoriesReady={taskCategories.ready} defaultCategory={categoryFilter} suggestionUserId={userId} categoryFor={taskCategories.categoryFor} />
      </div>
    </div>
  )
}
