import { Link } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { useApi } from '../lib/hooks'
import { dateTime, field, panel, useProductAction } from '../lib/product'
import { Button } from './ui/basic'
import type { CoachPractice } from '../types'

type Goal = { goal: string; weekly_minutes: number; next_practice: string | null }
type Plan = { analysis_id: string; art_form: string; reflection: string; exercises: CoachPractice[] }
type Journal = { goal: Goal | null; plans: Plan[] }

export function SavePracticeJournal({ id }: { id: string }) {
  const { user } = useAuth()
  const action = useProductAction()
  if (!user) return null
  return <details className="no-print mt-3">
    <summary className="min-h-11 cursor-pointer py-2 font-semibold">Save this plan to my journal</summary>
    <form className="max-w-lg space-y-2" onSubmit={(event) => {
      event.preventDefault()
      void action.send(`/api/studio/practice/${id}`, 'PUT', { reflection: new FormData(event.currentTarget).get('reflection') }, 'Plan saved to your portfolio.')
    }}>
      <label>Private reflection<textarea className={field} name="reflection" maxLength={1500} /></label>
      <Button type="submit" disabled={action.pending}>Save practice plan</Button>
      <p role="status">{action.notice}</p>
    </form>
  </details>
}

export function PracticeJournal() {
  const { user } = useAuth()
  const journal = useApi<Journal>(user ? `/api/studio/learning?account=${user.id}` : null)
  const action = useProductAction(journal.reload)
  if (!user) return null
  return <section className="mt-8 space-y-4 border-t border-ochre pt-5">
    <h2 className="text-2xl font-semibold">Practice journal</h2>
    {journal.error && <p role="alert">{journal.error.message}</p>}
    {journal.data && <>
      <form className={panel + ' space-y-2'} onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        const next = String(data.get('next_practice'))
        void action.send('/api/studio/learning/goal', 'PUT', { goal: data.get('goal'), weekly_minutes: Number(data.get('weekly_minutes')),
          next_practice: next ? new Date(next).toISOString() : null })
      }}>
        <h3 className="text-lg font-semibold">Learning goal</h3>
        {journal.data.goal?.next_practice && <p>Next practice · {dateTime(journal.data.goal.next_practice)}</p>}
        <div className="grid gap-3 sm:grid-cols-3">
          <label>My goal<input className={field} name="goal" maxLength={200} defaultValue={journal.data.goal?.goal} /></label>
          <label>Weekly minutes<input className={field} name="weekly_minutes" type="number" min={0} max={1680} defaultValue={journal.data.goal?.weekly_minutes ?? 30} required /></label>
          <label>Next local practice time<input className={field} name="next_practice" type="datetime-local" defaultValue={(() => {
            if (!journal.data.goal?.next_practice) return ''
            const saved = new Date(journal.data.goal.next_practice)
            return new Date(saved.getTime() - saved.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
          })()} /></label>
        </div>
        <Button type="submit" disabled={action.pending}>Save goal</Button>
      </form>
      <p role="status">{action.notice}</p>
      {journal.data.plans.length ? <ul className="grid gap-3 md:grid-cols-2">{journal.data.plans.map((plan) => <li className={panel} key={plan.analysis_id}>
        <h3 className="text-lg font-semibold capitalize">{plan.art_form} practice</h3>
        {plan.reflection && <p className="whitespace-pre-line break-words">{plan.reflection}</p>}
        <ul className="my-2 space-y-2">{plan.exercises.map((item) => <li key={item.id}><Link className="underline" to={`/learn/${item.lesson_id}`}>{item.title}</Link> · {item.minutes} min</li>)}</ul>
        <Button variant="outline" disabled={action.pending} onClick={() => {
          if (window.confirm('Delete this saved plan and reflection?')) void action.send(`/api/studio/practice/${plan.analysis_id}`, 'DELETE')
        }}>Delete plan</Button>
      </li>)}</ul> : <p>Save a practice plan from an artwork analysis to keep it here.</p>}
    </>}
  </section>
}
