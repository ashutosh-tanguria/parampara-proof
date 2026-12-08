import { PracticeJournal } from '../components/PracticeJournal'
import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Palette, User } from 'lucide-react'
import { Badge, Card, EmptyState, LinkButton } from '../components/ui/basic'
import { Tabs } from '../components/ui/Tabs'
import { ResponsiveImage } from '../components/ResponsiveImage'
import { useArtForms } from '../lib/artForms'
import { useAuth } from '../lib/auth'
import { analysisHistoryKey, savedArtKey, useApi, usePageTitle } from '../lib/hooks'
import { readJSON } from '../lib/storage'
import { useLearning } from '../lib/learning'
import type { HistoryEntry, LessonsPayload } from '../types'

export default function PortfolioPage() {
  usePageTitle('My Portfolio')
  const { forms } = useArtForms()
  const [tab, setTab] = useState('analysed')
  const [tradition, setTradition] = useState('')
  const { user, loading } = useAuth()
  const { progress } = useLearning()
  const { data: lessonData } = useApi<LessonsPayload>('/api/lessons')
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
    <EmptyState icon={<Palette className="h-10 w-10" aria-hidden="true" />} title="No analyses yet" text="Upload a painting to see it here." action={<LinkButton to="/analyse">Upload Your Artwork</LinkButton>} />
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

  return (
    <div className="container-page py-8">
      <div className="mb-6 flex items-center gap-4">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-forest text-white"><User className="h-8 w-8" aria-hidden="true" /></div>
        <div>
          <h1 className="text-3xl font-semibold text-forest">{user?.display_name ?? 'Guest'}</h1>
          <p className="text-sm text-muted">{user ? 'Your lesson progress follows your account. The list of artwork reviews is stored in this browser. Uploaded images are temporary.' : 'Your lesson progress and artwork history stay in this browser. Uploaded images are temporary.'}</p>
        </div>
      </div>
      <div className="mb-4 flex flex-wrap gap-3">
        <LinkButton to={study ? `/chat?art_form=${study.art_form}&lesson=${study.id}` : '/chat'} variant="outline">Plan my next practice</LinkButton>
        {recent && earlier && <LinkButton to="/chat" state={{ art_form: recent.art_form, analysis_id: recent.id, previous_analysis_id: earlier.id }}
          variant="ghost">Compare private practice with the coach</LinkButton>}
      </div>
      {history.length > 0 && <label className="mb-3 flex min-h-11 items-center gap-3">Filter analyses
        <select className="min-h-11 rounded-control border border-ochre bg-parchment-50 px-2" value={tradition} onChange={(event) => setTradition(event.target.value)}>
          <option value="">All traditions</option>
          {forms.map((form) => <option key={form.slug} value={form.slug}>{form.name}</option>)}
        </select>
      </label>}
      <Tabs
        label="Portfolio sections"
        value={tab}
        onChange={setTab}
        items={[
          { id: 'analysed', label: `Analysed (${history.length})`, content: analysed },
          { id: 'saved', label: `Saved art forms (${saved.length})`, content: savedPanel },
          { id: 'lessons', label: `Lessons (${trackedLessons.length})`, content: trackedLessons.length ? <ul className="space-y-2">
            {trackedLessons.map((lesson) => <li key={lesson.id} className="flex flex-wrap items-center gap-2 border-b border-parchment-300">
              <Link className="editorial-link mr-auto" to={`/learn/${lesson.id}`}>{lesson.title}</Link>
              {progress[lesson.id]?.saved && <Badge tone="neutral">Saved</Badge>}
              {progress[lesson.id]?.completed && <Badge tone="forest">Complete</Badge>}
              {progress[lesson.id]?.practised && <Badge tone="ochre">Practised</Badge>}
            </li>)}
          </ul> : <EmptyState title="Your learning starts here" text="Open a lesson to see it in this list." action={<LinkButton to="/learn">Find a lesson</LinkButton>} /> },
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
