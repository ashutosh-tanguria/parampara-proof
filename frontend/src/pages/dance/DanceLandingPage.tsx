import { ArrowRight, BookOpen, Camera, Compass, GraduationCap, Hand, Sparkles, Trophy } from 'lucide-react'
import { Link } from 'react-router-dom'
import { DanceSubnav } from '../../components/dance/DanceSubnav'
import { DanceCoachWidget } from '../../components/dance/DanceCoachWidget'
import { useApi, usePageTitle } from '../../lib/hooks'
import type { DanceLessonsPayload, DanceProgressSummary } from '../../lib/mudra'

export default function DanceLandingPage() {
  usePageTitle('Bharatanatyam Dance & Mudra Learning')
  const { data: progress } = useApi<DanceProgressSummary>('/api/mudra/progress')
  const { data: curriculum } = useApi<DanceLessonsPayload>('/api/mudra/lessons')

  const hasStarted = Boolean(
    progress && (progress.lessons_completed > 0 || progress.practice_attempts > 0 || progress.gestures_studied > 0),
  )

  return (
    <div className="pb-16">
      <DanceSubnav />

      {/* Editorial Hero */}
      <section className="border-b border-burgundy/15 bg-gradient-to-b from-burgundy-50/70 to-parchment-100">
        <div className="container-page grid items-center gap-10 py-10 md:grid-cols-[1.05fr_0.95fr] md:py-14 lg:py-16">
          <div>
            <p className="flex items-center gap-2.5 text-[0.7rem] font-bold uppercase tracking-[0.16em] text-burgundy">
              <span className="inline-block h-2.5 w-2.5 rotate-45 border border-burgundy" aria-hidden="true" />
              Classical Dance · Tamil Nadu & South India
            </p>
            <h1 className="mt-4 font-serif text-4xl font-semibold leading-[1.06] tracking-tight text-burgundy-dark sm:text-5xl lg:text-6xl">
              Bharatanatyam.<br />
              <span className="text-terracotta-text">The Language of Mudras.</span>
            </h1>
            <p className="mt-4 max-w-xl text-base leading-7 text-muted lg:text-[1.05rem]">
              Study India’s classical hand-gesture vocabulary through structured lessons, a 50-class mudra
              encyclopedia, hand-localized camera and photo practice, and a grounded AI Dance Coach.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <Link
                to="/dance/bharatanatyam/hasta-studio"
                className="inline-flex min-h-[46px] items-center gap-2 rounded-control bg-burgundy px-5 text-sm font-semibold text-white transition-colors hover:bg-burgundy-dark"
              >
                <Hand className="h-4 w-4" aria-hidden="true" /> Open Hasta Studio (3D) <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                to="/dance/bharatanatyam/learn"
                className="inline-flex min-h-[46px] items-center gap-2 rounded-control border border-burgundy/35 bg-parchment-50 px-5 text-sm font-semibold text-burgundy-dark transition-colors hover:bg-burgundy-50"
              >
                Start Learning
              </Link>
              <Link
                to="/dance/bharatanatyam/studio"
                className="inline-flex min-h-[46px] items-center gap-2 rounded-control border border-ochre bg-ochre-50 px-5 text-sm font-semibold text-ink transition-colors hover:bg-ochre/20"
              >
                <Camera className="h-4 w-4 text-burgundy" aria-hidden="true" /> Open Mudra Studio
              </Link>
              <Link
                to="/dance/bharatanatyam/mudras"
                className="inline-flex min-h-[46px] items-center gap-2 rounded-control border border-parchment-400 bg-white px-4 text-sm font-semibold text-ink transition-colors hover:bg-parchment-200"
              >
                Explore All 50 Mudras
              </Link>
            </div>
            <p className="mt-5 rounded-control border border-ochre/60 bg-parchment-50 px-3.5 py-2.5 text-xs leading-relaxed text-muted">
              <strong className="text-ink">Honest AI scope:</strong> The V2 ensemble recognizes static hand gestures
              across 50 dataset labels (29 single-hand, 21 double-hand). It supports self-practice and recall, and
              does not evaluate complete choreography, footwork, or full-body dance performances.
            </p>
          </div>

          <figure className="min-w-0">
            <div className="overflow-hidden rounded-card border border-ochre/80 bg-parchment-50 shadow-warm">
              <img
                src="/dance/bharatanatyam-hero.webp"
                alt="Sunlit South Indian temple veranda with brass oil lamp, jasmine, and burgundy Kanjeevaram silk"
                width={1280}
                height={720}
                className="aspect-[16/10] w-full object-cover"
              />
            </div>
            <figcaption className="flex flex-wrap justify-between gap-2 border-b border-parchment-400 px-1 py-2.5 text-[0.72rem] text-muted">
              <span className="font-semibold text-ink">South Indian temple veranda & silk drape</span>
              <span>Decorative editorial artwork · Not an instructional mudra reference</span>
            </figcaption>
          </figure>
        </div>
      </section>

      {/* Continue Learning Banner */}
      {progress && (
        <section className="border-b border-parchment-300 bg-parchment-50 py-5" aria-label="Continue learning">
          <div className="container-page flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-6">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-burgundy">
                  {hasStarted ? 'Continue your Bharatanatyam journey' : 'Begin your learning record'}
                </p>
                <p className="mt-0.5 text-sm font-semibold text-ink">
                  Next lesson: {progress.next_lesson.title}
                </p>
              </div>
              <div className="flex flex-wrap gap-4 text-xs text-muted">
                <span><strong className="text-ink">{progress.lessons_completed}</strong>/{progress.lessons_total} lessons</span>
                <span><strong className="text-ink">{progress.gestures_studied}</strong>/{progress.gestures_total} mudras studied</span>
                <span><strong className="text-ink">{progress.practice_attempts}</strong> studio attempts</span>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <Link
                to={`/dance/bharatanatyam/learn?lesson=${progress.next_lesson.id}`}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-control bg-burgundy px-4 text-xs font-semibold text-white hover:bg-burgundy-dark"
              >
                {hasStarted ? 'Resume Lesson' : 'Start Module 1'} <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
              <Link
                to="/dance/bharatanatyam/progress"
                className="inline-flex min-h-[40px] items-center rounded-control border border-parchment-400 bg-white px-3.5 text-xs font-semibold text-ink hover:bg-parchment-200"
              >
                View Progress
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* Cultural Introduction & Single vs Double Hand Pathways */}
      <section className="container-page py-12 lg:py-16" aria-labelledby="mudra-pathways">
        <div className="max-w-3xl">
          <p className="text-[0.7rem] font-bold uppercase tracking-[0.16em] text-burgundy">Abhinaya Darpana Vocabulary</p>
          <h2 id="mudra-pathways" className="mt-2 font-serif text-3xl font-semibold text-burgundy-dark sm:text-4xl">
            Single-hand and double-hand gesture pathways
          </h2>
          <p className="mt-3 text-sm leading-7 text-muted sm:text-base">
            In Bharatanatyam, hand gestures (hastas or mudras) weave visual poetry alongside rhythm (nritta) and
            facial expression (abhinaya). Begin with foundational single-hand shapes before coordinating both hands in
            symmetrical double-hand gestures.
          </p>
        </div>

        <div className="mt-8 grid gap-6 md:grid-cols-2">
          <article className="flex flex-col justify-between rounded-card border border-burgundy/20 bg-parchment-50 p-6 shadow-warm">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-burgundy">Asamyuta Hastas · 29 Labels</p>
              <h3 className="mt-2 font-serif text-2xl font-semibold text-ink">Single-Hand Gestures</h3>
              <p className="mt-2 text-sm leading-6 text-muted">
                Build finger independence, palm alignment, and crisp visual silhouettes starting from Pathaka,
                Tripathaka, Ardhapathaka, Mushti, Sikharam, Alapadmam, and three tracked Katakamukha variants.
              </p>
            </div>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                to="/dance/bharatanatyam/mudras?type=single_hand"
                className="inline-flex min-h-[42px] items-center gap-1.5 text-sm font-bold text-burgundy underline-offset-4 hover:underline"
              >
                Browse 29 Single-Hand Mudras <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </article>

          <article className="flex flex-col justify-between rounded-card border border-ochre bg-parchment-50 p-6 shadow-warm">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.14em] text-terracotta-text">Samyuta Hastas · 21 Labels</p>
              <h3 className="mt-2 font-serif text-2xl font-semibold text-ink">Double-Hand Gestures</h3>
              <p className="mt-2 text-sm leading-6 text-muted">
                Coordinate both hands together in Anjali, Kapotham, Pushpaputa, Garuda, Matsya, Shivalinga, and Shanka.
                Mudra Studio preserves both hands in a single combined crop so their spatial relationship stays intact.
              </p>
            </div>
            <div className="mt-5 flex flex-wrap gap-3">
              <Link
                to="/dance/bharatanatyam/mudras?type=double_hand"
                className="inline-flex min-h-[42px] items-center gap-1.5 text-sm font-bold text-terracotta-text underline-offset-4 hover:underline"
              >
                Browse 21 Double-Hand Mudras <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </article>
        </div>
      </section>

      {/* Beginner 6-Module Curriculum */}
      <section className="border-y border-parchment-300 bg-parchment-200/70 py-12 lg:py-16" aria-labelledby="curriculum-heading">
        <div className="container-page">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p className="text-[0.7rem] font-bold uppercase tracking-[0.16em] text-burgundy">Structured Path</p>
              <h2 id="curriculum-heading" className="mt-2 font-serif text-3xl font-semibold text-burgundy-dark sm:text-4xl">
                Six-module beginner curriculum
              </h2>
            </div>
            <Link
              to="/dance/bharatanatyam/learn"
              className="inline-flex min-h-[44px] items-center gap-2 text-sm font-bold text-burgundy underline-offset-4 hover:underline"
            >
              Open full curriculum <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {(curriculum?.modules ?? []).map((mod) => {
              const modLessons = (curriculum?.lessons ?? []).filter((l) => l.module_id === mod.id)
              return (
                <Link
                  key={mod.id}
                  to={`/dance/bharatanatyam/learn?lesson=${modLessons[0]?.id ?? ''}`}
                  className="group rounded-card border border-parchment-400 bg-parchment-50 p-5 transition-colors hover:border-burgundy/50 hover:bg-white"
                >
                  <p className="text-xs font-bold uppercase tracking-wider text-burgundy">Module {mod.number}</p>
                  <h3 className="mt-1.5 font-serif text-xl font-semibold text-ink group-hover:text-burgundy-dark">
                    {mod.title}
                  </h3>
                  <p className="mt-2 text-sm leading-6 text-muted">{mod.summary}</p>
                  <p className="mt-3 text-xs font-semibold text-burgundy">{modLessons.length} structured lessons</p>
                </Link>
              )
            })}
          </div>
        </div>
      </section>

      {/* Interactive Practice Tools Grid */}
      <section className="container-page py-12 lg:py-16" aria-labelledby="studio-tools">
        <p className="text-[0.7rem] font-bold uppercase tracking-[0.16em] text-burgundy">Interactive Practice</p>
        <h2 id="studio-tools" className="mt-2 font-serif text-3xl font-semibold text-burgundy-dark sm:text-4xl">
          Practice with hand localization, camera & recall
        </h2>

        <div className="mt-7 grid gap-5 md:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-card border border-ochre bg-burgundy-50/50 p-5 shadow-warm">
            <Sparkles className="h-6 w-6 text-burgundy" aria-hidden="true" />
            <h3 className="mt-3 font-serif text-xl font-semibold text-burgundy-dark">Hasta Studio (3D)</h3>
            <p className="mt-2 text-sm leading-6 text-muted">
              Learn how to form a gesture one movement at a time with an interactive articulated 3D hand, gold finger
              highlights, Follow Along camera, and step-aware AI Coach.
            </p>
            <Link to="/dance/bharatanatyam/hasta-studio" className="mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-burgundy hover:underline">
              Launch Hasta Studio <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="rounded-card border border-parchment-300 bg-parchment-50 p-5">
            <Hand className="h-6 w-6 text-burgundy" aria-hidden="true" />
            <h3 className="mt-3 font-serif text-xl font-semibold text-ink">Mudra Studio</h3>
            <p className="mt-2 text-sm leading-6 text-muted">
              Practise and recognize a performed gesture via webcam or photo upload with MediaPipe hand localization,
              manual cropping, and the 50-class V2 ensemble.
            </p>
            <Link to="/dance/bharatanatyam/studio" className="mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-burgundy hover:underline">
              Launch Mudra Studio <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="rounded-card border border-parchment-300 bg-parchment-50 p-5">
            <Trophy className="h-6 w-6 text-terracotta-text" aria-hidden="true" />
            <h3 className="mt-3 font-serif text-xl font-semibold text-ink">Practice Challenges</h3>
            <p className="mt-2 text-sm leading-6 text-muted">
              Build lasting recall with flashcards, name-to-gesture challenges, similar-gesture comparisons, and
              knowledge quizzes—accessible even without a camera.
            </p>
            <Link to="/dance/bharatanatyam/practice" className="mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-burgundy hover:underline">
              Open Practice Challenges <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>

          <div className="rounded-card border border-parchment-300 bg-parchment-50 p-5">
            <BookOpen className="h-6 w-6 text-forest" aria-hidden="true" />
            <h3 className="mt-3 font-serif text-xl font-semibold text-ink">50-Class Encyclopedia</h3>
            <p className="mt-2 text-sm leading-6 text-muted">
              Search all 50 supported model labels by traditional name or alternative spelling, study step-by-step
              construction cues, and save mudras to revisit.
            </p>
            <Link to="/dance/bharatanatyam/mudras" className="mt-4 inline-flex items-center gap-1.5 text-sm font-bold text-burgundy hover:underline">
              Search 50 Mudras <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>

      {/* AI Dance Coach + Courses & Instructors */}
      <section className="container-page grid gap-8 lg:grid-cols-[1.15fr_0.85fr]">
        <div>
          <div className="mb-3 flex items-center gap-2">
            <Sparkles className="h-5 w-5 text-burgundy" aria-hidden="true" />
            <h2 className="font-serif text-2xl font-semibold text-burgundy-dark">Ask the AI Dance Coach</h2>
          </div>
          <DanceCoachWidget />
        </div>

        <aside className="overflow-hidden rounded-card border border-ochre bg-parchment-50 shadow-warm">
          <img
            src="/dance/bharatanatyam-ghungroo.webp"
            alt="Traditional brass Bharatanatyam ghungroo ankle bells resting on burgundy silk"
            width={960}
            height={720}
            className="aspect-[16/10] w-full object-cover"
          />
          <div className="space-y-3 p-6">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-burgundy">Instructors & Courses</p>
            <h2 className="font-serif text-2xl font-semibold text-ink">Learn with Classical Dance Instructors</h2>
            <p className="text-sm leading-6 text-muted">
              Discover Bharatanatyam courses, workshops, and one-to-one mentorship offered by verified classical dance
              instructors within Parampara Proof’s shared practitioner ecosystem.
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              <Link
                to="/dance/bharatanatyam/courses"
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-control bg-burgundy px-4 text-sm font-semibold text-white hover:bg-burgundy-dark"
              >
                <GraduationCap className="h-4 w-4" aria-hidden="true" /> Explore Dance Courses
              </Link>
              <Link
                to="/artisans?domain=dance"
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-control border border-burgundy/30 bg-white px-4 text-sm font-semibold text-burgundy-dark hover:bg-burgundy-50"
              >
                <Compass className="h-4 w-4" aria-hidden="true" /> Dance Instructors
              </Link>
            </div>
          </div>
        </aside>
      </section>
    </div>
  )
}
