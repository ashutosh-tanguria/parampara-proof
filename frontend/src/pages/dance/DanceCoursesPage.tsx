import { ArrowRight, Calendar, GraduationCap, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import { DanceSubnav } from '../../components/dance/DanceSubnav'
import { useAuth } from '../../lib/auth'
import type { Course } from '../../lib/courses'
import { useApi, usePageTitle } from '../../lib/hooks'
import { dateTime, rupees } from '../../lib/product'

interface WorkshopSummary {
  id: number
  title: string
  kind: string
  description: string
  skill: string
  format: string
  starts_at: string
  minutes: number
  price_minor: number
  display_name: string
  seats: number
}

interface DanceInstructor {
  user_id: number
  display_name: string
  region: string
  language: string
  specialties: string[]
  practitioner_category?: string
}

export default function DanceCoursesPage() {
  usePageTitle('Bharatanatyam Courses, Workshops & Instructors')
  const { user } = useAuth()
  const { data: coursesData } = useApi<{ courses: Course[] }>('/api/courses?domain=dance')
  const { data: workshopsData } = useApi<{ workshops: WorkshopSummary[] }>('/api/studio/workshops?domain=dance')
  const { data: instructorsData } = useApi<{ artisans: DanceInstructor[] }>('/api/studio/artisans?domain=dance')

  const courses = coursesData?.courses ?? []
  const workshops = workshopsData?.workshops ?? []
  const instructors = instructorsData?.artisans ?? []

  return (
    <div className="pb-16">
      <DanceSubnav />

      <div className="container-page py-8 space-y-10">
        <header className="grid items-center gap-6 border-b border-ochre pb-7 lg:grid-cols-[1.2fr_0.8fr]">
          <div>
            <p className="text-[0.7rem] font-bold uppercase tracking-[0.16em] text-burgundy">
              Creator Economy · Classical Dance Education
            </p>
            <h1 className="mt-2 font-serif text-3xl font-semibold text-burgundy-dark sm:text-5xl">
              Bharatanatyam Courses & Workshops
            </h1>
            <p className="mt-3 max-w-2xl text-sm leading-6 text-muted">
              Enroll in instructor-authored Bharatanatyam courses, join live workshops or one-to-one mentorship, and
              receive direct human feedback alongside your Mudra Studio practice. Sandbox checkout is active for test
              enrollment; real payments remain disabled.
            </p>
            <div className="mt-5 flex flex-wrap gap-3">
              {user?.role === 'craftsperson' ? (
                <Link
                  to="/creator-studio"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-control bg-burgundy px-5 text-sm font-semibold text-white hover:bg-burgundy-dark"
                >
                  Create a Bharatanatyam Course <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              ) : (
                <Link
                  to="/signup"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-control bg-burgundy px-5 text-sm font-semibold text-white hover:bg-burgundy-dark"
                >
                  Join as a Classical Dance Instructor <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
              )}
              <Link
                to="/courses"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-control border border-burgundy/35 bg-parchment-50 px-4 text-sm font-semibold text-burgundy-dark hover:bg-burgundy-50"
              >
                Browse All Courses
              </Link>
            </div>
          </div>

          <img
            src="/dance/bharatanatyam-ghungroo.webp"
            alt="Bharatanatyam ghungroo bells on burgundy silk"
            width={960}
            height={720}
            className="aspect-[16/10] w-full rounded-card border border-ochre object-cover shadow-warm"
          />
        </header>

        {/* Published Bharatanatyam Courses */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-serif text-2xl font-semibold text-ink">
              <GraduationCap className="h-6 w-6 text-burgundy" aria-hidden="true" /> Published Bharatanatyam Courses
            </h2>
            <Link to="/courses" className="text-sm font-semibold text-burgundy hover:underline">
              All marketplace courses →
            </Link>
          </div>
          {courses.length === 0 ? (
            <div className="rounded-card border border-parchment-300 bg-parchment-50 p-6 text-sm text-muted">
              No verified dance instructor has published a Bharatanatyam course yet. Approved classical dance
              instructors can author structured Bharatanatyam courses, lessons, and assignments directly in{' '}
              <Link to="/creator-studio" className="font-semibold text-burgundy hover:underline">
                Creator Studio
              </Link>
              . In the meantime, explore the{' '}
              <Link to="/dance/bharatanatyam/learn" className="font-semibold text-burgundy hover:underline">
                6-module built-in Bharatanatyam curriculum
              </Link>
              .
            </div>
          ) : (
            <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {courses.map((c) => (
                <li key={c.id}>
                  <Link
                    to={`/courses/${c.id}`}
                    className="block h-full rounded-card border border-burgundy/20 bg-parchment-50 p-5 transition-colors hover:border-burgundy hover:bg-white"
                  >
                    <p className="text-xs font-bold uppercase tracking-wider text-burgundy">
                      Bharatanatyam · {c.level}
                    </p>
                    <h3 className="mt-1.5 font-serif text-2xl font-semibold text-ink">{c.title}</h3>
                    <p className="mt-2 text-sm text-muted">{c.summary}</p>
                    <p className="mt-3 text-xs text-muted">
                      {c.instructor} · {c.lessons} lessons · {c.minutes} min
                    </p>
                    <p className="mt-3 text-sm font-bold text-burgundy-dark">
                      {c.price_minor ? `${rupees(c.price_minor)} · Sandbox` : 'Free'}
                    </p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Live Workshops & Mentorship */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-serif text-2xl font-semibold text-ink">
              <Calendar className="h-5 w-5 text-burgundy" aria-hidden="true" /> Dance Workshops & Mentorship
            </h2>
            <Link to="/workshops" className="text-sm font-semibold text-burgundy hover:underline">
              All workshops →
            </Link>
          </div>
          {workshops.length === 0 ? (
            <p className="rounded-card border border-parchment-300 bg-parchment-50 p-5 text-sm text-muted">
              No upcoming Bharatanatyam workshops are scheduled right now. Approved dance instructors can schedule
              workshops and one-to-one mentorship sessions from{' '}
              <Link to="/artisan-studio" className="font-semibold text-burgundy hover:underline">
                Practitioner Studio
              </Link>
              .
            </p>
          ) : (
            <ul className="grid gap-4 md:grid-cols-2">
              {workshops.map((w) => (
                <li key={w.id} className="rounded-card border border-parchment-300 bg-parchment-50 p-5">
                  <p className="text-xs font-bold uppercase tracking-wider text-burgundy">
                    {w.kind} · {w.format.replace('_', ' ')} · {w.skill}
                  </p>
                  <h3 className="mt-1 font-serif text-xl font-semibold text-ink">{w.title}</h3>
                  <p className="mt-1.5 text-sm text-muted">{w.description}</p>
                  <p className="mt-3 text-xs text-muted">
                    {w.display_name} · {dateTime(w.starts_at)} · {w.minutes} min · {w.seats} seat(s) left
                  </p>
                  <Link to="/workshops" className="mt-3 inline-block text-xs font-bold text-burgundy hover:underline">
                    View & book in Workshops →
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Approved Classical Dance Instructors */}
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 font-serif text-2xl font-semibold text-ink">
              <Users className="h-5 w-5 text-burgundy" aria-hidden="true" /> Platform-Approved Dance Instructors
            </h2>
            <Link to="/artisans?domain=dance" className="text-sm font-semibold text-burgundy hover:underline">
              Open Practitioner Directory →
            </Link>
          </div>
          {instructors.length === 0 ? (
            <p className="rounded-card border border-parchment-300 bg-parchment-50 p-5 text-sm text-muted">
              No verified classical dance instructor profiles are published yet. Parampara Proof never fabricates
              verified instructor credentials—practitioners apply through the standard verification review workflow.
            </p>
          ) : (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {instructors.map((inst) => (
                <li key={inst.user_id} className="rounded-card border border-parchment-300 bg-white p-4">
                  <p className="text-[0.7rem] font-bold uppercase tracking-wider text-burgundy">
                    {inst.practitioner_category || 'Classical Dance Instructor'}
                  </p>
                  <h3 className="mt-1 font-serif text-xl font-semibold text-ink">{inst.display_name}</h3>
                  <p className="text-xs text-muted">{inst.region || 'India'} · Language: {inst.language.toUpperCase()}</p>
                  <Link to={`/craftspeople/${inst.user_id}`} className="mt-3 inline-block text-xs font-bold text-burgundy hover:underline">
                    View Profile →
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
