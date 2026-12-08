import { Link } from 'react-router-dom'
import { Arts, ProductAccount, ProductData, ProductPage } from '../components/ProductUI'
import { Button } from '../components/ui/basic'
import { useAuth } from '../lib/auth'
import { useApi } from '../lib/hooks'
import { displayStatus, field, panel, useProductAction } from '../lib/product'

export interface RecordView {
  id: string; kind: string; subject?: string; created_at: string; status: string
  limitations: string; review?: string; public?: boolean; summary?: Record<string, string | string[]>
}
export function RecordDetails({ item }: { item: RecordView }) {
  return <>
    <p className="mt-1 text-sm">{item.created_at} UTC · {item.status}{item.review && ` · Review ${displayStatus(item.review)}`}</p>
    <p className="my-2 break-all text-sm">Record ID {item.id}</p>
    <p>{item.limitations}</p>
    {item.summary && <dl className="mt-3 grid gap-2">{Object.entries(item.summary).filter(([, value]) => value).map(([key, value]) =>
      <div key={key}><dt className="font-semibold capitalize">{displayStatus(key)}</dt><dd>{Array.isArray(value) ? value.join(', ') : value}</dd></div>)}</dl>}
  </>
}
export default function RecordsPage() {
  const { user } = useAuth()
  const data = useApi<{ records: RecordView[] }>(user ? `/api/trust/records?account=${user.id}` : null)
  const action = useProductAction(data.reload)
  return <ProductPage title="My records">
    <ProductAccount>
      <div className="no-print grid gap-4 md:grid-cols-2">
        <form className={panel + ' space-y-3'} onSubmit={(event) => {
          event.preventDefault()
          void action.send(`/api/trust/course/${new FormData(event.currentTarget).get('tradition')}`, 'POST', undefined, 'Course record saved.')
        }}>
          <h2 className="text-xl font-semibold">Course completion</h2>
          <p>Complete all lessons in a tradition to issue a participation record.</p>
          <label>Tradition<select name="tradition" className={field}><Arts /></select></label>
          <Button type="submit" disabled={action.pending}>Create course record</Button>
          <p><Link className="underline" to="/workshops">Find workshop participation records under Bookings</Link></p>
        </form>
        {user?.role === 'craftsperson' && <form className={panel + ' space-y-3'} onSubmit={(event) => {
          event.preventDefault()
          void action.send('/api/trust/declarations', 'POST', Object.fromEntries(new FormData(event.currentTarget)), 'Private declaration saved.')
        }}>
          <h2 className="text-xl font-semibold">Maker declaration</h2>
          <label>Artwork title<input className={field} name="title" required minLength={3} maxLength={100} /></label>
          <label>Tradition<select className={field} name="art_form"><Arts /></select></label>
          <div className="grid gap-2 sm:grid-cols-2">
            <label>Materials<input className={field} name="materials" maxLength={300} /></label>
            <label>Technique<input className={field} name="technique" maxLength={300} /></label>
            <label>Creation location<input className={field} name="location" maxLength={120} /></label>
            <label>Creation date or period<input className={field} name="creation_date" maxLength={30} /></label>
          </div>
          <label>Ownership or licence<textarea className={field} name="rights" required minLength={3} maxLength={300} /></label>
          <Button type="submit" disabled={action.pending}>Create declaration</Button>
        </form>}
      </div>
      <p role="status">{action.notice}</p>
      <ProductData result={data}>{({ records }) => records.length ? <ul className="grid gap-3 lg:grid-cols-2">
        {records.map((item) => <li key={item.id} className={panel}>
          <h2 className="text-xl font-semibold capitalize">{displayStatus(item.kind)}</h2>
          <RecordDetails item={item} />
          {item.status === 'active' && <div className="no-print my-3 flex flex-wrap gap-2">
            <Button variant="outline" disabled={action.pending} onClick={() => void action.send(`/api/trust/records/${item.id}/${item.public ? 'unpublish' : 'publish'}`, 'PATCH')}>{item.public ? 'Remove public verification' : 'Enable public verification'}</Button>
            {item.public && <Link className="inline-flex min-h-11 items-center underline" to={`/verify/${item.id}`}>Verification record</Link>}
            <Button variant="outline" onClick={() => window.print()}>Print records</Button>
            <Button variant="ghost" disabled={action.pending} onClick={() => {
              if (window.confirm('Revoke this record?')) void action.send(`/api/trust/records/${item.id}/revoke`, 'PATCH')
            }}>Revoke</Button>
          </div>}
          {item.kind === 'maker_declaration' && item.status === 'active' && !['submitted','under_review','approved','suspended'].includes(item.review ?? '') && <details className="no-print">
            <summary className="min-h-11 cursor-pointer py-2">Submit documentary evidence</summary>
            <form className="space-y-2" onSubmit={(event) => {
              event.preventDefault()
              void action.send(`/api/trust/records/${item.id}/submit`, 'POST', { evidence: new FormData(event.currentTarget).get('evidence') })
            }}>
              <label>Private evidence and supporting links<textarea className={field} name="evidence" required minLength={15} maxLength={3000} /></label>
              <Button type="submit" disabled={action.pending}>Request review</Button>
            </form>
          </details>}
        </li>)}
      </ul> : <p>Your portfolio records will appear here.</p>}</ProductData>
    </ProductAccount>
  </ProductPage>
}
