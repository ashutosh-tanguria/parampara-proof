import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Arts, Languages, ProductAccount, ProductData, ProductPage } from '../components/ProductUI'
import { Button, LinkButton } from '../components/ui/basic'
import type { Project } from '../components/studio/art'
import { ANIMATED_HASTA_DEFINITIONS } from '../lib/hasta/gestures'
import { useAuth } from '../lib/auth'
import { COURSE_API, levels, type Course, type CourseDetails, type CourseLesson } from '../lib/courses'
import { useApi } from '../lib/hooks'
import { field, panel, rupees, useProductAction } from '../lib/product'

type Submission = {
  course_id: string; lesson_id: string; title: string; learner_id: number; display_name: string
  reflection: string; feedback: string; reviewed_at: string | null
}
type Ledger = { order_id: string; title: string; event: string; gross_minor: number; fee_minor: number; net_minor: number; mode: string }
type Dashboard = { courses: Course[]; submissions: Submission[]; ledger: Ledger[]; totals: { gross: number; fees: number; net: number } }

function CourseForm({ course, saved }: { course?: Course; saved: (id: string) => void }) {
  const action = useProductAction()
  return <form className={`${panel} grid gap-3 sm:grid-cols-2`} onSubmit={async (event) => {
    event.preventDefault()
    const raw = new FormData(event.currentTarget)
    const result = await action.send<{ id: string }>(course ? `${COURSE_API}/${course.id}` : COURSE_API, course ? 'PUT' : 'POST', {
      ...Object.fromEntries(raw), price_minor: Math.round(Number(raw.get('price_minor')) * 100),
      minutes: Number(raw.get('minutes')), rights_confirmed: raw.get('rights_confirmed') === 'on',
    }, 'Course draft saved.')
    if (result && typeof result === 'object') saved(result.id)
  }}>
    <h2 className="text-2xl font-semibold text-forest sm:col-span-2">{course ? 'Course information' : 'Start a course draft'}</h2>
    <label className="sm:col-span-2">Course title<input className={field} name="title" minLength={3} maxLength={120} required defaultValue={course?.title} /></label>
    <label className="sm:col-span-2">Short description<input className={field} name="summary" minLength={8} maxLength={260} required defaultValue={course?.summary} /></label>
    <label className="sm:col-span-2">Detailed description<textarea className={field} name="description" minLength={8} maxLength={2400} required rows={3} defaultValue={course?.description} /></label>
    <label>Tradition<select className={field} name="art_form" defaultValue={course?.art_form}><Arts /></select></label>
    <label>Difficulty<select className={field} name="level" defaultValue={course?.level}>{levels.map((level) => <option key={level}>{level}</option>)}</select></label>
    <label>Language<select className={field} name="language" defaultValue={course?.language}><Languages /></select></label>
    <label>Estimated minutes<input className={field} type="number" name="minutes" min={1} max={6000} required defaultValue={course?.minutes ?? 30} /></label>
    <label className="sm:col-span-2">Learning objectives<textarea className={field} name="objectives" minLength={5} maxLength={800} required defaultValue={course?.objectives} /></label>
    <label>Prerequisites<textarea className={field} name="prerequisites" maxLength={500} defaultValue={course?.prerequisites} /></label>
    <label>Materials<textarea className={field} name="materials" maxLength={500} defaultValue={course?.materials} /></label>
    <label>Sandbox price in rupees (0 for free)<input className={field} type="number" name="price_minor" min={0} max={100000} step=".01" required defaultValue={(course?.price_minor ?? 0) / 100} /></label>
    <label className="flex items-center gap-2"><input type="checkbox" name="rights_confirmed" defaultChecked={course?.rights_confirmed} /> I have rights to publish the course and its materials.</label>
    <div><Button type="submit" disabled={action.pending}>Save course draft</Button><p role="status" className="mt-2 text-sm">{action.notice}</p></div>
  </form>
}

function LessonForm({
  id,
  artForm,
  lesson,
  maxPosition,
  projects,
  saved,
}: {
  id: string
  artForm: string
  lesson: CourseLesson | null
  maxPosition: number
  projects: Project[]
  saved: () => void
}) {
  const action = useProductAction()
  const [source, setSource] = useState(lesson?.youtube_id ? `https://www.youtube.com/watch?v=${lesson.youtube_id}` : '')
  return <form className={`${panel} grid gap-3 sm:grid-cols-2`} onSubmit={async (event) => {
    event.preventDefault()
    const raw = new FormData(event.currentTarget)
    function value(name: string) { return raw.get(name) ? Number(raw.get(name)) : null }
    if (await action.send(`${COURSE_API}/${id}/lessons`, 'POST', {
      ...Object.fromEntries(raw), position: Number(raw.get('position')), preview: raw.get('preview') === 'on',
      project_id: raw.get('project_id') || null, video_start: value('video_start'), video_end: value('video_end'),
    }, 'Lesson saved.')) saved()
  }}>
    <h2 className="text-2xl font-semibold text-forest sm:col-span-2">{lesson ? 'Edit lesson' : 'Add lesson'}</h2>
    <label>Module name<input className={field} name="module" maxLength={100} required defaultValue={lesson?.module ?? 'Foundations'} /></label>
    <label>Lesson position<input className={field} type="number" name="position" min={1} max={50} readOnly required defaultValue={lesson?.position ?? maxPosition + 1} /></label>
    <label className="sm:col-span-2">Lesson title<input className={field} name="title" required minLength={3} maxLength={120} defaultValue={lesson?.title} /></label>
    <label className="sm:col-span-2">Lesson instructions<textarea className={field} name="instructions" minLength={5} maxLength={3600} required rows={3} defaultValue={lesson?.instructions} /></label>
    <label className="sm:col-span-2">Tutorial steps (one per line)<textarea className={field} name="steps" maxLength={2400} rows={3} defaultValue={lesson?.steps.join('\n')} /></label>
    <label>
      {artForm === 'bharatanatyam' ? 'Hasta Studio 3D Demonstration' : 'Guided visual project'}
      <select className={field} name="project_id" defaultValue={lesson?.project_id ?? ''}>
        <option value="">{artForm === 'bharatanatyam' ? 'Choose a Hasta Studio mudra' : 'Choose a project'}</option>
        {artForm === 'bharatanatyam'
          ? ANIMATED_HASTA_DEFINITIONS.map((h) => (
              <option key={h.slug} value={`hasta:${h.slug}`}>
                {h.displayName} ({h.modelLabel}) · {h.gestureType === 'double_hand' ? 'Double-Hand' : 'Single-Hand'}
              </option>
            ))
          : projects.map((item) => (
              <option key={item.id} value={item.id}>
                {item.title}
              </option>
            ))}
      </select>
    </label>
    <label className="flex items-center gap-2"><input type="checkbox" name="preview" defaultChecked={lesson?.preview} /> Publish this as a free preview</label>
    <label>YouTube link<input className={field} name="youtube_url" type="url" value={source} maxLength={500} onChange={(event) => setSource(event.target.value)} /></label>
    {source && <>
      <label>Video title and attribution<input className={field} name="video_credit" maxLength={240} required defaultValue={lesson?.video_credit ?? ''} /></label>
      <label>Video start in seconds<input className={field} name="video_start" type="number" min={0} max={43200} defaultValue={lesson?.video_start ?? ''} /></label>
      <label>Video end in seconds<input className={field} name="video_end" type="number" min={1} max={43200} defaultValue={lesson?.video_end ?? ''} /></label>
    </>}
    <label className="sm:col-span-2">Assignment prompt<textarea className={field} name="assignment" maxLength={900} rows={3} defaultValue={lesson?.assignment} /></label>
    <div><Button type="submit" disabled={action.pending || (!lesson && maxPosition >= 50)}>Save lesson</Button><p role="status" className="mt-2 text-sm">{action.notice}</p></div>
  </form>
}

function DashboardView() {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [create, setCreate] = useState(false)
  const result = useApi<Dashboard>(`${COURSE_API}/creator?account=${user?.id}`)
  const action = useProductAction(result.reload)
  return <ProductPage title="Creator Studio">
    <div className="flex flex-wrap gap-2">
      <Button onClick={() => setCreate(!create)}>{create ? 'Close draft form' : 'Create course'}</Button>
      <LinkButton to="/artisan-studio" variant="outline">Profile and verification</LinkButton>
      <LinkButton to="/workshops" variant="outline">Workshops and mentorship</LinkButton>
      <LinkButton to="/messages" variant="outline">Messages</LinkButton>
    </div>
    {create && <CourseForm saved={(id) => navigate(`/creator-studio/${id}`)} />}
    <ProductData result={result}>{({ courses, submissions, ledger, totals }) => <>
      <section aria-label="Course drafts and publications" className={panel}>
        <h2 className="text-2xl font-semibold text-forest">Your courses</h2>
        {courses.length ? <ul className="mt-2 divide-y divide-parchment-400">{courses.map((course) => <li key={course.id} className="flex flex-wrap justify-between gap-2 py-3">
          <Link className="editorial-link font-semibold" to={`/creator-studio/${course.id}`}>{course.title}</Link>
          <span className="text-sm capitalize text-muted">{course.state} · {course.lessons} lessons</span>
        </li>)}</ul> : <p className="mt-2 text-muted">Create a course draft to begin.</p>}
      </section>
      <section aria-label="Assignment review" className={panel}>
        <h2 className="text-2xl font-semibold text-forest">Assignment review</h2>
        {submissions.length ? submissions.map((submission) => <details key={`${submission.lesson_id}:${submission.learner_id}`} className="mt-2 border-t border-parchment-400 p-2">
          <summary className="cursor-pointer py-2">{submission.title} · {submission.display_name} · {submission.reviewed_at ? 'Reviewed' : 'Awaiting feedback'}</summary>
          <p className="whitespace-pre-wrap py-2">{submission.reflection}</p>
          <form onSubmit={(event) => {
            event.preventDefault()
            const data = new FormData(event.currentTarget)
            void action.send(`${COURSE_API}/${submission.course_id}/lessons/${submission.lesson_id}/submissions/${submission.learner_id}`,
              'PUT', { feedback: data.get('feedback') }, 'Feedback saved for the learner.')
          }}>
            <label>Instructor feedback<textarea className={field} required name="feedback" rows={3} minLength={4} maxLength={2000} defaultValue={submission.feedback} /></label>
            <Button type="submit" className="mt-2" disabled={action.pending}>Save feedback</Button>
          </form>
        </details>) : <p className="mt-2 text-muted">No submissions to review.</p>}
        <p role="status" className="mt-2 text-sm">{action.notice}</p>
      </section>
      <section aria-label="Sandbox teaching earnings" className={panel}>
        <h2 className="text-2xl font-semibold text-forest">Sandbox teaching earnings</h2>
        <p className="my-2 text-sm">Test amounts in INR · Gross {rupees(totals.gross)} · Fees {rupees(totals.fees)} · Net {rupees(totals.net)}</p>
        {ledger.length ? <ul className="divide-y divide-parchment-400 text-sm">
          {ledger.map((entry) => <li key={entry.order_id + entry.event} className="flex flex-wrap justify-between gap-2 py-3">
            <span>{entry.title} · {entry.event}</span><strong>{rupees(entry.net_minor)}</strong>
          </li>)}
        </ul> : <p className="text-muted">No sandbox teaching transactions.</p>}
      </section>
    </>}</ProductData>
  </ProductPage>
}

function Builder({ id }: { id: string }) {
  const { user } = useAuth()
  const result = useApi<CourseDetails<CourseLesson>>(`${COURSE_API}/${id}?account=${user?.id}`)
  const projects = useApi<{ projects: Project[] }>('/api/guided-projects')
  const action = useProductAction(result.reload)
  const [edit, setEdit] = useState('')
  const [choice, setChoice] = useState<'publish' | 'archive' | null>(null)
  return <ProductPage title="Course builder">
    <Link className="editorial-link" to="/creator-studio">Creator Studio</Link>
    <ProductData result={result}>{({ course, owner, lessons }) => owner ? <>
      <div className="flex flex-wrap items-center gap-3">
        <strong className="capitalize text-forest">{course.state}</strong>
        <LinkButton variant="outline" to={`/courses/${id}`}>Preview course</LinkButton>
        {course.state === 'draft' && <Button onClick={() => setChoice('publish')}>Publish course</Button>}
        {course.state === 'published' && <Button variant="outline" onClick={() => setChoice('archive')}>Archive course</Button>}
      </div>
      {choice && <div className={panel}>
        <p>{choice === 'publish' ? 'Publish this curriculum for learners? Published lessons are fixed for existing enrollments.' : 'Close new enrollment and remove this course from discovery?'}</p>
        <Button variant="outline" className="mr-2 mt-2" onClick={() => setChoice(null)}>Keep current state</Button>
        <Button disabled={action.pending} onClick={async () => {
          if (await action.send(`${COURSE_API}/${id}/state/${choice}`, 'POST')) setChoice(null)
        }}>Confirm {choice}</Button>
      </div>}
      <p role="status">{action.notice}</p>
      {course.state === 'draft' && <CourseForm course={course} saved={result.reload} />}
      <div className="grid gap-4 lg:grid-cols-[.8fr_1.2fr]">
        <section className={`${panel} self-start`}>
          <h2 className="text-2xl font-semibold text-forest">Lessons</h2>
          {lessons.map((item, index) => <div key={item.id} className="mt-2 border-t border-parchment-400 pt-2">
            <p>{item.position} · {item.module} · <strong>{item.title}</strong></p>
            <div className="flex flex-wrap gap-2">
              {course.state === 'draft' && <Button variant="outline" onClick={() => setEdit(item.id)}>Edit lesson {item.position}</Button>}
              <LinkButton variant="ghost" to={`/courses/${id}/lessons/${item.id}`}>Preview lesson {item.position}</LinkButton>
              {course.state === 'draft' && index > 0 && <Button variant="ghost" disabled={action.pending} onClick={() => void action.send(
                `${COURSE_API}/${id}/lessons/${item.id}/position/earlier`, 'PATCH')}>Move earlier</Button>}
              {course.state === 'draft' && index + 1 < lessons.length && <Button variant="ghost" disabled={action.pending} onClick={() => void action.send(
                `${COURSE_API}/${id}/lessons/${item.id}/position/later`, 'PATCH')}>Move later</Button>}
              {course.state === 'draft' && edit === item.id && <Button variant="ghost" disabled={action.pending} onClick={async () => {
                if (window.confirm('Delete this draft lesson?') && await action.send(`${COURSE_API}/${id}/lessons/${item.id}`, 'DELETE')) setEdit('')
              }}>Delete draft lesson</Button>}
            </div>
          </div>)}
          {course.state === 'draft' && edit && <Button className="mt-2" variant="outline" onClick={() => setEdit('')}>Add a new lesson</Button>}
        </section>
        {course.state === 'draft' && <LessonForm key={edit || `new-${lessons.length}`} id={id}
          artForm={course.art_form}
          lesson={lessons.find((item) => item.id === edit) ?? null}
          maxPosition={lessons.at(-1)?.position ?? 0}
          projects={(projects.data?.projects ?? []).filter((item) => item.art_form === course.art_form)}
          saved={() => { setEdit(''); result.reload() }} />}
      </div>
    </> : <p>Only the instructor can edit this course.</p>}</ProductData>
  </ProductPage>
}

export default function CreatorStudioPage() {
  const { user } = useAuth()
  const { courseId } = useParams()
  return <ProductAccount>{user?.role === 'craftsperson'
    ? courseId ? <Builder key={courseId} id={courseId} /> : <DashboardView />
    : <ProductPage title="Creator Studio"><p>Craftsperson accounts can create teaching material.</p></ProductPage>}
  </ProductAccount>
}
