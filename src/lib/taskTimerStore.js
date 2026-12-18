import { supabase } from './supabase'

const PREFIX = 'task_time_v1:'
const keyFor = id => `${PREFIX}${id}`

// Each session has its own row in the existing user_progress table.
export async function loadTimerSessions(userId) {
  const sessions = []
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabase.from('user_progress')
      .select('progress_data').eq('user_id', userId)
      .like('progress_key', `${PREFIX}%`).order('progress_key')
      .range(offset, offset + 999)
    if (error) throw error
    sessions.push(...data.map(row => row.progress_data).filter(Boolean))
    if (data.length < 1000) return sessions
  }
}

export async function insertTimerSession(userId, session) {
  const { error } = await supabase.from('user_progress').insert({
    user_id: userId, progress_key: keyFor(session.id), progress_data: session,
    updated_at: new Date().toISOString(),
  })
  if (error) throw error
  return session
}

export async function updateTimerSession(userId, session) {
  const { error } = await supabase.from('user_progress').update({
    progress_data: session, updated_at: new Date().toISOString(),
  }).eq('user_id', userId).eq('progress_key', keyFor(session.id)).select('progress_key').single()
  if (error) throw error
  return session
}
