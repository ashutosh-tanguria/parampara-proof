import { Link } from 'react-router-dom'
import { Arts, Languages, ProductAccount, ProductData, ProductPage } from '../components/ProductUI'
import { Button } from '../components/ui/basic'
import { useAuth } from '../lib/auth'
import { useApi } from '../lib/hooks'
import { useLanguage } from '../lib/language'
import { arts, dateTime, displayStatus, field, panel, useProductAction } from '../lib/product'
import type { Workshop } from './WorkshopsPage'

type Profile = { language: string; specialties: string[]; background: string; teaching: string; portfolio_url: string; publication: boolean }
type Application = { id: number; scope: string; status: string; rationale: string }
type Studio = { profile: Profile | null; applications: Application[]; workshops: Workshop[] }

export default function ArtisanStudioPage() {
  const { user } = useAuth()
  const { t } = useLanguage()
  const studio = useApi<Studio>(user?.role === 'craftsperson' ? `/api/studio/me?account=${user.id}` : null)
  const action = useProductAction(studio.reload)
  return <ProductPage title={t('Artisan studio')}>
    <ProductAccount>{user?.role === 'craftsperson' ? <ProductData result={studio}>{({ profile, applications, workshops }) => <>
      <div className="flex flex-wrap gap-4 text-sm">
        <Link className="underline" to="/creator-studio">Creator Studio and courses</Link>
        <Link className="underline" to="/account">Edit display name, region and bio</Link>
        <Link className="underline" to="/workshops">Manage bookings</Link>
        <Link className="underline" to="/orders">Manage seller orders</Link>
        <Link className="underline" to="/records">Provenance records</Link>
        <Link className="underline" to="/messages">Learner messages</Link>
      </div>
      <p role="status">{action.notice}</p>
      <div className="grid items-start gap-4 lg:grid-cols-2">
        <form className={panel + ' space-y-3'} onSubmit={(event) => {
          event.preventDefault()
          const data = new FormData(event.currentTarget)
          void action.send('/api/studio/profile', 'PUT', { ...Object.fromEntries(data),
            specialties: data.getAll('specialties'), publication: data.get('publication') === 'on' }, 'Artisan profile saved.')
        }}>
          <h2 className="text-2xl font-semibold">Artisan profile</h2>
          <label>Preferred language<select className={field} name="language" defaultValue={profile?.language ?? 'en'}><Languages /></select></label>
          <fieldset className="grid grid-cols-2 gap-1">
            <legend>Specialties</legend>
            {arts.map((art) => <label className="flex min-h-11 items-center gap-2 capitalize" key={art}>
              <input type="checkbox" name="specialties" value={art} defaultChecked={profile?.specialties.includes(art) ?? art === user.art_form} />{art}
            </label>)}
          </fieldset>
          <label>Artistic background<textarea className={field} name="background" defaultValue={profile?.background} required minLength={10} maxLength={1500} /></label>
          <label>Teaching experience and preferences<textarea className={field} name="teaching" defaultValue={profile?.teaching} maxLength={1500} /></label>
          <label>Public portfolio link<input className={field} name="portfolio_url" type="url" defaultValue={profile?.portfolio_url} maxLength={500} /></label>
          <label className="flex min-h-11 items-center gap-2"><input type="checkbox" name="publication" defaultChecked={profile?.publication} /> Publish this profile after platform approval</label>
          <Button type="submit" disabled={action.pending}>Save artisan profile</Button>
        </form>
        <section className={panel + ' space-y-3'}>
          <h2 className="text-2xl font-semibold">Platform applications</h2>
          <p className="text-sm text-muted">Artisan publication, selling and research practitioner access require separate reviews.</p>
          {['artisan', 'seller'].map((scope) => {
            const current = applications.find((value) => value.scope === scope)
            const waiting = current && ['approved', 'submitted', 'under_review', 'suspended'].includes(current.status)
            return <details key={scope}><summary className="min-h-11 cursor-pointer py-2 capitalize">{scope} · {displayStatus(current?.status ?? 'unsubmitted')}</summary>
              {current?.rationale && <p className="mb-2">{current.rationale}</p>}
              {!waiting && <form className="space-y-2" onSubmit={(event) => {
                event.preventDefault()
                void action.send(`/api/studio/applications/${scope}`, 'POST', { evidence: new FormData(event.currentTarget).get('evidence') }, 'Application submitted.')
              }}>
                <label>Private evidence and supporting links<textarea className={field} name="evidence" required minLength={15} maxLength={3000} /></label>
                <Button type="submit" disabled={!profile || action.pending}>Submit {scope} application</Button>
              </form>}
            </details>
          })}
        </section>
      </div>
      <form className={panel + ' space-y-3'} onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        const starts = new Date(String(data.get('starts_at')))
        if (!Number.isFinite(starts.getTime())) return
        void action.send('/api/studio/workshops', 'POST', { ...Object.fromEntries(data),
          starts_at: starts.toISOString(), minutes: Number(data.get('minutes')), capacity: Number(data.get('capacity')),
          price_minor: Math.round(Number(data.get('price_minor')) * 100), publish: data.get('publish') === 'on',
        }, 'Session saved.')
      }}>
        <h2 className="text-2xl font-semibold">Create a teaching session</h2>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <label>Title<input className={field} name="title" required minLength={3} maxLength={90} /></label>
          <label>Type<select className={field} name="kind"><option value="workshop">Workshop</option><option value="mentorship">One-to-one mentorship</option></select></label>
          <label>Tradition<select className={field} name="art_form" defaultValue={user.art_form ?? undefined}><Arts /></select></label>
          <label>Level<select className={field} name="skill"><option value="all">All levels</option><option value="beginner">Beginner</option><option value="intermediate">Intermediate</option></select></label>
          <label>Language<select className={field} name="language"><Languages /></select></label>
          <label>Format<select className={field} name="format"><option value="online">Online</option><option value="in_person">In person</option></select></label>
          <label>Local start time<input className={field} name="starts_at" type="datetime-local" required /></label>
          <label>Duration (minutes)<input className={field} name="minutes" type="number" min={15} max={480} defaultValue={45} required /></label>
          <label>Capacity<input className={field} name="capacity" type="number" min={1} max={100} defaultValue={1} required /></label>
          <label>Price (₹)<input className={field} name="price_minor" type="number" step="0.01" min={0} defaultValue={0} required /></label>
          <label>Public location<input className={field} name="location" maxLength={200} /></label>
          <label>Private meeting link<input className={field} name="meeting_url" type="url" maxLength={500} /></label>
        </div>
        <label>Description<textarea className={field} name="description" minLength={8} maxLength={1000} required /></label>
        <div className="grid gap-3 sm:grid-cols-3">
          <label>Materials<textarea className={field} name="materials" maxLength={500} /></label>
          <label>Learning outcomes<textarea className={field} name="outcomes" maxLength={500} /></label>
          <label>Cancellation policy<textarea className={field} name="cancellation_policy" minLength={5} maxLength={500} required /></label>
        </div>
        <label className="flex min-h-11 items-center gap-2"><input type="checkbox" name="publish" /> Publish this session</label>
        <Button type="submit" disabled={action.pending}>Save session</Button>
      </form>
      <section className={panel}>
        <h2 className="mb-3 text-2xl font-semibold">Teaching schedule</h2>
        {workshops.length ? <ul className="space-y-3">{workshops.map((workshop) => <li key={workshop.id} className="flex flex-wrap items-center gap-3 border-b border-ochre pb-2">
          <span><strong>{workshop.title}</strong> · {dateTime(workshop.starts_at)} · {workshop.state}</span>
          {workshop.state === 'draft' && <Button variant="outline" disabled={action.pending} onClick={() => void action.send(`/api/studio/workshops/${workshop.id}`, 'PATCH', { state: 'published' })}>Publish session</Button>}
          {workshop.state !== 'cancelled' && new Date(workshop.starts_at).getTime() > Date.now() && <details>
            <summary className="min-h-11 cursor-pointer py-2">Reschedule</summary>
            <form className="space-y-2" onSubmit={(event) => {
              event.preventDefault()
              const value = new Date(String(new FormData(event.currentTarget).get('starts_at')))
              if (Number.isFinite(value.getTime())) void action.send(`/api/studio/workshops/${workshop.id}/schedule`, 'PATCH', { starts_at: value.toISOString() })
            }}>
              <label>New local start time<input type="datetime-local" name="starts_at" required className={field} /></label>
              <Button type="submit" disabled={action.pending}>Save new time</Button>
            </form>
          </details>}
          {workshop.state !== 'cancelled' && <Button variant="outline" disabled={action.pending} onClick={() => {
            if (window.confirm('Cancel this session and its confirmed bookings?')) void action.send(`/api/studio/workshops/${workshop.id}`, 'PATCH', { state: 'cancelled' })
          }}>Cancel session</Button>}
        </li>)}</ul> : <p>Your sessions will appear here.</p>}
      </section>
    </>}</ProductData> : <p>Use a craftsperson account to publish an artisan profile and create sessions.</p>}</ProductAccount>
  </ProductPage>
}
