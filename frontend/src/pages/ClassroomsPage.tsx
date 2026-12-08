import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ProductAccount, ProductData, ProductPage } from '../components/ProductUI'
import { Button } from '../components/ui/basic'
import { useAuth } from '../lib/auth'
import { type Course } from '../lib/courses'
import { useApi } from '../lib/hooks'
import { dateTime, field, panel, useProductAction } from '../lib/product'

type IDName = { id: string; name: string }
type Assignment = { group_id: string; course_id: string; due_at?: string; title: string }
type Dashboard = {
  organizations: IDName[]; groups: (IDName & { organization_id: string })[]
  enrolled: (IDName & { organization: string })[]; assignments: Assignment[]
}
type Report = {
  group: IDName & { organization: string }
  courses: (Assignment & { total: number })[]
  progress: { course_id: string; learner_id: number; display_name: string; completed: number }[]
}
const API = '/api/classrooms'

function DashboardView({ uid }: { uid: number }) {
  const result = useApi<Dashboard>(`${API}?account=${uid}`)
  const action = useProductAction(result.reload)
  return <ProductPage title="Institutional learning">
    <p className="max-w-2xl text-muted">Coordinate adult learning groups and track completion of assigned courses. Participants choose whether to share their progress with the group coordinator.</p>
    <ProductData result={result}>{({ organizations, groups, enrolled, assignments }) => <div className="grid items-start gap-4 lg:grid-cols-2">
      <section className={`${panel} space-y-4`} aria-label="Coordinate learning groups">
        <h2 className="text-2xl font-semibold text-forest">Learning organizations</h2>
        <form onSubmit={(event) => {
          event.preventDefault()
          void action.send(`${API}/organizations`, 'POST', { name: new FormData(event.currentTarget).get('name') }, 'Organization created.')
        }}>
          <label>Organization name<input className={field} name="name" minLength={3} maxLength={100} required /></label>
          <Button type="submit" className="mt-2" disabled={action.pending}>Create organization</Button>
        </form>
        {organizations.map((org) => <details key={org.id} className="border-t border-parchment-400 pt-3" open>
          <summary className="cursor-pointer font-semibold">{org.name}</summary>
          <ul className="space-y-1 py-2">
            {groups.filter((group) => group.organization_id === org.id).map((group) => <li key={group.id}>
              <Link className="editorial-link" to={`/classrooms/${group.id}`}>{group.name}</Link>
            </li>)}
          </ul>
          <form onSubmit={(event) => {
            event.preventDefault()
            void action.send(`${API}/organizations/${org.id}/groups`, 'POST',
              { name: new FormData(event.currentTarget).get('name') }, 'Learning group created.')
          }}>
            <label>Group name<input className={field} name="name" minLength={3} maxLength={100} required /></label>
            <Button type="submit" variant="outline" className="mt-2" disabled={action.pending}>Create learning group</Button>
          </form>
        </details>)}
      </section>
      <section className={`${panel} space-y-4`} aria-label="My institutional learning">
        <h2 className="text-2xl font-semibold text-forest">My learning groups</h2>
        <form className="space-y-2" onSubmit={(event) => {
          event.preventDefault()
          const form = new FormData(event.currentTarget)
          void action.send(`${API}/join`, 'POST', { code: form.get('code'), adult_and_agree: form.get('adult') === 'on' }, 'Learning group joined.')
        }}>
          <label>One-time invitation code<input className={field} name="code" minLength={43} maxLength={43} required /></label>
          <label className="flex gap-2 text-sm"><input type="checkbox" name="adult" required /> I am an adult and agree to share my display name and assigned course completion counts with this coordinator.</label>
          <Button type="submit" disabled={action.pending}>Join learning group</Button>
        </form>
        {enrolled.map((group) => <div key={group.id} className="border-t border-parchment-400 pt-3">
          <h3 className="text-lg font-semibold text-forest">{group.name}</h3><p className="text-sm">{group.organization}</p>
          <ul className="my-2 space-y-2">{assignments.filter((item) => item.group_id === group.id).map((item) => <li key={item.course_id}>
            <Link className="editorial-link" to={`/courses/${item.course_id}`}>{item.title}</Link> {item.due_at && <span className="text-sm">· Due {dateTime(item.due_at)}</span>}
          </li>)}</ul>
          <Button variant="outline" disabled={action.pending} onClick={() => {
            if (window.confirm('Leave this group and stop sharing your progress?')) {
              void action.send(`${API}/groups/${group.id}/membership`, 'DELETE', undefined, 'Group membership ended.')
            }
          }}>Leave group</Button>
        </div>)}
      </section>
    </div>}</ProductData>
    <p role="status">{action.notice}</p>
  </ProductPage>
}

function GroupView({ uid, id }: { uid: number; id: string }) {
  const report = useApi<Report>(`${API}/groups/${id}?account=${uid}`)
  const courses = useApi<{ courses: Course[] }>('/api/courses?price=free')
  const action = useProductAction(report.reload)
  const [code, setCode] = useState('')
  return <ProductPage title={report.data?.group.name ?? 'Learning group'}>
    <Link className="editorial-link" to="/classrooms">Institutional learning</Link>
    <ProductData result={report}>{({ group, courses: assigned, progress }) => <>
      <p>{group.organization}</p>
      <div className="grid items-start gap-3 lg:grid-cols-2">
        <form className={`${panel} space-y-3`} onSubmit={async (event) => {
          event.preventDefault()
          setCode('')
          const result = await action.send<{ code: string }>(`${API}/groups/${id}/invitations`, 'POST',
            { username: new FormData(event.currentTarget).get('username') }, 'Invitation code created.')
          if (result && typeof result === 'object') setCode(result.code)
        }}>
          <h2 className="text-2xl font-semibold text-forest">Invite an adult learner</h2>
          <label>Registered username<input className={field} name="username" type="email" maxLength={190} required /></label>
          <Button type="submit" disabled={action.pending}>Create one-time code</Button>
          {code && <p className="text-sm">Share this 24-hour code with the learner <strong className="block break-all select-all">{code}</strong></p>}
        </form>
        <form className={`${panel} space-y-3`} onSubmit={(event) => {
          event.preventDefault()
          const raw = new FormData(event.currentTarget)
          const due = String(raw.get('due_at') ?? '')
          void action.send(`${API}/groups/${id}/assignments`, 'PUT',
            { course_id: raw.get('course_id'), due_at: due ? new Date(due).toISOString() : null }, 'Course assigned.')
        }}>
          <h2 className="text-2xl font-semibold text-forest">Assign a free course</h2>
          <label>Published course<select className={field} name="course_id" required>
            <option value="">Choose a course</option>{courses.data?.courses.map((course) => <option key={course.id} value={course.id}>{course.title}</option>)}
          </select></label>
          <label>Due date and local time<input className={field} type="datetime-local" name="due_at" /></label>
          <Button type="submit" disabled={action.pending || !courses.data?.courses.length}>Assign course</Button>
        </form>
      </div>
      <section className={panel} aria-label="Classroom completion report">
        <h2 className="text-2xl font-semibold text-forest">Completion report</h2>
        {!assigned.length && <p>No courses assigned.</p>}
        {assigned.map((course) => <section key={course.course_id} className="mt-4 border-t border-parchment-400 pt-3">
          <h3 className="text-lg font-semibold">{course.title}</h3>
          <ul className="mt-2">
            {progress.filter((row) => row.course_id === course.course_id).map((row) => <li key={row.learner_id} className="flex flex-wrap justify-between gap-2 border-b border-parchment-300 py-2">
              <span>{row.display_name}</span><span>{row.completed} of {course.total} lessons complete</span>
            </li>)}
          </ul>
        </section>)}
      </section>
    </>}</ProductData>
    <p role="status">{action.notice}</p>
  </ProductPage>
}

export default function ClassroomsPage() {
  const { user } = useAuth()
  const { groupId } = useParams()
  return <ProductAccount>{user && (groupId ? <GroupView id={groupId} uid={user.id} /> : <DashboardView uid={user.id} />)}</ProductAccount>
}
