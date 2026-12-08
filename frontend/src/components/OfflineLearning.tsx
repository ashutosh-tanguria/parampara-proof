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
