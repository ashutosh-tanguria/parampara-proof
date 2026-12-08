import { useRef, useState } from 'react'
import { useAuth } from './auth'
import { useApi } from './hooks'
import { apiFetch } from './api'
import { readJSON, writeJSON } from './storage'
import { jsonInit } from './upload'

type Entry = { saved?: boolean; completed?: boolean; practised?: boolean; viewed_at?: string }
type Progress = Record<string, Entry>
type Change = Omit<Entry, 'viewed_at'> & { viewed?: boolean }
const STORAGE = 'pp_guest_learning'
const ENDPOINT = '/api/learning-progress'

export const FIRST_LESSON: Record<string, string> = {
  warli: 'l-1', madhubani: 'madhubani-border', gond: 'gond-patterns',
  pattachitra: 'pattachitra-lines', kalamkari: 'kalamkari-pattern', pottery: 'pottery-pinch',
}

export function useLearning() {
  const { user, loading: authLoading } = useAuth()
  const account = useApi<Progress>(user ? `${ENDPOINT}?account=${user.id}` : null)
  const [guest, setGuest] = useState(() => readJSON<Progress>(STORAGE, {}))
  const [saving, setSaving] = useState(false)
  const [problem, setProblem] = useState('')
  const queued = useRef(Promise.resolve())
  const active = useRef(0)
  const progress = authLoading ? {} : user ? (account.data ?? {}) : guest
  const ready = !authLoading && (!user || !account.loading && !account.error)

  const update = (id: string, { viewed, ...flags }: Change): Promise<void> => {
    if (!ready && !viewed) return Promise.resolve()
    if (!user) {
      const latest = readJSON<Progress>(STORAGE, {})
      const next = { ...latest, [id]: { ...latest[id], ...flags, ...(viewed ? { viewed_at: new Date().toISOString() } : {}) } }
      if (!writeJSON(STORAGE, next)) setProblem('This browser could not keep progress after you close the page.')
      setGuest(next)
      return Promise.resolve()
    }
    active.current += 1
    setSaving(true)
    setProblem('')
    const work = queued.current.then(async () => {
      try {
        await apiFetch(`${ENDPOINT}/${encodeURIComponent(id)}`, jsonInit('POST', { ...flags, viewed, account_id: user.id }))
        account.reload()
      } catch {
        setProblem('Progress could not be saved. Try again when your connection returns.')
      } finally {
        active.current -= 1
        if (!active.current) setSaving(false)
      }
    })
    queued.current = work
    return work
  }

  return { progress, update, saving: saving || !ready, authLoading, problem: problem || account.error?.message, retry: account.reload }
}
