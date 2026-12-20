import { supabase } from './supabase'

export async function loadTaskSuggestions(userId) {
  const tasks = []
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabase.from('tasks')
      .select('id, text, done, created_at').eq('user_id', userId)
      .order('created_at', { ascending: false }).order('id', { ascending: false })
      .range(offset, offset + 999)
    if (error) throw error
    tasks.push(...data)
    if (data.length < 1000) return tasks
  }
}
