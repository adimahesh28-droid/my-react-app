import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { loadUserProgress, saveUserProgress } from '../lib/userProgress'
import { extractPdfText, structureSyllabus } from '../lib/syllabusPdf'

const STORAGE_KEY = 'custom_exam_preps'

export default function CustomPrep({ session }) {
  const navigate = useNavigate()
  const { examId } = useParams()
  const [exams, setExams] = useState([])
  const [draft, setDraft] = useState(null)
  const [examName, setExamName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')

  useEffect(() => {
    loadUserProgress(session.user.id, STORAGE_KEY)
      .then(data => setExams(Array.isArray(data.exams) ? data.exams : []))
      .catch(err => setError(err.message || 'Could not load your custom prep sections.'))
  }, [session.user.id])

  async function handlePdf(file) {
    setError('')
    setNotice('')
    if (!file) return
    setBusy(true)
    try {
      const text = await extractPdfText(file)
      const sections = structureSyllabus(text)
      const courseTitle = /course\s+title\s+(.{2,100}?)(?=\s+course\s+outcomes?|\s+syllabus\s*:|$)/i.exec(text)?.[1]?.trim()
      setExamName(courseTitle || file.name.replace(/\.pdf$/i, '').replace(/[_-]+/g, ' '))
      setDraft(sections.map((section, index) => ({
        id: `section-${index}-${Date.now()}`,
        name: section.name,
        topics: section.topics.map((name, topicIndex) => ({ id: `topic-${index}-${topicIndex}-${Date.now()}`, name, done: false })),
      })))
    } catch (err) {
      setError(err.message || 'Could not read this PDF.')
    } finally {
      setBusy(false)
    }
  }

  function editSection(sectionId, changes) {
    setDraft(current => current.map(section => section.id === sectionId ? { ...section, ...changes } : section))
  }

  function editTopic(sectionId, topicId, name) {
    setDraft(current => current.map(section => section.id === sectionId ? {
      ...section,
      topics: section.topics.map(topic => topic.id === topicId ? { ...topic, name } : topic),
    } : section))
  }

  async function saveExam() {
    const name = examName.trim()
    const sections = (draft || []).map(section => ({
      ...section,
      name: section.name.trim(),
      topics: section.topics.filter(topic => topic.name.trim()).map(topic => ({ ...topic, name: topic.name.trim() })),
    })).filter(section => section.name && section.topics.length)
    if (!name || !sections.length) {
      setError('Add an exam name and at least one section with a topic.')
      return
    }
    const created = { id: `exam-${Date.now()}`, name, sections }
    const next = [created, ...exams]
    try {
      await saveUserProgress(session.user.id, STORAGE_KEY, { exams: next })
      setExams(next)
      setDraft(null)
      setExamName('')
      setError('')
      setNotice(`${name} prep is ready.`)
      window.dispatchEvent(new Event('custom-preps-updated'))
      navigate(`/custom-prep/${created.id}`)
    } catch (err) {
      setError(err.message || 'Could not save your prep section.')
    }
  }

  async function toggleTopic(examId, sectionId, topicId) {
    const next = exams.map(exam => exam.id !== examId ? exam : {
      ...exam,
      sections: exam.sections.map(section => section.id !== sectionId ? section : {
        ...section,
        topics: section.topics.map(topic => topic.id === topicId ? { ...topic, done: !topic.done } : topic),
      }),
    })
    setExams(next)
    try {
      await saveUserProgress(session.user.id, STORAGE_KEY, { exams: next })
    } catch (err) {
      setError(err.message || 'Could not save topic progress.')
    }
  }

  async function removeExam(examId) {
    const next = exams.filter(exam => exam.id !== examId)
    try {
      await saveUserProgress(session.user.id, STORAGE_KEY, { exams: next })
      setExams(next)
      setNotice('Prep section removed.')
      window.dispatchEvent(new Event('custom-preps-updated'))
    } catch (err) {
      setError(err.message || 'Could not remove this prep section.')
    }
  }

  const selectedExam = exams.find(exam => exam.id === examId)
  const selectedTotal = selectedExam?.sections.reduce((sum, section) => sum + section.topics.length, 0) || 0
  const selectedDone = selectedExam?.sections.reduce((sum, section) => sum + section.topics.filter(topic => topic.done).length, 0) || 0
  const selectedPct = selectedTotal ? Math.round(selectedDone / selectedTotal * 100) : 0
  async function toggleSelectedTopic(sectionId, topicId) {
    if (selectedExam) await toggleTopic(selectedExam.id, sectionId, topicId)
  }

  return (
    <main className="custom-prep-page">
      <header className="custom-prep-heading">
        <div>
          <p className="custom-prep-eyebrow">YOUR EXAM TRACKERS</p>
          <h1>{selectedExam ? `${selectedExam.name} 🎯` : 'Custom Prep 🎯'}</h1>
          <p>{selectedExam ? 'Your syllabus tracker. Check off topics as you complete them.' : 'Upload a syllabus PDF to create a personal prep tracker.'}</p>
        </div>
        {selectedExam && <button className="custom-prep-secondary" type="button" onClick={() => navigate('/custom-prep')}>← All prep sections</button>}
      </header>

      {error && <div className="custom-prep-message is-error" role="alert">{error}</div>}
      {notice && <div className="custom-prep-message is-success" role="status">{notice}</div>}

      {!examId && <section className="custom-prep-panel">
        <h2>Create a prep section</h2>
        <p>Searchable PDFs work best. Your syllabus is processed in this browser and is not sent to an AI service.</p>
        <label className="custom-prep-upload">
          <input type="file" accept="application/pdf,.pdf" onChange={event => handlePdf(event.target.files?.[0])} disabled={busy} />
          <span>{busy ? 'Reading PDF…' : 'Choose syllabus PDF'}</span>
        </label>
        {draft && <div className="custom-prep-review">
          <label className="custom-prep-field">Exam name
            <input value={examName} onChange={event => setExamName(event.target.value)} placeholder="e.g. NEET 2027" />
          </label>
          <p className="custom-prep-review-note">Review the extracted outline. You can edit section and topic names before saving.</p>
          {draft.map(section => <div className="custom-prep-edit-section" key={section.id}>
            <input aria-label="Section name" value={section.name} onChange={event => editSection(section.id, { name: event.target.value })} />
            {section.topics.map(topic => <input className="custom-prep-edit-topic" key={topic.id} value={topic.name} onChange={event => editTopic(section.id, topic.id, event.target.value)} aria-label="Topic name" />)}
          </div>)}
          <div className="custom-prep-actions">
            <button type="button" className="custom-prep-secondary" onClick={() => setDraft(null)}>Cancel</button>
            <button type="button" className="custom-prep-primary" onClick={saveExam}>Save prep</button>
          </div>
        </div>}
      </section>}

      {!examId && <section className="custom-prep-list">
        <h2>Your prep sections</h2>
        {exams.length === 0 ? <div className="custom-prep-empty">Your uploaded exam syllabi will appear here.</div> : exams.map(exam => {
          const total = exam.sections.reduce((sum, section) => sum + section.topics.length, 0)
          const done = exam.sections.reduce((sum, section) => sum + section.topics.filter(topic => topic.done).length, 0)
          return <article className="custom-prep-exam" key={exam.id}>
            <div className="custom-prep-exam-header">
              <button type="button" className="custom-prep-exam-toggle" onClick={() => navigate(`/custom-prep/${exam.id}`)}>
                <span><strong>{exam.name} 🎯</strong><small>{done} of {total} topics complete</small></span><span aria-hidden="true">Open →</span>
              </button>
              <button type="button" className="custom-prep-remove" onClick={() => removeExam(exam.id)} aria-label={`Remove ${exam.name}`}>Remove</button>
            </div>
          </article>
        })}
      </section>}

      {examId && selectedExam && <>
        <section className="custom-prep-stats" aria-label="Prep progress">
          <article className="custom-prep-stat custom-prep-stat--total"><span>SYLLABUS TOPICS</span><strong>{selectedTotal}</strong><small>across all sections</small></article>
          <article className="custom-prep-stat custom-prep-stat--done"><span>COMPLETED</span><strong>{selectedDone}</strong><small>topics checked off</small></article>
          <article className="custom-prep-stat custom-prep-stat--progress"><span>OVERALL PROGRESS</span><strong>{selectedPct}%</strong><div className="custom-prep-overall-track"><i style={{ width: `${selectedPct}%` }} /></div></article>
        </section>
        <section className="custom-prep-tracker">
        {selectedExam.sections.map(section => {
          const sectionDone = section.topics.filter(topic => topic.done).length
          const sectionPct = section.topics.length ? Math.round(sectionDone / section.topics.length * 100) : 0
          return <section className="custom-prep-tracker-section" key={section.id}>
              <div className="custom-prep-section-heading"><h3>{section.name}</h3><span>{sectionDone}/{section.topics.length}</span></div>
              <div className="custom-prep-section-track"><i style={{ width: `${sectionPct}%` }} /></div>
              {section.topics.map(topic => <label className={`custom-prep-topic${topic.done ? ' is-done' : ''}`} key={topic.id}>
                <input type="checkbox" checked={Boolean(topic.done)} onChange={() => toggleSelectedTopic(section.id, topic.id)} />
                <span>{topic.name}</span>
              </label>)}
          </section>
        })}
        </section>
      </>}
      {examId && !selectedExam && <div className="custom-prep-empty">This prep section was not found. Return to Custom Prep to see your saved trackers.</div>}
    </main>
  )
}
