import { useEffect, useRef } from 'react'
import { ArrowRight, Bookmark, Check, Clock } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { ArtCredit, REFERENCE_SLUG } from '../components/ArtCredit'
import { usePilotIntervention } from '../components/PilotIntervention'
import { PracticeCanvas } from '../components/PracticeCanvas'
import { ResponsiveImage } from '../components/ResponsiveImage'
import { TechniqueDiagram } from '../components/TechniqueDiagram'
import { Button, ErrorState, LinkButton, Skeleton } from '../components/ui/basic'
import { useApi, usePageTitle } from '../lib/hooks'
import { useLanguage } from '../lib/language'
import { useLearning } from '../lib/learning'
import type { Lesson, LessonsPayload } from '../types'

export default function LessonPage() {
  const { t } = useLanguage()
  const { tutorial } = usePilotIntervention()
  const { id = '' } = useParams()
  const [params] = useSearchParams()
  const { data, loading, error, reload } = useApi<Lesson>(`/api/lessons/${encodeURIComponent(id)}`)
  const { data: catalogue } = useApi<LessonsPayload>('/api/lessons')
  const { progress, update, saving, authLoading, problem, retry } = useLearning()
  const visited = useRef('')
  usePageTitle(loading ? 'Lesson' : data?.title ?? 'Lesson')

  useEffect(() => {
    if (authLoading || loading || !data || visited.current === data.id) return
    visited.current = data.id
    void update(data.id, { viewed: true })
  }, [authLoading, loading, data, update])

  if (loading) return <div className="container-page py-12"><Skeleton className="h-72" /></div>
  if (error?.status === 404) return <div className="container-page py-12"><h1 className="text-3xl">Lesson unavailable</h1><Link className="editorial-link" to="/learn">See all learning paths</Link></div>
  if (error || !data) return <div className="container-page py-12"><ErrorState message={error?.message ?? 'Could not load the lesson.'} onRetry={reload} /></div>

  const record = progress[data.id] ?? {}
  const path = catalogue?.lessons.filter((lesson) => lesson.art_form === data.art_form) ?? []
  const next = path[path.findIndex((lesson) => lesson.id === data.id) + 1]
  const reference = REFERENCE_SLUG[data.art_form]
  const context = `art_form=${data.art_form}&lesson=${data.id}`
  const practice = params.get('practice') === '1'
  return <div className="container-page py-8 sm:py-12">
    <nav aria-label="Breadcrumb" className="flex flex-wrap gap-3 text-sm font-semibold text-muted">
      <Link to="/learn" className="underline">Learn</Link><span aria-hidden="true">/</span><Link to={`/learn?art_form=${data.art_form}`} className="capitalize underline">{data.art_form}</Link>
    </nav>
    <header className="max-w-4xl border-b border-ochre pb-6 pt-5">
      <p className="eyebrow">{data.stage} · Introductory · English</p>
      <h1 className="mt-2 text-4xl font-semibold tracking-tight text-forest sm:text-6xl">{data.title}</h1>
      <p className="mt-4 text-lg text-muted">{data.summary}</p>
      <p className="mt-3 flex items-center gap-2 text-sm"><Clock size={16} aria-hidden="true" /> About {data.minutes} minutes</p>
      <div className="mt-5 flex flex-wrap gap-2">
        <Button variant="outline" disabled={saving} aria-pressed={!!record.saved} onClick={() => void update(id, { saved: !record.saved })}><Bookmark size={17} aria-hidden="true" />{record.saved ? 'Saved' : t('Save lesson')}</Button>
        <Button variant="dark" disabled={saving} aria-pressed={!!record.completed} onClick={() => void update(id, { completed: !record.completed })}><Check size={17} aria-hidden="true" />{record.completed ? 'Lesson complete' : t('Mark lesson complete')}</Button>
      </div>
      {problem && <p className="mt-2 text-sm text-terracotta-text" role="status">{problem} <button type="button" onClick={retry} className="underline">Reload progress</button></p>}
    </header>
    <div className="mt-8 grid items-start gap-8 lg:grid-cols-[1.35fr_1fr]">
      <article className="min-w-0 space-y-8">
        <section><h2 className="text-2xl font-semibold text-forest">Materials</h2><ul className="mt-3 list-disc space-y-1 pl-5">{data.materials.map((item) => <li key={item}>{item}</li>)}</ul></section>
        <section><h2 className="text-2xl font-semibold text-forest">Step by step</h2><ol className="mt-4 list-decimal space-y-4 pl-6 marker:font-bold marker:text-terracotta-text">{data.steps.map((step) => <li className="border-b border-parchment-300 pb-4 pl-2 leading-7" key={step}>{step}</li>)}</ol></section>
        <section><h2 className="text-2xl font-semibold text-forest">Technique check</h2><p className="mt-2 leading-7">{data.technique_note}</p></section>
        <section id="practice" className="space-y-3 border-y border-ochre py-5">
          <h2 className="text-2xl font-semibold text-forest">Your practice task</h2><p>{data.practice}</p>
          {practice && data.art_form !== 'pottery' && <PracticeCanvas key={data.id} lesson={data} allowAnalysis={!tutorial} />}
          <div className="flex flex-wrap gap-2">
            {!practice && data.art_form !== 'pottery' && <LinkButton variant="dark" to="?practice=1#practice">Open drawing workspace</LinkButton>}
            {!tutorial && <LinkButton variant="ghost" to={`/chat?${context}`} state={{ practice: true }}>Get practice guidance</LinkButton>}
            <Button variant="outline" disabled={saving} aria-pressed={!!record.practised} onClick={() => void update(id, { practised: !record.practised })}>{record.practised ? 'Practice complete' : 'Mark practice complete'}</Button>
            {!tutorial && data.automated_supported && <LinkButton variant="outline" to={`/analyse?${context}`}>Upload your study</LinkButton>}
          </div>
        </section>
      </article>
      <aside className="min-w-0 space-y-5">
        <TechniqueDiagram artForm={data.art_form} />
        {reference && <figure className="border border-parchment-300 bg-parchment-50">
          <ResponsiveImage slug={reference} ratio="7 / 5" imgClassName="!object-contain" sizes="(min-width:1024px) 500px, 92vw" />
          <figcaption className="p-4 text-sm"><strong>Reference artwork</strong><br /><ArtCredit slug={reference} /></figcaption>
        </figure>}
        <section><h2 className="text-xl font-semibold text-forest">Reading and references</h2><ul className="mt-2 space-y-2 text-sm">{data.sources.map((source) => <li key={source.url}><a href={source.url} className="underline">{source.title}</a></li>)}</ul></section>
        {!tutorial && <LinkButton variant="outline" to={`/chat?${context}`}>Ask the Art Coach</LinkButton>}
        {next && <Link className="editorial-link" to={`/learn/${next.id}`}>Next lesson · {next.title} <ArrowRight size={17} aria-hidden="true" /></Link>}
      </aside>
    </div>
  </div>
}
