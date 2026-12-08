import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { ReportContent } from '../components/ReportContent'
import { Arts, DomainOptions, Languages, ProductAccount, ProductData, ProductPage } from '../components/ProductUI'
import { MessageButton } from '../components/MessageButton'
import { Button } from '../components/ui/basic'
import { useAuth } from '../lib/auth'
import { useApi } from '../lib/hooks'
import { dateTime, displayStatus, field, languages, panel, rupees, useProductAction } from '../lib/product'
import { useLanguage } from '../lib/language'

export type Workshop = {
  id: number; artisan_id: number; title: string; kind: 'workshop' | 'mentorship'; art_form: string; description: string
  skill: string; language: keyof typeof languages; format: string; starts_at: string; minutes: number; capacity: number
  price_minor: number; materials: string; outcomes: string; cancellation_policy: string; location: string
  display_name: string; seats: number; state?: string
}
type Booking = {
  id: number; title: string; kind: string; state: string; starts_at: string; artisan_id: number; learner_id: number
  learner: string; meeting_url: string; shared_analysis: string | null; feedback: string; price_minor: number
}
type SharedPractice = { target_art_form: string; next_exercise: string; overall_assessment: string }

function BookingRow({ booking, userId, reload }: { booking: Booking; userId: number; reload: () => void }) {
  const action = useProductAction(reload)
  const [shared, setShared] = useState(false)
  const review = useApi<SharedPractice>(shared ? `/api/studio/bookings/${booking.id}/shared` : null)
  const base = `/api/studio/bookings/${booking.id}`
  const instructor = booking.artisan_id === userId
  const future = new Date(booking.starts_at).getTime() > Date.now()
  const confirmed = booking.state === 'confirmed'
  return <li className={panel}>
    <h3 className="text-lg font-semibold">{booking.title}</h3>
    <p>{dateTime(booking.starts_at)} · {displayStatus(booking.state)}{instructor && ` · ${booking.learner}`}</p>
    {booking.meeting_url && <a className="inline-flex min-h-11 items-center underline" href={booking.meeting_url} rel="noreferrer">Open meeting link</a>}
    {booking.feedback && <p className="mt-2">Host feedback · {booking.feedback}</p>}
    <div className="mt-2 flex flex-wrap gap-2">
      {confirmed && future && !!booking.price_minor && !instructor && <Link className="editorial-link" to="/orders">Manage paid reservation</Link>}
      {confirmed && future && !booking.price_minor && <Button variant="outline" disabled={action.pending} onClick={() => void action.send(base, 'PATCH', { action: 'cancel' })}>Cancel booking</Button>}
      {confirmed && !future && instructor && <form className="w-full" onSubmit={(e) => {
        e.preventDefault()
        const data = new FormData(e.currentTarget, e.nativeEvent instanceof SubmitEvent ? e.nativeEvent.submitter : null)
        void action.send(base, 'PATCH', { action: data.get('attendance'), feedback: data.get('feedback') })
      }}>
        <label>Feedback<textarea className={field} name="feedback" maxLength={1500} /></label>
        <div className="mt-2 flex flex-wrap gap-2">
          <Button type="submit" name="attendance" value="attended" disabled={action.pending}>Mark attended</Button>
          <Button type="submit" name="attendance" value="no_show" variant="outline" disabled={action.pending}>Mark no-show</Button>
        </div>
      </form>}
      {confirmed && !instructor && booking.kind === 'mentorship' && <form className="w-full" onSubmit={(e) => {
        e.preventDefault()
        const url = String(new FormData(e.currentTarget).get('analysis'))
        void action.send(base, 'PATCH', { action: 'share', analysis_id: url.split('/').filter(Boolean).at(-1) })
      }}>
        <label>Private analysis link<input className={field} name="analysis" required placeholder="/analysis/…" /></label>
        <p className="my-2 text-sm text-muted">Share the tradition, exercise and assessment summary with this mentor.</p>
        <Button type="submit" disabled={action.pending}>Share this review</Button>
      </form>}
      {!instructor && booking.shared_analysis && <Button variant="outline" disabled={action.pending} onClick={() => void action.send(base, 'PATCH', { action: 'unshare' })}>Withdraw review access</Button>}
      {instructor && booking.shared_analysis && <Button onClick={() => setShared(true)}>Open learner-shared summary</Button>}
      {!instructor && booking.state === 'attended' && <details className="w-full">
        <summary className="min-h-11 cursor-pointer py-2">Review this session</summary>
        <form className="space-y-2" onSubmit={(event) => {
          event.preventDefault()
          const data = new FormData(event.currentTarget)
          void action.send(`${base}/review`, 'PUT', { rating: Number(data.get('rating')), body: data.get('body') })
        }}>
          <label>Rating (1–5)<input name="rating" type="number" className={field} min={1} max={5} required /></label>
          <label>Review<textarea name="body" className={field} maxLength={500} /></label>
          <Button type="submit" disabled={action.pending}>Save session review</Button>
        </form>
      </details>}
      {!instructor && booking.state === 'attended' && <Button disabled={action.pending} onClick={() => void action.send(`/api/trust/participation/${booking.id}`, 'POST', undefined, 'Participation record saved under My records.')}>Save participation record</Button>}
    </div>
    {shared && <ProductData result={review}>{(item) => <p className="mt-3">{item.target_art_form} · {item.overall_assessment} · {item.next_exercise}</p>}</ProductData>}
    <p role="status" className="mt-2">{action.notice}</p>
  </li>
}

function WorkshopReviews({ id }: { id: number }) {
  const [open, setOpen] = useState(false)
  const data = useApi<{ reviews: { rating: number; body: string }[] }>(open ? `/api/studio/workshops/${id}/reviews` : null)
  return <details onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary className="min-h-11 cursor-pointer py-2">Session reviews</summary>
    {open && <ProductData result={data}>{({ reviews }) => reviews.length ? <ul className="space-y-2">
      {reviews.map((review, index) => <li key={index}>{review.rating}/5 · {review.body}</li>)}
    </ul> : <p>No attendance reviews yet.</p>}</ProductData>}
  </details>
}

export default function WorkshopsPage() {
  const { t } = useLanguage()
  const { user } = useAuth()
  const [params] = useSearchParams()
  const [query, setQuery] = useState(() => {
    const artisan = params.get('artisan')
    return artisan && /^\d+$/.test(artisan) ? 'artisan_id=' + artisan : ''
  })
  const results = useApi<{ workshops: Workshop[]; paid_booking: boolean }>(`/api/studio/workshops?${query}`)
  const navigate = useNavigate()
  const bookings = useApi<{ bookings: Booking[] }>(user ? `/api/studio/bookings?account=${user.id}` : null)
  const action = useProductAction(() => { results.reload(); bookings.reload() })
  return <ProductPage title={t('Workshops')}>
    <p className="text-muted">Find artisan-led workshops and one-to-one mentorship.</p>
    <form className="grid items-end gap-3 sm:grid-cols-3 lg:grid-cols-6" onSubmit={(event) => {
      event.preventDefault()
      const filters = new URLSearchParams()
      for (const [key, value] of new FormData(event.currentTarget)) if (value) filters.set(key, key === 'max_price' ? String(Number(value) * 100) : String(value))
      setQuery(filters.toString())
    }}>
      <label>Search<input className={field} name="q" maxLength={80} /></label>
      <label>Domain<select className={field} name="domain"><DomainOptions /></select></label>
      <label>Tradition<select className={field} name="art"><option value="">All traditions</option><Arts /></select></label>
      <label>Language<select className={field} name="language"><option value="">All languages</option><Languages /></select></label>
      <label>Level<select className={field} name="skill"><option value="">All levels</option><option value="beginner">Beginner</option><option value="intermediate">Intermediate</option></select></label>
      <label>Maximum price (₹)<input className={field} name="max_price" type="number" min={0} /></label>
      <Button type="submit">Find sessions</Button>
    </form>
    <p role="status">{action.notice}</p>
    <ProductData result={results}>{({ workshops, paid_booking }) => workshops.length ? <ul className="grid gap-4 md:grid-cols-2">
      {workshops.map((workshop) => <li className={panel} key={workshop.id}>
        <p className="capitalize text-muted">{workshop.kind} · {workshop.art_form} · {languages[workshop.language]}</p>
        <h2 className="my-1 text-2xl font-semibold">{workshop.title}</h2>
        <p><Link className="underline" to={`/craftspeople/${workshop.artisan_id}`}>{workshop.display_name}</Link> · {dateTime(workshop.starts_at)} · {workshop.minutes} min</p>
        <p className="my-3">{workshop.description}</p>
        <p className="capitalize">{displayStatus(workshop.format)} · {workshop.location} · {workshop.seats} seats · {workshop.price_minor ? rupees(workshop.price_minor) : 'Free'}</p>
        <details className="my-2"><summary className="min-h-11 cursor-pointer py-2">Materials, lesson outcomes and cancellations</summary>
          <p>{workshop.materials}</p><p>{workshop.outcomes}</p><p>{workshop.cancellation_policy}</p>
        </details>
        <WorkshopReviews id={workshop.id} />
        {workshop.price_minor > 0 && !paid_booking ? <p className="text-sm">Paid booking is available in the local sandbox.</p> : user
          ? <Button disabled={!workshop.seats || action.pending || user.id === workshop.artisan_id}
            onClick={async () => {
              const result = await action.send<{ order_id?: string }>(`/api/studio/workshops/${workshop.id}/bookings`, 'POST', undefined,
                workshop.price_minor ? 'Seat reserved for sandbox payment.' : 'Booking confirmed.')
              if (typeof result === 'object' && result?.order_id) navigate('/orders')
            }}>{workshop.price_minor > 0 ? 'Reserve sandbox seat' : 'Book a seat'}</Button>
          : <Link className="underline" to="/login">Log in to book</Link>}
        {user && user.id !== workshop.artisan_id && <div className="mt-3"><MessageButton toUserId={workshop.artisan_id} contextType="teacher" label="Ask the host" /><ReportContent resource="workshop" id={workshop.id} /></div>}
      </li>)}
    </ul> : <p>No published sessions match these filters.</p>}</ProductData>
    <h2 className="text-2xl font-semibold">Bookings</h2>
    <ProductAccount><ProductData result={bookings}>{({ bookings: items }) => user && (items.length
      ? <ul className="grid gap-3 md:grid-cols-2">{items.map((booking) => <BookingRow key={booking.id} booking={booking} userId={user.id} reload={bookings.reload} />)}</ul>
      : <p>Your confirmed and past sessions will appear here.</p>)}</ProductData></ProductAccount>
  </ProductPage>
}
