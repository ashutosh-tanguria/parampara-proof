import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ProductAccount, ProductData, ProductPage } from '../components/ProductUI'
import { Button } from '../components/ui/basic'
import { useApi } from '../lib/hooks'
import { useAuth } from '../lib/auth'
import { useLanguage } from '../lib/language'
import { displayStatus, field, panel, useProductAction } from '../lib/product'

type Review = { id: number; scope: string; display_name: string; status: string; evidence: string; rationale: string }
type Report = { id: number; resource_type: string; resource_id: string; category: string; detail: string; status: string; rationale: string }
type Operations = {
  roles: string[]; reviews?: Review[]; reports?: Report[]; metrics?: Record<string, number | null>; provider?: Record<string, string>
  deletion_requests?: { user_id: number; requested_at: string; display_name: string }[]
  audit?: { id: number; activity: string; created_at: string; subject: string; reason: string }[]
  knowledge?: { id: string; title: string; status: string }[]
  orders?: { id: string; state: string; mode: string; created_at: string }[]
}
const transitions: Record<string, string[]> = {
  submitted: ['under_review', 'more_information_required', 'approved', 'rejected'],
  under_review: ['more_information_required', 'approved', 'rejected'],
  approved: ['suspended', 'expired'], suspended: ['under_review', 'expired'], expired: ['under_review'],
  rejected: ['under_review'], more_information_required: ['under_review'],
}

function Decision({ path, outcomes, reload }: { path: string; outcomes: string[]; reload: () => void }) {
  const action = useProductAction(reload)
  return <form className="mt-3 space-y-2" onSubmit={(event) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    void action.send(path, 'PATCH', Object.fromEntries(data), 'Decision recorded.')
  }}>
    <label>Decision<select name="status" className={field}>
      {outcomes.map((status) => <option key={status} value={status}>{displayStatus(status)}</option>)}
    </select></label>
    <label>Decision rationale<textarea name="reason" className={field} minLength={5} maxLength={1200} required /></label>
    <Button type="submit" disabled={action.pending}>Record decision</Button>
    <p role="status">{action.notice}</p>
  </form>
}

type ManagedUser = { id: number; display_name: string; username: string; role: string; suspended_at: string | null; privileged: boolean }

function AccountDirectory() {
  const [search, setSearch] = useState('')
  const directory = useApi<{ users: ManagedUser[] }>(`/api/trust/operations/users?q=${encodeURIComponent(search)}`)
  return <details className={panel}>
    <summary className="min-h-11 cursor-pointer py-2 text-xl font-semibold">Manage accounts</summary>
    <form className="my-3 flex flex-wrap items-end gap-3" onSubmit={(event) => {
      event.preventDefault()
      setSearch(String(new FormData(event.currentTarget).get('q')))
    }}>
      <label>Search by name or email<input className={field} name="q" maxLength={120} /></label>
      <Button type="submit">Search accounts</Button>
    </form>
    <ProductData result={directory}>{({ users }) => users.length ? users.map((item) => <details key={item.id} className="border-t border-ochre">
      <summary className="min-h-11 cursor-pointer break-words py-2">{item.display_name} · {item.role} · {item.suspended_at ? 'Suspended' : 'Active'}</summary>
      <p className="break-words">{item.username}</p>
      {!item.privileged && <Decision path={`/api/trust/operations/users/${item.id}`} outcomes={[item.suspended_at ? 'active' : 'suspended']} reload={directory.reload} />}
    </details>) : <p>No matching accounts.</p>}</ProductData>
  </details>
}

export default function OperationsPage() {
  const { user } = useAuth()
  const { t } = useLanguage()
  const [offset, setOffset] = useState(0)
  const response = useApi<Operations>(user ? `/api/trust/operations?account=${user.id}&offset=${offset}` : null)
  return <ProductPage title={t('Operations')}>
    <ProductAccount><ProductData result={response}>{(data) => <>
      <p>Access · {data.roles.join(', ')}</p>
      {data.metrics && <section>
        <h2 className="mb-3 text-2xl font-semibold">Activity</h2>
        <dl className="grid gap-3 sm:grid-cols-3 lg:grid-cols-4">{Object.entries(data.metrics).map(([label, value]) =>
          <div className={panel} key={label}><dt className="capitalize text-muted">{displayStatus(label)}</dt><dd className="text-xl font-semibold">{value ?? 'Unavailable'}</dd></div>)}</dl>
      </section>}
      {data.provider && <p>Provider configuration · {Object.entries(data.provider).map(([key, value]) => `${key}: ${displayStatus(value)}`).join(' · ')}</p>}
      {data.roles.includes('administrator') && <AccountDirectory />}
      {data.reviews && <section className={panel}>
        <h2 className="text-2xl font-semibold">Artisan, seller and provenance reviews</h2>
        {data.reviews.length ? data.reviews.map((item) => <details key={item.id} className="mt-2 border-t border-ochre">
          <summary className="min-h-11 cursor-pointer py-2">{item.display_name} · {item.scope} · {displayStatus(item.status)}</summary>
          <p className="whitespace-pre-line break-words">{item.evidence}</p>
          {item.rationale && <p className="mt-2">Latest decision · {item.rationale}</p>}
          <Decision path={`/api/trust/operations/reviews/${item.id}`} outcomes={transitions[item.status] ?? []} reload={response.reload} />
        </details>) : <p>No applications in this view.</p>}
      </section>}
      {data.reports && <section className={panel}>
        <h2 className="text-2xl font-semibold">Community and commerce reports</h2>
        {data.reports.length ? data.reports.map((item) => <details key={item.id} className="mt-2 border-t border-ochre">
          <summary className="min-h-11 cursor-pointer py-2">#{item.id} · {item.category} · {item.status}</summary>
          <p>{item.resource_type} · {item.resource_id}</p>
          <p className="whitespace-pre-line break-words">{item.detail}</p>
          {item.rationale && <p className="mt-2">Latest decision · {item.rationale}</p>}
          <Decision path={`/api/trust/operations/reports/${item.id}`} outcomes={['dismissed', 'hidden', 'restored']} reload={response.reload} />
        </details>) : <p>No reports in this view.</p>}
      </section>}
      {data.orders && <section className={panel}><h2 className="text-2xl font-semibold">Test orders and refunds</h2>
        {data.orders.length ? <ul className="mt-3 space-y-2">{data.orders.map((item) => <li key={item.id}>{item.id.slice(0, 8)} · {displayStatus(item.state)} · {displayStatus(item.mode)} · {item.created_at} UTC</li>)}</ul> : <p>No test orders in this view.</p>}
      </section>}
      {data.deletion_requests && <section className={panel}>
        <h2 className="text-2xl font-semibold">Account deletion requests</h2>
        {data.deletion_requests.length ? <ul className="mt-3 space-y-2">{data.deletion_requests.map((item) =>
          <li key={item.user_id}>{item.display_name} · Account {item.user_id} · {item.requested_at} UTC</li>)}</ul>
          : <p>No requests in this view.</p>}
      </section>}
      {data.audit && <details className={panel}><summary className="min-h-11 cursor-pointer py-2 text-xl font-semibold">Audit events</summary>
        <ul className="space-y-2">{data.audit.map((item) => <li key={item.id}>{item.created_at} UTC · {displayStatus(item.activity)} · {item.subject} {item.reason}</li>)}</ul>
      </details>}
      {data.knowledge && <details className={panel}><summary className="min-h-11 cursor-pointer py-2 text-xl font-semibold">Knowledge inventory</summary>
        <ul className="space-y-2">{data.knowledge.map((item) => <li key={item.id}>{item.title} · {displayStatus(item.status)}</li>)}</ul>
        <Link className="inline-flex min-h-11 items-center underline" to="/research">Open research workspace</Link>
      </details>}
      <nav className="flex gap-2" aria-label="Operations results pages">
        <Button variant="outline" onClick={() => setOffset(Math.max(0, offset - 60))} disabled={!offset}>Previous page</Button>
        <Button variant="outline" onClick={() => setOffset(offset + 60)} disabled={Math.max(data.reviews?.length ?? 0, data.reports?.length ?? 0, data.audit?.length ?? 0, data.orders?.length ?? 0) < 60}>Next page</Button>
      </nav>
    </>}</ProductData></ProductAccount>
  </ProductPage>
}
