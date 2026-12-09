import { useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Arts, DomainOptions, Languages, ProductData, ProductPage } from '../components/ProductUI'
import { MessageButton } from '../components/MessageButton'
import { CourseVideo } from '../components/CourseVideo'
import { Button, LinkButton } from '../components/ui/basic'
import { apiFetch } from '../lib/api'
import { useAuth } from '../lib/auth'
import { COURSE_API, levels, type Course, type CourseDetails, type CourseLesson } from '../lib/courses'
import { useApi } from '../lib/hooks'
import { useLanguage } from '../lib/language'
import { field, panel, rupees, useProductAction } from '../lib/product'
import { jsonInit } from '../lib/upload'

function CourseCards({ courses }: { courses: Course[] }) {
  return courses.length ? <ul className="grid gap-3 md:grid-cols-2 lg:grid-cols-3">
    {courses.map((course) => <li key={course.id}><Link to={`/courses/${course.id}`} className={`${panel} block h-full hover:border-terracotta`}>
      <p className="eyebrow capitalize">{course.art_form} · {course.level}</p>
      <h2 className="mt-2 text-2xl font-semibold text-forest">{course.title}</h2>
      <p className="mt-1 text-sm">{course.summary}</p>
      <p className="mt-3 text-sm text-muted">{course.instructor} · {course.lessons} lessons · {course.minutes} min</p>
      <strong className="mt-3 block text-sm text-forest">{course.price_minor ? `${rupees(course.price_minor)} · Sandbox` : 'Free'}</strong>
    </Link></li>)}
  </ul> : <p className="text-muted">No published instructor courses match these filters.</p>
}

function Catalogue() {
  const { user } = useAuth()
  const { t } = useLanguage()
  const [filters, setFilters] = useState('')
  const [offset, setOffset] = useState(0)
  const result = useApi<{ courses: Course[] }>(`${COURSE_API}?${filters}&offset=${offset}`)
  const mine = useApi<{ courses: Course[] }>(user ? `${COURSE_API}/mine?account=${user.id}` : null)
  return <ProductPage title={t('Courses')}>
    <div className="flex flex-wrap gap-3">
      <LinkButton to="/learn" variant="outline">Curated learning paths</LinkButton>
      <LinkButton to="/dance/bharatanatyam/courses" variant="outline">Bharatanatyam courses</LinkButton>
      <LinkButton to="/interactive-studio" variant="outline">{t('Interactive Art Studio')}</LinkButton>
      {user && <LinkButton to="/classrooms" variant="outline">Institutional learning</LinkButton>}
      {user?.role === 'craftsperson' && <LinkButton to="/creator-studio">Creator Studio</LinkButton>}
    </div>
    {!!mine.data?.courses.length && <section aria-label="My courses" className="space-y-3">
      <h2 className="text-2xl font-semibold text-forest">My courses</h2><CourseCards courses={mine.data.courses} />
    </section>}
    <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      const values = new URLSearchParams()
      data.forEach((value, key) => { if (value) values.set(key, String(value)) })
      setOffset(0)
      setFilters(values.toString())
    }}>
      <label>Search courses<input className={field} name="q" maxLength={120} type="search" /></label>
      <label>Domain<select name="domain" className={field}><DomainOptions /></select></label>
      <label>Tradition<select name="art_form" className={field}><option value="">All traditions</option><Arts /></select></label>
      <label>Language<select name="language" className={field}><option value="">All languages</option><Languages /></select></label>
      <label>Difficulty<select name="level" className={field}><option value="">All levels</option>{levels.map((level) => <option key={level}>{level}</option>)}</select></label>
      <label>Price<select name="price" className={field}><option value="">Any price</option><option value="free">Free</option><option value="paid">Sandbox paid</option></select></label>
      <Button type="submit">Find courses</Button>
    </form>
    <ProductData result={result}>{({ courses }) => <>
      <CourseCards courses={courses} />
      <nav aria-label="Course catalogue pages" className="mt-3 flex gap-2">
        <Button variant="outline" disabled={offset === 0} onClick={() => setOffset(offset - 24)}>Previous page</Button>
        <Button variant="outline" disabled={courses.length < 24} onClick={() => setOffset(offset + 24)}>Next page</Button>
      </nav>
    </>}</ProductData>
  </ProductPage>
}

function CourseDetail({ id }: { id: string }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const result = useApi<CourseDetails>(`${COURSE_API}/${id}?account=${user?.id ?? 'guest'}`)
  const action = useProductAction(result.reload)
  const requestId = useRef('')
  async function checkout() {
    requestId.current ||= window.crypto.randomUUID()
    if (await action.send(`${COURSE_API}/${id}/checkout`, 'POST', { idempotency_key: requestId.current })) navigate('/orders')
  }
  return <ProductPage title={result.data?.course.title ?? 'Course details'}>
    <Link className="editorial-link" to="/courses">All courses</Link>
    <ProductData result={result}>{({ course, lessons, owner, enrolled, completed, checkout: mode }) =>
      <div className="grid gap-5 lg:grid-cols-[1.4fr_1fr]">
        <section className="space-y-3">
          <p className="eyebrow capitalize">{course.art_form} · {course.level} · {course.minutes} min · {course.language.toUpperCase()}</p>
          <p className="text-lg">{course.summary}</p>
          <p className="whitespace-pre-wrap">{course.description}</p>
          <p><strong>Instructor</strong> · <Link className="editorial-link" to={`/craftspeople/${course.creator_id}`}>{course.instructor}</Link></p>
          <p className="whitespace-pre-wrap"><strong>Learning objectives</strong> · {course.objectives}</p>
          {course.prerequisites && <p><strong>Prerequisites</strong> · {course.prerequisites}</p>}
          {course.materials && <p><strong>Materials</strong> · {course.materials}</p>}
          {enrolled && <p>You completed {completed.length} of {lessons.length} lessons.</p>}
          <div className="flex flex-wrap items-center gap-2">
            {owner && <LinkButton to={`/creator-studio/${id}`} variant="outline">Open course builder</LinkButton>}
            {!owner && !enrolled && <>
              <strong>{course.price_minor ? `${rupees(course.price_minor)} · Sandbox` : 'Free'}</strong>
              {!user ? <LinkButton to="/login">Log in to enroll</LinkButton> : course.price_minor
                ? <Button disabled={action.pending || mode === 'disabled'} onClick={() => void checkout()}>{mode === 'disabled' ? 'Checkout disabled' : 'Reserve sandbox course order'}</Button>
                : <Button disabled={action.pending} onClick={() => void action.send(`${COURSE_API}/${id}/enroll`, 'POST', undefined, 'Enrollment confirmed.')}>Enroll free</Button>}
            </>}
          </div>
          <p role="status">{action.notice}</p>
        </section>
        <section className={panel} aria-label="Course curriculum">
          <h2 className="text-2xl font-semibold text-forest">Curriculum</h2>
          <ol className="mt-3 divide-y divide-parchment-400">
            {lessons.map((lesson) => <li className="py-3" key={lesson.id}>
              <p className="text-xs font-semibold text-muted">{lesson.module} · {lesson.position}</p>
              {owner || enrolled || lesson.preview ? <Link className="editorial-link font-semibold" to={`/courses/${id}/lessons/${lesson.id}`}>{lesson.title}</Link> : <span>{lesson.title}</span>}
              {completed.includes(lesson.id) && <span className="ml-2 text-sm text-forest">Complete</span>}
              {lesson.preview && <span className="ml-2 text-sm text-muted">Preview</span>}
            </li>)}
          </ol>
        </section>
      </div>}
    </ProductData>
  </ProductPage>
}

function CoursePlayer({ id, lid }: { id: string; lid: string }) {
  const { user } = useAuth()
  const result = useApi<{ course: Course; lesson: CourseLesson; enrolled: boolean; submission: { reflection: string; feedback: string; reviewed_at: string | null } | null }>(
    `${COURSE_API}/${id}/lessons/${lid}?account=${user?.id ?? 'guest'}`)
  const action = useProductAction(result.reload)
  const [coach, setCoach] = useState('')
  const [question, setQuestion] = useState('')
  const [coachBusy, setCoachBusy] = useState(false)
  return <ProductPage title={result.data?.lesson.title ?? 'Course lesson'}>
    <Link className="editorial-link" to={`/courses/${id}`}>Back to course curriculum</Link>
    <ProductData result={result}>{({ course, lesson, enrolled, submission }) => <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
      <section className="min-w-0 space-y-4">
        <p className="eyebrow">{lesson.module}</p><p className="whitespace-pre-wrap">{lesson.instructions}</p>
        {lesson.youtube_id && <CourseVideo videoId={lesson.youtube_id} title={lesson.title} credit={lesson.video_credit} start={lesson.video_start} end={lesson.video_end} />}
        {!!lesson.steps.length && <ol className="space-y-3">
          {lesson.steps.map((step, index) => <li className={panel} key={index}><strong className="text-forest">Step {index + 1}</strong><p className="mt-1">{step}</p></li>)}
        </ol>}
        {lesson.project_id && (
          lesson.project_id.startsWith('hasta:') ? (
            <div className="flex flex-wrap gap-2">
              <LinkButton to={`/dance/bharatanatyam/hasta-studio/${lesson.project_id.slice(6)}`}>
                Open Hasta Studio 3D Demonstration
              </LinkButton>
              <LinkButton variant="outline" to={`/dance/bharatanatyam/studio?gesture=${lesson.project_id.slice(6)}`}>
                Verify in Mudra Studio
              </LinkButton>
            </div>
          ) : (
            <LinkButton to={`/interactive-studio/${lesson.project_id}`}>Open guided visual project</LinkButton>
          )
        )}
        {enrolled && <MessageButton toUserId={course.creator_id} contextType="teacher" label="Message instructor" />}
      </section>
      <aside className={`${panel} self-start space-y-3`}>
        {enrolled && lesson.assignment && <section aria-label="Lesson assignment" className="space-y-3">
          <h2 className="text-2xl font-semibold text-forest">Assignment</h2>
          <p className="whitespace-pre-wrap">{lesson.assignment}</p>
          {submission?.reviewed_at ? <><p className="whitespace-pre-wrap">{submission.reflection}</p><p><strong>Instructor feedback</strong> · {submission.feedback}</p></> :
            <form onSubmit={(event) => {
              event.preventDefault()
              const data = new FormData(event.currentTarget)
              void action.send(`${COURSE_API}/${id}/lessons/${lid}/submission`, 'PUT', { reflection: data.get('reflection') }, 'Assignment sent to the instructor.')
            }}>
              <label>Private submission<textarea name="reflection" required minLength={10} maxLength={2400} className={field} rows={4} defaultValue={submission?.reflection ?? ''} /></label>
              <Button type="submit" className="mt-2" disabled={action.pending}>Submit assignment</Button>
            </form>}
        </section>}
        {enrolled && <Button variant="outline" disabled={action.pending || !!lesson.assignment && !submission?.reviewed_at}
          onClick={() => void action.send(`${COURSE_API}/${id}/lessons/${lid}/complete`, 'POST', undefined, 'Lesson completed. See your curriculum for progress.')}>Mark lesson complete</Button>}
        <form className="space-y-2" onSubmit={async (event) => {
          event.preventDefault()
          setCoachBusy(true)
          try {
            const result = await apiFetch<{ excerpt: string; source: string }>(
              `${COURSE_API}/${id}/lessons/${lid}/coach`, jsonInit('POST', { question }))
            setCoach(`${result.excerpt}\n${result.source}`)
          } catch (error) {
            setCoach(error instanceof Error ? error.message : 'Course guidance is unavailable.')
          } finally { setCoachBusy(false) }
        }}>
          <label>Find guidance in this lesson<input className={field} value={question} onChange={(event) => setQuestion(event.target.value)} required maxLength={300} /></label>
          <Button type="submit" variant="outline" disabled={coachBusy || !question.trim()}>Ask local Coach</Button>
          <p role="status" className="whitespace-pre-wrap text-sm">{coach}</p>
        </form>
        <p role="status" className="text-sm">{action.notice}</p>
      </aside>
    </div>}</ProductData>
  </ProductPage>
}

export default function CoursesPage() {
  const { courseId, lessonId } = useParams()
  if (courseId && lessonId) return <CoursePlayer key={lessonId} id={courseId} lid={lessonId} />
  if (courseId) return <CourseDetail key={courseId} id={courseId} />
  return <Catalogue />
}
