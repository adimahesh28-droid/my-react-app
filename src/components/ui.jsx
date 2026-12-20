import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { loadTaskSuggestions } from '../lib/taskSuggestions'
import './TaskSuggestions.css'
import taskCompleteFace from '../assets/moods/tasks-complete.png'

// ── Palette ───────────────────────────────────────────────
export const P  = 'var(--purple)'
export const PL = 'var(--purple-light)'
export const PS = 'var(--border)'
export const Y  = '#F5C842'
export const G  = 'var(--green)'
export const GS = 'var(--green-soft)'
export const AM = 'var(--amber)'
export const BG = 'var(--input-bg)'
export const WH = 'var(--surface)'
export const WHITE = '#FFFFFF'

export const fredoka = { fontFamily: "'Fredoka One', cursive" }

export const purpleBubble = (size = 22) => ({
  ...fredoka,
  fontSize: size,
  color: '#fff',
  textShadow: '2px 2px 0 #1A1560, -1px -1px 0 #1A1560, 1px -1px 0 #1A1560, -1px 1px 0 #1A1560',
  letterSpacing: '0.5px',
})

export const yellowBubble = (size = 22) => ({
  ...fredoka,
  fontSize: size,
  color: Y,
  textShadow: '2px 2px 0 #7A5A00, -1px -1px 0 #7A5A00, 1px -1px 0 #7A5A00, -1px 1px 0 #7A5A00',
})

export const card = {
  background: WH,
  borderRadius: 20,
  border: `2px solid ${PS}`,
  padding: '1.4rem 1.6rem',
  boxShadow: '4px 4px 0 var(--card-shadow)',
}
export function describeError(error) {
  if (!error) return 'Unknown error'
  const parts = [error.message]
  if (error.code) parts.push(`code ${error.code}`)
  if (error.details) parts.push(error.details)
  if (error.hint) parts.push(`Hint: ${error.hint}`)
  if (error.status && error.status !== 400) parts.push(`HTTP ${error.status}`)
  if (error.status === 400 && !error.code && !error.details && !error.hint) parts.push('HTTP 400 (the server did not provide more details)')
  return [...new Set(parts.filter(Boolean))].join(' — ')
}

// ── Mood Ring ─────────────────────────────────────────────
export function Ring({ pct, size = 110, stroke = 9 }) {
  const faceClipId = useId().replace(/:/g, '')
  const r = (size - stroke) / 2
  const circ = 2 * Math.PI * r
  const dash = (pct / 100) * circ
  const cx = size / 2, cy = size / 2
  const totalH = size + 24

  const mood = pct === 100 ? 'happy' : pct >= 50 ? 'meh' : 'sad'
  const faceColor = mood === 'happy' ? '#22c55e' : mood === 'meh' ? '#f59e0b' : '#ef4444'
  const ringColor = mood === 'happy' ? '#22c55e' : mood === 'meh' ? '#f59e0b' : '#ef4444'
  const ringBg    = mood === 'happy' ? '#dcfce7' : mood === 'meh' ? '#fef3c7' : '#fee2e2'

  const fr = 26
  const imageRadius = r - stroke / 2
  const eyeY = cy - 7, eyeOff = 9, eyeR = 3
  const mouthY = cy + 10, mouthW = 14
  let mouthPath
  if (mood === 'happy') mouthPath = `M ${cx-mouthW} ${mouthY} Q ${cx} ${mouthY+12} ${cx+mouthW} ${mouthY}`
  else if (mood === 'meh') mouthPath = `M ${cx-mouthW} ${mouthY+3} L ${cx+mouthW} ${mouthY+3}`
  else mouthPath = `M ${cx-mouthW} ${mouthY+8} Q ${cx} ${mouthY-2} ${cx+mouthW} ${mouthY+8}`

  return (
    <svg width={size} height={totalH} style={{ filter: 'drop-shadow(0 2px 4px rgba(0,0,0,.08))' }}>
      <circle cx={cx} cy={cy} r={r} fill="none" stroke={ringBg} strokeWidth={stroke} />
      <circle cx={cx} cy={cy} r={r} fill="none" stroke={ringColor} strokeWidth={stroke}
        strokeDasharray={`${dash} ${circ}`} strokeLinecap="round"
        transform={`rotate(-90 ${cx} ${cy})`} style={{ transition: 'stroke-dasharray .6s ease, stroke .4s ease' }} />
      {mood === 'happy' ? <>
        <defs>
          <clipPath id={faceClipId}>
            <circle cx={cx} cy={cy} r={imageRadius} />
          </clipPath>
        </defs>
        <image href={taskCompleteFace} x={cx-imageRadius} y={cy-imageRadius} width={imageRadius*2} height={imageRadius*2}
          preserveAspectRatio="xMidYMid slice" clipPath={`url(#${faceClipId})`} />
      </> : <>
        <circle cx={cx} cy={cy} r={fr} fill={ringBg} style={{ transition: 'fill .4s ease' }} />
        <circle cx={cx-eyeOff} cy={eyeY} r={eyeR} fill={faceColor} />
        <circle cx={cx+eyeOff} cy={eyeY} r={eyeR} fill={faceColor} />
        {mood === 'sad' && <>
          <path d={`M ${cx-eyeOff-5} ${eyeY-8} Q ${cx-eyeOff} ${eyeY-12} ${cx-eyeOff+5} ${eyeY-8}`} stroke={faceColor} strokeWidth="2" fill="none" strokeLinecap="round" />
          <path d={`M ${cx+eyeOff-5} ${eyeY-8} Q ${cx+eyeOff} ${eyeY-12} ${cx+eyeOff+5} ${eyeY-8}`} stroke={faceColor} strokeWidth="2" fill="none" strokeLinecap="round" />
        </>}
        <path d={mouthPath} stroke={faceColor} strokeWidth="2.5" fill="none" strokeLinecap="round" />
      </>}
      <text x={cx} y={size+16} textAnchor="middle" fontSize="14" fontWeight="700" fill={ringColor}
        style={{ fontFamily: "'Fredoka One',cursive", transition: 'fill .4s' }}>{Math.round(pct)}%</text>
    </svg>
  )
}

// ── Checkbox ──────────────────────────────────────────────
export function Checkbox({ done, onToggle, className = '', disabled = false }) {
  return (
    <button type="button" className={className} onClick={onToggle} disabled={disabled} aria-pressed={done} style={{
      width: 24, height: 24, borderRadius: 8, flexShrink: 0, cursor: 'pointer',
      padding: 0,
      border: `3px solid ${done ? P : 'var(--border-strong)'}`,
      background: done ? P : WH,
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      transition: 'all .15s', boxShadow: done ? '2px 2px 0 #1A1560' : '2px 2px 0 var(--border-strong)',
    }}>
      {done && <svg width="12" height="10" viewBox="0 0 12 10"><path d="M1 5l3.5 3.5 6.5-7" stroke="#fff" strokeWidth="2.5" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>}
    </button>
  )
}

const TASK_DIFFICULTIES = {
  H: { label: 'Hard', color: '#dc2626', background: '#fee2e2', border: '#f87171', shadow: '#b91c1c' },
  M: { label: 'Medium', color: '#a16207', background: '#fef3c7', border: '#facc15', shadow: '#a16207' },
  E: { label: 'Easy', color: '#15803d', background: '#dcfce7', border: '#4ade80', shadow: '#15803d' },
}

export function parseTaskDifficulty(value) {
  const text = String(value ?? '')
  const match = text.match(/^#([HME])(?:\s+|$)/i)
  if (!match) return { text, difficulty: null }
  const code = match[1].toUpperCase()
  return {
    text: text.slice(match[0].length).trimStart(),
    difficulty: { code, ...TASK_DIFFICULTIES[code] },
  }
}

export function TaskDifficultyIcon({ difficulty }) {
  if (!difficulty) return null
  return (
    <span
      role="img"
      aria-label={`${difficulty.label} task`}
      title={`${difficulty.label} task`}
      style={{
        flexShrink: 0, display: 'inline-flex',
        alignItems: 'center', justifyContent: 'center', borderRadius: 7,
        color: difficulty.color, background: difficulty.background,
        border: `2px solid ${difficulty.border}`,
        boxShadow: `2px 2px 0 ${difficulty.shadow}`,
        padding: '3px 7px', fontFamily: "'Nunito',sans-serif",
        fontSize: 10, fontWeight: 900, lineHeight: 1.2, whiteSpace: 'nowrap',
      }}
    >{difficulty.label}</span>
  )
}

// ── Task Input ────────────────────────────────────────────
export function TaskInput({ onAdd, placeholder, showDifficulty = false, categories, categoriesReady = true, defaultCategory = '', suggestionUserId, categoryFor }) {
  const [val, setVal] = useState('')
  const [difficulty, setDifficulty] = useState('')
  const [category, setCategory] = useState(null)
  const selectedCategory = category ?? defaultCategory
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [history, setHistory] = useState([])
  const [suggestionsOpen, setSuggestionsOpen] = useState(false)
  const [activeIndex, setActiveIndex] = useState(-1)
  const listId = useId()
  const inputRef = useRef(null)
  const request = useRef(0)

  useEffect(() => {
    request.current++
    setHistory([])
    setSuggestionsOpen(false)
    return () => { request.current++ }
  }, [suggestionUserId])

  async function openSuggestions() {
    if (!suggestionUserId) return
    setSuggestionsOpen(true)
    const current = ++request.current
    try {
      const rows = await loadTaskSuggestions(suggestionUserId)
      if (current === request.current) setHistory(rows)
    } catch {
      // Suggestions are optional. Task entry remains available if history cannot load.
    }
  }

  const suggestions = useMemo(() => {
    const query = val.trim().toLowerCase()
    const unique = new Map()
    for (const row of history) {
      const parsed = parseTaskDifficulty(row.text)
      const key = parsed.text.trim().toLowerCase().replace(/\s+/g, ' ')
      if (!key || (query && !key.includes(query))) continue
      const existing = unique.get(key)
      if (existing) { existing.count++; continue }
      unique.set(key, { ...row, parsed, count: 1 })
    }
    return [...unique.values()].sort((a, b) => {
      const starts = item => item.parsed.text.toLowerCase().startsWith(query) ? 1 : 0
      return starts(b) - starts(a) || b.count - a.count
    }).slice(0, 6)
  }, [history, val])

  function chooseSuggestion(item) {
    setVal(item.parsed.text)
    setDifficulty(item.parsed.difficulty?.label.toLowerCase() || '')
    setCategory(categoryFor?.(item.id)?.id || '')
    setSuggestionsOpen(false)
    setActiveIndex(-1)
    setError('')
    inputRef.current?.focus()
  }

  function suggestionKeys(event) {
    if (event.key === 'Escape') { setSuggestionsOpen(false); setActiveIndex(-1); return }
    if (!suggestions.length || !suggestionUserId) return
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault()
      setSuggestionsOpen(true)
      setActiveIndex(index => event.key === 'ArrowDown'
        ? (index + 1) % suggestions.length
        : (index <= 0 ? suggestions.length - 1 : index - 1))
    } else if (event.key === 'Enter' && suggestionsOpen && activeIndex >= 0 && suggestions[activeIndex]) {
      event.preventDefault()
      chooseSuggestion(suggestions[activeIndex])
    }
  }
  const showSuggestions = Boolean(suggestionUserId && suggestionsOpen && suggestions.length)
  async function submit(event) {
    event?.preventDefault()
    if (!val.trim()) return
    setSubmitting(true)
    setError('')
    try {
      const prefix = difficulty ? `#${difficulty[0].toUpperCase()} ` : ''
      await onAdd(`${prefix}${val.trim()}`, categories?.some(item => item.id === selectedCategory) ? selectedCategory : '')
      setVal('')
      setDifficulty('')
      setCategory(null)
      setSuggestionsOpen(false)
      setActiveIndex(-1)
    } catch (err) {
      setError(describeError(err) || 'Could not save. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }
  return (
    <div>
      <form className="task-input-form" onSubmit={submit} style={{ display: 'flex', gap: 10 }}>
        <div className="task-entry" onBlur={event => {
          if (!event.currentTarget.contains(event.relatedTarget)) { setSuggestionsOpen(false); setActiveIndex(-1) }
        }}>
        <input ref={inputRef} value={val} onFocus={openSuggestions} onKeyDown={suggestionKeys}
          role={suggestionUserId ? 'combobox' : undefined} aria-autocomplete={suggestionUserId ? 'list' : undefined}
          aria-expanded={suggestionUserId ? showSuggestions : undefined} aria-controls={showSuggestions ? listId : undefined}
          aria-activedescendant={showSuggestions && activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined}
          onChange={e => { setVal(e.target.value); setError(''); setSuggestionsOpen(Boolean(suggestionUserId)); setActiveIndex(-1) }}
          placeholder={placeholder} disabled={submitting}
          style={{
            flex: 1, fontSize: 15, padding: '11px 16px', borderRadius: 14,
            border: `2.5px solid ${PS}`, background: BG, color: 'var(--text-primary)',
            outline: 'none', fontFamily: "'Nunito','Poppins',sans-serif", fontWeight: 600,
            boxShadow: `3px 3px 0 ${PS}`,
          }} />
        {showSuggestions && <div className="task-suggestions" id={listId} role="listbox" aria-label="Previous tasks">
          <div className="task-suggestions-heading" aria-hidden="true">Previous tasks</div>
          {suggestions.map((item, index) => <div key={item.id} id={`${listId}-${index}`} role="option"
            aria-selected={activeIndex === index} className="task-suggestion"
            onMouseDown={event => event.preventDefault()} onClick={() => chooseSuggestion(item)}>
            <span>{item.parsed.text}</span>
            {item.parsed.difficulty && <small style={{ color: item.parsed.difficulty.color, background: item.parsed.difficulty.background }}>{item.parsed.difficulty.label}</small>}
          </div>)}
        </div>}
        </div>
        {showDifficulty && <select
          aria-label="Task difficulty"
          value={difficulty}
          onChange={e => setDifficulty(e.target.value)}
          disabled={submitting}
          style={{
            width: 116, flexShrink: 0, padding: '9px 8px', borderRadius: 12,
            border: `2.5px solid ${PS}`, background: BG, color: P,
            outline: 'none', fontFamily: "'Nunito','Poppins',sans-serif",
            fontSize: 12, fontWeight: 800, boxShadow: `3px 3px 0 ${PS}`,
          }}
        >
          <option value="">Difficulty</option>
          <option value="easy">Easy</option>
          <option value="medium">Medium</option>
          <option value="hard">Hard</option>
        </select>}
        {categories && <select className="task-category-input" aria-label="Task category" value={categories.some(item => item.id === selectedCategory) ? selectedCategory : ''}
          onChange={event => setCategory(event.target.value)} disabled={submitting || !categoriesReady}>
          <option value="">Category</option>
          {categories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
        </select>}
        <button type="submit" disabled={submitting} style={{
          padding: '11px 24px', borderRadius: 14, background: P, color: WHITE,
          border: '2.5px solid #1A1560', cursor: submitting ? 'wait' : 'pointer',
          opacity: submitting ? .7 : 1,
          ...fredoka, fontSize: 16, boxShadow: '3px 3px 0 #1A1560',
        }}>{submitting ? 'Saving…' : 'Add'}</button>
      </form>
      {error && <div role="alert" style={{ marginTop: 10, color: '#b91c1c', fontSize: 14, fontWeight: 700 }}>{error}</div>}
    </div>
  )
}
