import { supabase } from './supabase'

export async function saveTaskDone(userId, id, done) {
  const { data, error } = await supabase.from('tasks')
    .update({ done }).eq('user_id', userId).eq('id', id).select().single()
  if (error) throw error
  if (!data) throw new Error('Task could not be updated.')
  window.dispatchEvent(new CustomEvent('planner-task-updated', { detail: data }))
  return data
}
