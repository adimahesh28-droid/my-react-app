import { useEffect, useRef, useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { loadUserProgress } from '../lib/userProgress'

const P = 'var(--purple)'
const WH = 'var(--surface)'
const WHITE = '#FFFFFF'
const PS = 'var(--border)'

const fredoka = { fontFamily: "'Fredoka One', cursive" }

export default function Layout({ children, session }) {
  const navigate = useNavigate()
  const location = useLocation()
  const [theme, setTheme] = useState(() => {
    try { return localStorage.getItem('planner-theme') === 'dark' ? 'dark' : 'light' }
    catch { return 'light' }
  })
  const [settingsOpen, setSettingsOpen] = useState(false)
  const [prepOpen, setPrepOpen] = useState(false)
  const [customExams, setCustomExams] = useState([])
  const settingsRef = useRef(null)
  const prepRef = useRef(null)

  useEffect(() => {
    const refresh = () => loadUserProgress(session.user.id, 'custom_exam_preps')
      .then(data => setCustomExams(Array.isArray(data.exams) ? data.exams : []))
      .catch(() => setCustomExams([]))
    refresh()
    window.addEventListener('custom-preps-updated', refresh)
    return () => window.removeEventListener('custom-preps-updated', refresh)
  }, [session.user.id])

  useEffect(() => {
    document.documentElement.dataset.theme = theme
    try { localStorage.setItem('planner-theme', theme) } catch { /* Theme still applies for this session. */ }
  }, [theme])

  useEffect(() => {
    if (!settingsOpen) return undefined
    function closeOnOutsideClick(event) {
      if (!settingsRef.current?.contains(event.target)) setSettingsOpen(false)
    }
    document.addEventListener('mousedown', closeOnOutsideClick)
    return () => document.removeEventListener('mousedown', closeOnOutsideClick)
  }, [settingsOpen])

  useEffect(() => {
    if (!prepOpen) return undefined
    function close(event) {
      if (!prepRef.current?.contains(event.target)) setPrepOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [prepOpen])

  async function handleLogout() {
    await supabase.auth.signOut()
  }

  const username = session?.user?.email?.split('@')[0] || 'User'
  const isPrepRoute = ['/gate-prep', '/cat-prep', '/custom-prep'].some(path => location.pathname.startsWith(path))

  const navBtn = (path) => ({
    padding: '9px 20px',
    borderRadius: 9,
    cursor: 'pointer',
    border: 'none',
    background: location.pathname === path ? P : 'transparent',
    color: location.pathname === path ? WHITE : P,
    ...fredoka,
    fontSize: 16,
    letterSpacing: '.5px',
    boxShadow: location.pathname === path ? '3px 3px 0 #1A1560' : 'none',
    transition: 'all .15s',
  })

  return (
    <div className="planner-shell" style={{ minHeight: '100vh', background: 'var(--page-bg)' }}>
      {/* Navbar */}
      <div className="planner-navbar" style={{ background: WH, borderBottom: `3px solid ${PS}`, padding: '0 2rem', boxShadow: `0 4px 0 ${PS}` }}>
        <div className="planner-navbar-inner" style={{ maxWidth: 1100, margin: '0 auto', display: 'flex', alignItems: 'center', gap: 6, height: 64 }}>
          <span className="planner-logo" style={{ ...fredoka, display: 'inline-block', fontSize: 24, lineHeight: '.92', marginRight: 28, color: P,
            textShadow: '2px 2px 0 #1A1560, -1px -1px 0 #1A1560, 1px -1px 0 #1A1560, -1px 1px 0 #1A1560' }}>
            My<br />Planner
          </span>

          <nav className="planner-nav-links" aria-label="Main navigation">
            <button onClick={() => navigate('/dashboard')} style={navBtn('/dashboard')}>Dashboard</button>
            <button onClick={() => navigate('/calendar')} style={navBtn('/calendar')}>Calendar</button>
            <button onClick={() => navigate('/habits')} style={navBtn('/habits')}>Habits</button>
            <div className="planner-prep-menu" ref={prepRef}>
              <button className="planner-prep-trigger" type="button" aria-haspopup="menu" aria-expanded={prepOpen} onClick={() => setPrepOpen(open => !open)} style={{ ...navBtn(isPrepRoute ? location.pathname : ''), background: isPrepRoute ? P : 'transparent', color: isPrepRoute ? WHITE : P }}>
                Prep Sections <span aria-hidden="true">⌄</span>
              </button>
              {prepOpen && <div className="planner-prep-dropdown" role="menu" aria-label="Prep Sections">
                <button role="menuitem" onClick={() => { navigate('/gate-prep'); setPrepOpen(false) }}>GATE Prep 🎯</button>
                <button role="menuitem" onClick={() => { navigate('/cat-prep'); setPrepOpen(false) }}>CAT Prep 🎯</button>
                {customExams.map(exam => <button role="menuitem" key={exam.id} onClick={() => { navigate(`/custom-prep/${exam.id}`); setPrepOpen(false) }}>{exam.name} 🎯</button>)}
                <div className="planner-prep-divider" />
                <button role="menuitem" onClick={() => { navigate('/custom-prep'); setPrepOpen(false) }}>＋ Create / manage prep</button>
              </div>}
            </div>
            <button onClick={() => navigate('/gate-mountain')} style={navBtn('/gate-mountain')}>GATE Mountain 🏔️</button>
          </nav>

          {/* Spacer */}
          <div style={{ flex: 1 }} />

          {/* User and settings */}
          <span className="planner-user-name" style={{ ...fredoka, fontSize: 15, color: 'var(--text-muted)', marginRight: 8 }}>
            Hey, {username}!
          </span>
          <div className="planner-settings" ref={settingsRef}>
            <button
              className="planner-settings-trigger"
              type="button"
              aria-label="Settings"
              aria-haspopup="dialog"
              aria-expanded={settingsOpen}
              title="Settings"
              onClick={() => setSettingsOpen(open => !open)}
            >⚙</button>
            {settingsOpen && <div className="planner-settings-menu" role="dialog" aria-label="Settings">
              <h2 className="planner-settings-heading">Settings</h2>
              <span className="planner-settings-label">Appearance</span>
              <div className="planner-theme-options">
                <button type="button" className="planner-theme-option" aria-pressed={theme === 'light'} onClick={() => setTheme('light')}>☀ Light</button>
                <button type="button" className="planner-theme-option" aria-pressed={theme === 'dark'} onClick={() => setTheme('dark')}>☾ Dark</button>
              </div>
              <button type="button" className="planner-settings-logout" onClick={handleLogout}>Logout</button>
            </div>}
          </div>
        </div>
      </div>

      {/* Page content */}
      <div className="planner-content" style={{ maxWidth: 1100, margin: '0 auto', padding: '2rem' }}>
        {children}
      </div>
    </div>
  )
}
