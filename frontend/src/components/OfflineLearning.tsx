import { useEffect, useState } from 'react'
import { useLanguage } from '../lib/language'
import { Button } from './ui/basic'

export function ConnectivityNotice() {
  const { t } = useLanguage()
  const [offline, setOffline] = useState(!navigator.onLine)

  useEffect(() => {
    const update = () => setOffline(!navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])

  return offline && <p role="status" className="container-page py-2 text-sm">
    {t('You are offline')} · <a className="underline" href="/offline-lessons.html">{t('Offline lessons')}</a>
  </p>
}

export function SaveLessonPack() {
  const { t } = useLanguage()
  const [status, setStatus] = useState('')
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return null
  async function save() {
    try {
      setStatus('Saving public lessons…')
      const registration = await navigator.serviceWorker.register('/sw.js')
      if (!registration.active) await navigator.serviceWorker.ready
      const response = await fetch('/api/lessons', { credentials: 'omit' })
      if (!response.ok || !response.headers.get('content-type')?.includes('application/json')) throw new Error('No lesson pack')
      const cached = await caches.match('/api/lessons', { cacheName: 'pp-public-lessons-v1' })
      if (!cached) {
        const cache = await caches.open('pp-public-lessons-v1')
        await cache.put('/api/lessons', response)
      }
      setStatus('Public lessons are ready on this device.')
    } catch {
      setStatus('The lesson pack could not be saved. Try again when connected.')
    }
  }
  return <div className="my-4 flex flex-wrap items-center gap-3">
    <Button variant="outline" onClick={() => void save()}>Save public lessons offline</Button>
    <a className="inline-flex min-h-11 items-center underline" href="/offline-lessons.html">{t('Offline lessons')}</a>
    <span role="status" className="text-sm">{status}</span>
  </div>
}

const STUDIO_CACHE = 'pp-public-studio-v1'

export function SaveStudioPack() {
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  if (!import.meta.env.PROD || !('serviceWorker' in navigator) || !('caches' in window)) return null

  async function save() {
    setBusy(true)
    setStatus('Saving illustrated projects and drawing tools…')
    try {
      const registration = await navigator.serviceWorker.register('/sw.js')
      if (!registration.active) await navigator.serviceWorker.ready
      const response = await fetch('/api/guided-projects/offline-assets', { credentials: 'omit', cache: 'no-store' })
      if (!response.ok) throw new Error('No offline studio')
      const { assets } = await response.json() as { assets: string[] }
      if (assets.some((path) => path !== '/favicon.svg' && !/^\/assets\/[a-zA-Z0-9_.-]+\.(js|css)$/.test(path))) throw new Error('Invalid offline asset')
      const cache = await caches.open(STUDIO_CACHE)
      await cache.addAll([...assets, '/api/guided-projects', '/interactive-studio'].map((path) => new Request(path, { credentials: 'omit', cache: 'reload' })))
      setStatus('Public Studio is ready for offline guest practice on this device.')
    } catch {
      setStatus('The Studio could not be saved. Try again when connected.')
    } finally { setBusy(false) }
  }

  return <div className="mt-3 flex flex-wrap items-center gap-3">
    <Button variant="outline" disabled={busy} onClick={() => void save()}>Save public Studio offline</Button>
    <span className="text-sm" role="status">{status}</span>
  </div>
}
