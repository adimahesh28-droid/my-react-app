import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { loadTimerSessions, insertTimerSession, updateTimerSession } from '../lib/taskTimerStore'
import { saveTaskDone } from '../lib/taskActions'

const TimerContext = createContext(null)
const REVIEW_MS = 5 * 60 * 60 * 1000
const GRACE_MS = 5 * 60 * 1000
const POSITION_KEY = 'planner-timer-position-v1'

function TimerIcon({ name }) {
  return <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    {name === 'clock' && <><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>}
    {name === 'play' && <path d="m9 5 11 7-11 7z" fill="currentColor" stroke="none" />}
    {name === 'stop' && <rect x="6" y="6" width="12" height="12" rx="2" fill="currentColor" stroke="none" />}
    {name === 'grip' && <>{[7, 12, 17].map(y => <g key={y}><circle cx="9" cy={y} r="1" /><circle cx="15" cy={y} r="1" /></g>)}</>}
  </svg>
}

function FloatingTimers({ running, now, busy, complete, navigate }) {
  const panel = useRef(null)
  const drag = useRef(null)
  const [position, setPosition] = useState(() => {
    try { return JSON.parse(localStorage.getItem(POSITION_KEY)) } catch { return null }
  })

  function clamp(x, y) {
    const rect = panel.current?.getBoundingClientRect()
    if (!rect) return null
    return {
      x: Math.max(0, Math.min(x, window.innerWidth - rect.width)),
      y: Math.max(0, Math.min(y, window.innerHeight - rect.height)),
    }
  }

  useEffect(() => {
    function resize() {
      setPosition(p => p && clamp(p.x, p.y))
    }
    resize()
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [])

  useEffect(() => {
    if (position) {
      try { localStorage.setItem(POSITION_KEY, JSON.stringify(position)) } catch { /* storage unavailable */ }
    }
  }, [position])

  function begin(event) {
    if (event.button !== 0) return
    const rect = panel.current.getBoundingClientRect()
    drag.current = { pointer: event.pointerId, dx: event.clientX - rect.left, dy: event.clientY - rect.top }
    event.currentTarget.setPointerCapture(event.pointerId)
  }

  function move(event) {
    const current = drag.current
    if (!current || current.pointer !== event.pointerId) return
    setPosition(clamp(event.clientX - current.dx, event.clientY - current.dy))
  }

  function moveWithKeys(event) {
    const delta = { ArrowLeft: [-16, 0], ArrowRight: [16, 0], ArrowUp: [0, -16], ArrowDown: [0, 16] }[event.key]
    if (!delta) return
    event.preventDefault()
    const rect = panel.current.getBoundingClientRect()
    setPosition(clamp(rect.left + delta[0], rect.top + delta[1]))
  }

  return <aside ref={panel} className="floating-timers" aria-label="Running task timers"
    style={position ? { left: position.x, top: position.y, right: 'auto', bottom: 'auto' } : undefined}>
    <div className="floating-timers-title" tabIndex={0} aria-label="Move timer panel with arrow keys"
      onPointerDown={begin} onPointerMove={move} onPointerUp={() => { drag.current = null }}
      onPointerCancel={() => { drag.current = null }} onLostPointerCapture={() => { drag.current = null }}
      onKeyDown={moveWithKeys}>
      <span className="timer-clock-icon"><TimerIcon name="clock" /></span>
      <span>Running timers</span><span className="timer-grip"><TimerIcon name="grip" /></span>
    </div>
    {running.map(row => <div className="floating-timer-row" key={row.id}>
      <button type="button" className="floating-timer-link" onClick={() => navigate(row.task_id ? `/calendar?task=${encodeURIComponent(row.task_id)}` : '/calendar')}>
        <span>{row.task_name.replace(/^#[HME](?:\s+|$)/i, '')}</span><strong>{formatTimer(sessionDuration(row, now))}</strong>
      </button>
      <button type="button" className="timer-stop" disabled={busy} onClick={() => complete(row.task_id)} title="Stop timer and complete task" aria-label={`Stop timer and complete ${row.task_name}`}><TimerIcon name="stop" /></button>
    </div>)}
  </aside>
}

export function formatTimer(ms) {
  const seconds = Math.max(0, Math.floor(ms / 1000))
  return [Math.floor(seconds / 3600), Math.floor(seconds / 60) % 60, seconds % 60]
    .map(n => String(n).padStart(2, '0')).join(':')
}

export function formatDuration(ms) {
  const minutes = Math.max(0, Math.floor(ms / 60000))
  return minutes >= 60 ? `${Math.floor(minutes / 60)}h ${minutes % 60}m` : `${minutes}m`
}

function endTime(row, now) {
  return Math.min(row.ended_at ? Date.parse(row.ended_at) : now, Date.parse(row.freeze_at))
}

export function sessionDuration(row, now) {
  return Math.max(0, endTime(row, now) - Date.parse(row.started_at))
}

export function useTaskTimers() {
  return useContext(TimerContext)
}

export function TaskTimerProvider({ userId, children }) {
  const [sessions, setSessions] = useState([])
  const [now, setNow] = useState(Date.now)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const busyRef = useRef(false)
  const sessionsRef = useRef([])
  const mounted = useRef(true)
  const navigate = useNavigate()

  const replaceSessions = useCallback(rows => {
    sessionsRef.current = rows
    setSessions(rows)
  }, [])

  const refresh = useCallback(async () => {
    const rows = await loadTimerSessions(userId)
    if (mounted.current) replaceSessions(rows)
  }, [userId, replaceSessions])

  useEffect(() => {
    mounted.current = true
    const sync = () => refresh().catch(() => setError('Could not load task timers from your planner storage.'))
    sync()
    const clock = window.setInterval(() => setNow(Date.now()), 1000)
    const syncClock = window.setInterval(sync, 30000)
    window.addEventListener('focus', sync)
    return () => {
      mounted.current = false
      clearInterval(clock)
      clearInterval(syncClock)
      window.removeEventListener('focus', sync)
    }
  }, [refresh])

  async function updateSession(row, changes) {
    const data = await updateTimerSession(userId, { ...row, ...changes })
    replaceSessions(sessionsRef.current.map(item => item.id === row.id ? data : item))
  }

  async function stopRow(row, at = Date.now()) {
    const ended = Math.max(Date.parse(row.started_at), Math.min(at, Date.parse(row.freeze_at)))
    await updateSession(row, { ended_at: new Date(ended).toISOString() })
  }

  useEffect(() => {
    const expired = sessions.filter(row => !row.ended_at && Date.parse(row.freeze_at) <= now)
    if (!expired.length || busyRef.current) return
    busyRef.current = true
    Promise.all(expired.map(row => stopRow(row, Date.parse(row.freeze_at))))
      .catch(() => setError('Could not save a stopped timer. It is capped at the review limit.'))
      .finally(() => { busyRef.current = false })
  }, [now, sessions])

  async function runAction(action) {
    if (busyRef.current) return false
    busyRef.current = true
    setBusy(true)
    setError('')
    try {
      await action()
      return true
    } catch (failure) {
      setError(failure.message || 'Could not save the timer.')
      return false
    } finally {
      busyRef.current = false
      setBusy(false)
    }
  }

  function activeFor(taskId) {
    return sessions.find(row => row.task_id === taskId && !row.ended_at && Date.parse(row.freeze_at) > now)
  }

  function totalFor(taskId) {
    return sessions.filter(row => row.task_id === taskId).reduce((sum, row) => sum + sessionDuration(row, now), 0)
  }

  async function start(task) {
    return runAction(async () => {
      const existing = sessionsRef.current.find(row => row.task_id === task.id && !row.ended_at)
      if (existing) {
        if (Date.parse(existing.freeze_at) > Date.now()) return
        await stopRow(existing, Date.parse(existing.freeze_at))
      }
      const startAt = Date.now()
      const data = await insertTimerSession(userId, {
        id: crypto.randomUUID(), task_id: task.id, task_name: task.text,
        started_at: new Date(startAt).toISOString(),
        review_at: new Date(startAt + REVIEW_MS).toISOString(),
        freeze_at: new Date(startAt + REVIEW_MS + GRACE_MS).toISOString(),
      })
      replaceSessions([...sessionsRef.current, data])
      setNow(Date.now())
    })
  }

  async function stop(taskId) {
    const row = sessionsRef.current.find(item => item.task_id === taskId && !item.ended_at)
    if (!row) return true
    return runAction(() => stopRow(row))
  }

  async function complete(taskId) {
    return runAction(async () => {
      const row = sessionsRef.current.find(item => item.task_id === taskId && !item.ended_at)
      if (row) await stopRow(row)
      await saveTaskDone(userId, taskId, true)
    })
  }

  async function extend(row) {
    return runAction(async () => {
      const at = Date.now()
      if (at >= Date.parse(row.freeze_at)) { await stopRow(row); return }
      await updateSession(row, {
        review_at: new Date(at + REVIEW_MS).toISOString(),
        freeze_at: new Date(at + REVIEW_MS + GRACE_MS).toISOString(),
      })
    })
  }

  const running = sessions.filter(row => !row.ended_at && Date.parse(row.freeze_at) > now)
  const review = running.find(row => Date.parse(row.review_at) <= now)
  const value = { sessions, now, error, busy, activeFor, totalFor, start, stop, complete }
  return <TimerContext.Provider value={value}>
    {children}
    {running.length > 0 && <FloatingTimers running={running} now={now} busy={busy} complete={complete} navigate={navigate} />}
    {error && !review && <div className="timer-error" role="alert">{error} <button type="button" onClick={() => setError('')} aria-label="Dismiss timer message">×</button></div>}
    {review && <div className="timer-modal-backdrop">
      <section className="timer-modal" role="alertdialog" aria-modal="true" aria-labelledby="timer-review-title">
        <span className="timer-modal-icon" aria-hidden="true">◷</span>
        <h2 id="timer-review-title">Still working?</h2>
        <p><strong>{review.task_name}</strong> has been running for five hours. Continue or stop this timer?</p>
        <p>It will freeze in {formatTimer(Date.parse(review.freeze_at) - now)} if you take no action. The task will stay unchecked.</p>
        <div className="timer-modal-actions">
          <button type="button" className="timer-stop" disabled={busy} onClick={() => stop(review.task_id)}>Stop timer</button>
          <button type="button" className="timer-start" disabled={busy} onClick={() => extend(review)}>Continue</button>
        </div>
        {error && <p role="alert">{error}</p>}
      </section>
    </div>}
  </TimerContext.Provider>
}

export function TaskTimerControl({ task }) {
  const timer = useTaskTimers()
  if (!timer) return null
  const active = timer.activeFor(task.id)
  return <div className="task-timer-control">
    <span className="task-timer-value">{formatTimer(timer.totalFor(task.id))}</span>
    <button type="button" className={active ? 'timer-stop' : 'timer-start'} disabled={timer.busy || task.done}
      onClick={() => active ? timer.complete(task.id) : timer.start(task)}
      title={active ? 'Stop timer and complete task' : 'Start timer'}
      aria-label={active ? `Stop timer and complete ${task.text}` : `Start timer for ${task.text}`}>
      <TimerIcon name={active ? 'stop' : 'play'} />
    </button>
  </div>
}
