import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ProductAccount, ProductData, ProductPage } from '../components/ProductUI'
import { Button } from '../components/ui/basic'
import { useAuth } from '../lib/auth'
import { useApi } from '../lib/hooks'
import { panel, useProductAction } from '../lib/product'

const categories = { learning: 'Learning and classes', messages: 'Private messages', commerce: 'Orders', trust: 'Trust and verification' }
type Feed = {
  notifications: { id: number; category: keyof typeof categories; message: string; href: string; read_at: string | null }[]
  preferences: Partial<Record<keyof typeof categories, boolean>>; unread: number
}

export default function ActivityPage() {
  const { user } = useAuth()
  const [before, setBefore] = useState<number | null>(null)
  const result = useApi<Feed>(user ? `/api/activity?account=${user.id}${before ? `&before=${before}` : ''}` : null)
  const action = useProductAction(result.reload)
  return <ProductPage title="Notifications">
    <ProductAccount><ProductData result={result}>{({ notifications, preferences, unread }) => <>
      <p>{unread} unread</p>
      <ul className="space-y-2">
        {notifications.map((item) => <li className={`${panel} flex flex-wrap items-center justify-between gap-2`} key={item.id}>
          <div><p className="text-sm text-muted">{categories[item.category]}{item.read_at ? '' : ' · Unread'}</p>
            <Link className="editorial-link" to={item.href}>{item.message}</Link></div>
          {!item.read_at && <Button variant="outline" disabled={action.pending} onClick={() => void action.send(`/api/activity/${item.id}/read`, 'PATCH')}>Mark as read</Button>}
        </li>)}
      </ul>
      {notifications.length === 0 && <p>No notifications in this view.</p>}
      <div className="flex flex-wrap gap-2">
        {before && <Button variant="outline" onClick={() => setBefore(null)}>Newest notifications</Button>}
        {notifications.length === 50 && <Button variant="outline" onClick={() => setBefore(notifications[49].id)}>Older notifications</Button>}
      </div>
      <fieldset className={panel}>
        <legend className="px-2 text-xl font-semibold text-forest">In-app preferences</legend>
        {Object.entries(categories).map(([key, label]) => <label className="flex min-h-11 items-center gap-2" key={key}>
          <input type="checkbox" disabled={action.pending} checked={preferences[key as keyof typeof categories] !== false}
            onChange={(event) => void action.send(`/api/activity/preferences/${key}`, 'PUT', { enabled: event.target.checked })} />{label}
        </label>)}
      </fieldset>
      <p role="status">{action.notice}</p>
    </>}</ProductData></ProductAccount>
  </ProductPage>
}
