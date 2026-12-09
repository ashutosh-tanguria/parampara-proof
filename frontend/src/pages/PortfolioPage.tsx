import { PracticeJournal } from '../components/PracticeJournal'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowRight, BookOpen, Camera, GraduationCap, Hand, Palette, User } from 'lucide-react'
import { Badge, Card, EmptyState, LinkButton } from '../components/ui/basic'
import { Tabs } from '../components/ui/Tabs'
import { ResponsiveImage } from '../components/ResponsiveImage'
import { useArtForms } from '../lib/artForms'
import { useAuth } from '../lib/auth'
import { analysisHistoryKey, savedArtKey, useApi, usePageTitle } from '../lib/hooks'
import { readJSON } from '../lib/storage'
import { useLearning } from '../lib/learning'
import type { DanceProgressSummary } from '../lib/mudra'
import type { HistoryEntry, LessonsPayload } from '../types'

export default function PortfolioPage() {
  usePageTitle('My Learning & Portfolio')
  const { forms } = useArtForms()
  const [tab, setTab] = useState('bharatanatyam')
  const [tradition, setTradition] = useState('')
  const { user, loading } = useAuth()
  const { progress } = useLearning()
  const { data: lessonData } = useApi<LessonsPayload>('/api/lessons')
  const { data: danceProgress } = useApi<DanceProgressSummary>('/api/mudra/progress')

  const history = loading ? [] : readJSON<HistoryEntry[]>(analysisHistoryKey(user?.id), [])
  const trackedLessons = lessonData?.lessons.filter((lesson) => progress[lesson.id]?.viewed_at || progress[lesson.id]?.saved || progress[lesson.id]?.completed || progress[lesson.id]?.practised).sort((a, b) =>
    (progress[b.id]?.viewed_at ?? '').localeCompare(progress[a.id]?.viewed_at ?? '')) ?? []
  const study = trackedLessons[0]
  const recent = history[0]
  const earlier = recent && history.find((item) => item.id !== recent.id && item.art_form === recent.art_form)
  const savedSlugs = loading ? [] : readJSON<string[]>(savedArtKey(user?.id), [])
  const saved = savedSlugs.map((s) => forms.find((f) => f.slug === s)).filter((f): f is NonNullable<typeof f> => !!f)

  const filteredHistory = history.filter((item) => !tradition || item.art_form === tradition)
  const analysed = filteredHistory.length ? (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {filteredHistory.map((h) => (
        <li key={h.id}>
          <Link to={`/analysis/${h.id}`} className="block">
            <Card className="overflow-hidden transition-shadow hover:shadow-warm-lg">
              <HistoryImage entry={h} />
              <div className="p-4">
                <p className="font-semibold">{h.target_name}</p>
                <p className="text-sm text-muted">{new Date(h.created_at).toLocaleString()}</p>
                {h.style_match !== null && <Badge tone="forest" className="mt-2">Style similarity {Math.round(h.style_match * 100)}%</Badge>}
              </div>
            </Card>
          </Link>
        </li>
      ))}
    </ul>
  ) : (
    <EmptyState icon={<Palette className="h-10 w-10" aria-hidden="true" />} title="No artwork analyses yet" text="Upload a painting to see it here." action={<LinkButton to="/analyse">Upload Your Artwork</LinkButton>} />
  )

  const savedPanel = saved.length ? (
    <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {saved.map((f) => (
        <li key={f.slug}>
          <Link to={`/art-forms/${f.slug}`}>
            <Card className="overflow-hidden">
              <ResponsiveImage slug={f.image_slug} ratio="4 / 3" sizes="(min-width: 1024px) 380px, 92vw" />
              <p className="p-3 font-semibold">{f.name}</p>
            </Card>
          </Link>
        </li>
      ))}
    </ul>
  ) : (
    <EmptyState title="Nothing saved yet" text="Use the Save button on an art form page." action={<LinkButton to="/art-forms" variant="outline">Explore Art Forms</LinkButton>} />
  )

  const bharatanatyamPanel = (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
        {[
          { label: 'Dance Lessons', value: `${danceProgress?.lessons_completed ?? 0} / ${danceProgress?.lessons_total ?? 12}` },
          {
            label: '3D Hasta Demos',
            value: `${danceProgress?.hasta_studio?.demos_completed ?? 0} / ${danceProgress?.hasta_studio?.animated_total ?? 14}`,
          },
          { label: 'Mudras Studied', value: `${danceProgress?.gestures_studied ?? 0} / ${danceProgress?.gestures_total ?? 50}` },
          { label: 'Studio Attempts', value: String(danceProgress?.practice_attempts ?? 0) },
          { label: 'Target Matches', value: String(danceProgress?.recognition_matches ?? 0) },
          { label: 'Quizzes Recorded', value: String(danceProgress?.quizzes_completed ?? 0) },
        ].map((item) => (
          <div key={item.label} className="rounded-card border border-burgundy/20 bg-burgundy-50/50 p-4">
            <p className="text-xs font-semibold text-burgundy">{item.label}</p>
            <p className="mt-1 font-serif text-2xl font-semibold text-burgundy-dark">{item.value}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap gap-3">
        <Link
          to={`/dance/bharatanatyam/hasta-studio/${danceProgress?.hasta_studio?.recommended_next ?? 'mayura'}`}
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-control bg-burgundy px-4 text-sm font-semibold text-white hover:bg-burgundy-dark"
        >
          <Hand className="h-4 w-4" aria-hidden="true" /> Open Hasta Studio (3D)
        </Link>
        <Link
          to={danceProgress?.next_lesson ? `/dance/bharatanatyam/learn?lesson=${danceProgress.next_lesson.id}` : '/dance/bharatanatyam/learn'}
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-control border border-burgundy/35 bg-parchment-50 px-4 text-sm font-semibold text-burgundy-dark hover:bg-burgundy-50"
        >
          <BookOpen className="h-4 w-4" aria-hidden="true" /> Continue Dance Curriculum
        </Link>
        <Link
          to="/dance/bharatanatyam/studio"
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-control border border-ochre bg-ochre-50 px-4 text-sm font-semibold text-ink hover:bg-ochre/20"
        >
          <Camera className="h-4 w-4 text-burgundy" aria-hidden="true" /> Open Mudra Studio
        </Link>
        <Link
          to="/dance/bharatanatyam/progress"
          className="inline-flex min-h-[42px] items-center gap-1.5 rounded-control border border-parchment-400 bg-white px-4 text-sm font-semibold text-ink hover:bg-parchment-200"
        >
          Full History & Saved Crops <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </div>

      {danceProgress && danceProgress.saved_mudras.length > 0 && (
        <div>
          <h3 className="font-serif text-lg font-semibold text-ink">Saved Mudras ({danceProgress.saved_mudras.length})</h3>
          <div className="mt-2 flex flex-wrap gap-2">
            {danceProgress.saved_mudras.map((m) => (
              <Link
                key={m.slug}
                to={`/dance/bharatanatyam/mudras/${m.slug}`}
                className="rounded-control border border-burgundy/25 bg-white px-3 py-1.5 text-xs font-semibold text-burgundy-dark hover:bg-burgundy-50"
              >
                {m.display_name} ({m.model_label})
              </Link>
            ))}
          </div>
        </div>
      )}

      {danceProgress && danceProgress.recent_attempts.length > 0 && (
        <div>
          <h3 className="font-serif text-lg font-semibold text-ink">Recent Mudra Practice</h3>
          <ul className="mt-2 divide-y divide-parchment-300 rounded-card border border-parchment-300 bg-white">
            {danceProgress.recent_attempts.slice(0, 5).map((a) => (
              <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                <span>
                  <strong className="text-burgundy-dark">{a.predicted_gesture || '—'}</strong>
                  {a.target_gesture && <span className="text-muted"> (target: {a.target_gesture})</span>}
                </span>
                <span className="text-xs text-muted">
                  {a.matched_target ? 'Target matched' : a.abstained ? 'Uncertain' : a.assessment_status.replace(/_/g, ' ')} ·{' '}
                  {new Date(a.created_at).toLocaleDateString()}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )

  return (
    <div className="container-page py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-ochre pb-5">
        <div className="flex items-center gap-4">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-forest text-white">
            <User className="h-8 w-8" aria-hidden="true" />
          </div>
          <div>
            <p className="eyebrow">My Learning · Visual Arts & Classical Dance</p>
            <h1 className="text-3xl font-semibold text-forest">{user?.display_name ?? 'Guest Learner'}</h1>
            <p className="text-sm text-muted">
              {user
                ? 'Your lessons, dance progress, courses, and practice records follow your account.'
                : 'Guest mode stores progress privately in this browser session. Static lessons remain readable offline; neural inference requires the local backend.'}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <LinkButton to="/courses" variant="outline"><GraduationCap className="h-4 w-4" aria-hidden="true" /> Courses</LinkButton>
          {user && <LinkButton to="/classrooms" variant="outline">Classrooms</LinkButton>}
          <LinkButton to={study ? `/chat?art_form=${study.art_form}&lesson=${study.id}` : '/chat'} variant="outline">
            AI Coach
          </LinkButton>
          {recent && earlier && (
            <LinkButton to="/chat" state={{ art_form: recent.art_form, analysis_id: recent.id, previous_analysis_id: earlier.id }} variant="ghost">
              Compare artwork practice
            </LinkButton>
          )}
        </div>
      </div>

      {tab === 'analysed' && history.length > 0 && (
        <label className="flex min-h-11 items-center gap-3">
          Filter artwork analyses
          <select className="min-h-11 rounded-control border border-ochre bg-parchment-50 px-2" value={tradition} onChange={(event) => setTradition(event.target.value)}>
            <option value="">All visual art traditions</option>
            {forms.map((form) => <option key={form.slug} value={form.slug}>{form.name}</option>)}
          </select>
        </label>
      )}

      <Tabs
        label="My Learning domains"
        value={tab}
        onChange={setTab}
        items={[
          {
            id: 'bharatanatyam',
            label: `Bharatanatyam (${danceProgress?.practice_attempts ?? 0} attempts)`,
            content: bharatanatyamPanel,
          },
          { id: 'analysed', label: `Visual Arts Analyses (${history.length})`, content: analysed },
          { id: 'saved', label: `Saved Art Forms (${saved.length})`, content: savedPanel },
          {
            id: 'lessons',
            label: `Art Lessons (${trackedLessons.length})`,
            content: trackedLessons.length ? (
              <ul className="space-y-2">
                {trackedLessons.map((lesson) => (
                  <li key={lesson.id} className="flex flex-wrap items-center gap-2 border-b border-parchment-300 pb-2">
                    <Link className="editorial-link mr-auto" to={`/learn/${lesson.id}`}>{lesson.title}</Link>
                    {progress[lesson.id]?.saved && <Badge tone="neutral">Saved</Badge>}
                    {progress[lesson.id]?.completed && <Badge tone="forest">Complete</Badge>}
                    {progress[lesson.id]?.practised && <Badge tone="ochre">Practised</Badge>}
                  </li>
                ))}
              </ul>
            ) : (
              <EmptyState icon={<Hand className="h-9 w-9" aria-hidden="true" />} title="Your visual art lessons start here" text="Open a lesson to track it in this list." action={<LinkButton to="/learn">Find a lesson</LinkButton>} />
            ),
          },
        ]}
      />
      <PracticeJournal />
    </div>
  )
}

function HistoryImage({ entry }: { entry: HistoryEntry }) {
  const [failed, setFailed] = useState(false)
  const expired = Date.now() - Date.parse(entry.created_at) >= 24 * 3600000
  if (failed || expired) return <p className="flex aspect-[4/3] items-center justify-center bg-parchment-200 p-4 text-sm text-muted">Artwork preview expired</p>
  return <img src={entry.image_url} alt="" loading="lazy" onError={() => setFailed(true)} className="aspect-[4/3] w-full bg-parchment-200 object-contain" />
}
