import { createContext, useContext, useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { loadUserProgress, saveUserProgress } from '../lib/userProgress'
import './TaskCategories.css'

const CategoryContext = createContext(null)
const CATEGORY_KEY = 'task-categories-v1'
const ASSIGNMENT_PREFIX = 'task-category-v1:'
const PALETTE = ['#a079ff', '#38bdf8', '#39d99b', '#f5b942', '#f477a8', '#54c7c4']

export function TaskCategoryProvider({ userId, children }) {
  const [categories, setCategories] = useState([])
  const [assignments, setAssignments] = useState({})
  const [ready, setReady] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    async function load() {
      try {
        const saved = await loadUserProgress(userId, CATEGORY_KEY)
        const map = {}
        for (let offset = 0; ; offset += 1000) {
          const { data, error } = await supabase.from('user_progress')
            .select('progress_key, progress_data').eq('user_id', userId)
            .like('progress_key', `${ASSIGNMENT_PREFIX}%`).order('progress_key')
            .range(offset, offset + 999)
          if (error) throw error
          for (const row of data) map[row.progress_key.slice(ASSIGNMENT_PREFIX.length)] = row.progress_data.categoryId
          if (data.length < 1000) break
        }
        if (!cancelled) {
          setCategories(Array.isArray(saved.categories) ? saved.categories : [])
          setAssignments(map)
          setReady(true)
        }
      } catch (failure) {
        if (!cancelled) setError(failure.message || 'Could not load task categories.')
      }
    }
    load()
    return () => { cancelled = true }
  }, [userId])

  async function changeCategories(next) {
    setSaving(true)
    setError('')
    try {
      await saveUserProgress(userId, CATEGORY_KEY, { categories: next })
      setCategories(next)
      return true
    } catch (failure) {
      setError(failure.message || 'Could not save categories.')
      return false
    } finally { setSaving(false) }
  }

  async function createCategory(name, color) {
    const trimmed = name.trim()
    if (!trimmed || !ready || saving) return false
    if (categories.some(item => item.name.toLowerCase() === trimmed.toLowerCase())) {
      setError('A category with that name already exists.')
      return false
    }
    return changeCategories([...categories, { id: crypto.randomUUID(), name: trimmed, color: color || PALETTE[categories.length % PALETTE.length] }])
  }

  async function deleteCategory(id) {
    if (!ready || saving) return false
    return changeCategories(categories.filter(item => item.id !== id))
  }

  async function assign(taskId, categoryId) {
    setError('')
    try {
      await saveUserProgress(userId, `${ASSIGNMENT_PREFIX}${taskId}`, { categoryId: categoryId || null })
      setAssignments(prev => ({ ...prev, [taskId]: categoryId || null }))
      return true
    } catch (failure) {
      setError(failure.message || 'Could not save the task category.')
      return false
    }
  }

  function categoryFor(taskId) {
    return categories.find(item => item.id === assignments[taskId]) || null
  }

  return <CategoryContext.Provider value={{ categories, categoryFor, createCategory, deleteCategory, assign, ready, saving, error }}>
    {children}
    {error && <div className="category-error" role="alert">{error} <button type="button" onClick={() => setError('')} aria-label="Dismiss category message">×</button></div>}
  </CategoryContext.Provider>
}

export function useTaskCategories() { return useContext(CategoryContext) }

export function CategoryDot({ taskId }) {
  const { categories, categoryFor, assign, ready } = useTaskCategories()
  const category = categoryFor(taskId)
  return <span className="category-dot-select" title={category?.name || 'No category'}>
    <i style={{ background: category?.color || 'transparent' }} />
    <select aria-label="Task category" value={category?.id || ''} disabled={!ready}
      onChange={event => assign(taskId, event.target.value)}>
      <option value="">No category</option>
      {categories.map(item => <option key={item.id} value={item.id}>{item.name}</option>)}
    </select>
  </span>
}

export function CategoryChips({ selected, onSelect }) {
  const { categories, createCategory, deleteCategory, ready, saving } = useTaskCategories()
  const [editing, setEditing] = useState(false)
  const [name, setName] = useState('')
  const [color, setColor] = useState(PALETTE[0])
  const [confirmDelete, setConfirmDelete] = useState(null)
  async function create(event) {
    event.preventDefault()
    if (await createCategory(name, color)) { setName(''); setEditing(false) }
  }
  async function remove() {
    if (await deleteCategory(confirmDelete)) {
      if (selected === confirmDelete) onSelect('')
      setConfirmDelete(null)
    }
  }
  return <div className="category-controls">
    <div className="category-chips" aria-label="Filter tasks by category">
      <button type="button" aria-pressed={!selected} onClick={() => onSelect('')}>All</button>
      {categories.map(item => <button key={item.id} type="button" aria-pressed={selected === item.id}
        style={{ '--category-color': item.color }} onClick={() => onSelect(item.id)}>{item.name}</button>)}
      <button type="button" className="category-new" disabled={!ready} onClick={() => setEditing(!editing)}>+ New category</button>
    </div>
    {editing && <form className="category-editor" onSubmit={create}>
      <input autoFocus value={name} maxLength={40} onChange={event => setName(event.target.value)} placeholder="Category name" aria-label="Category name" />
      <div className="category-colors" aria-label="Category color">{PALETTE.map(option => <button key={option} type="button"
        aria-label={`Color ${option}`} aria-pressed={color === option} style={{ background: option }} onClick={() => setColor(option)} />)}</div>
      <button type="submit" disabled={!name.trim() || saving}>Create</button>
      <button type="button" onClick={() => setEditing(false)}>Cancel</button>
    </form>}
    {selected && !confirmDelete && <button type="button" className="category-delete" onClick={() => setConfirmDelete(selected)}>Delete category</button>}
    {confirmDelete && <div className="category-confirm">
      <span>Delete this category? Its tasks will remain.</span>
      <button type="button" disabled={saving} onClick={remove}>Delete</button>
      <button type="button" onClick={() => setConfirmDelete(null)}>Cancel</button>
    </div>}
  </div>
}
