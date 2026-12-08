import { SaveLessonPack } from '../components/OfflineLearning'
import { ArrowRight, BookOpen, Check } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { ResponsiveImage } from '../components/ResponsiveImage'
import { Badge, ErrorState, LinkButton, Skeleton } from '../components/ui/basic'
import { useArtForms } from '../lib/artForms'
import { useApi, usePageTitle } from '../lib/hooks'
import { useLanguage } from '../lib/language'
import { useLearning } from '../lib/learning'
import type { Lesson, LessonsPayload } from '../types'

function LessonRow({ lesson, complete }: { lesson: Lesson; complete: boolean }) {
  return <li>
    <Link className="group grid min-h-[78px] grid-cols-[1fr_auto] items-center gap-3 border-t border-parchment-300 px-1 py-3 hover:text-terracotta-dark" to={`/learn/${lesson.id}`}>
      <div><p className="text-xs font-semibold text-muted">{lesson.stage} · {lesson.minutes} min</p><h3 className="mt-1 text-xl font-semibold">{lesson.title}</h3><p className="mt-1 text-sm text-muted">{lesson.summary}</p></div>
      {complete ? <Check aria-label="Complete" className="text-forest" size={20} /> : <ArrowRight aria-hidden="true" className="text-terracotta-text" size={18} />}
    </Link>
  </li>
}

export default function LearnPage() {
  const { t, language } = useLanguage()
  usePageTitle(t('Learning paths'))
  const { data, error, loading, reload } = useApi<LessonsPayload>('/api/lessons')
  const { forms } = useArtForms()
  const { progress } = useLearning()
  const [params] = useSearchParams()
  const filtered = forms.filter((f) => !params.get('art_form') || f.slug === params.get('art_form'))
  const recent = data?.lessons.filter((lesson) => progress[lesson.id]?.viewed_at)
    .sort((a, b) => (progress[b.id].viewed_at ?? '').localeCompare(progress[a.id].viewed_at ?? ''))[0]

  return (
    <div className="container-page py-10 sm:py-14">
      <div className="max-w-3xl border-b border-ochre pb-6">
        <p className="eyebrow"><BookOpen size={15} aria-hidden="true" /> The practice studio</p>
        <h1 className="mt-2 text-4xl font-semibold tracking-tight text-forest sm:text-6xl" lang={language}>{t('Learning paths')}</h1>
        <div className="mt-4 flex flex-wrap items-center gap-3"><LinkButton to="/interactive-studio">{t('Interactive Art Studio')}</LinkButton><LinkButton variant="outline" to="/courses">{t('Courses')}</LinkButton><SaveLessonPack /></div>
        <p className="mt-3 max-w-xl text-muted">Make your way from a first mark to a finished study. Every path includes written instructions, diagrams and a practice task. Lessons are in English.</p>
      </div>
      {recent && <LinkButton className="mt-5" to={`/learn/${recent.id}`} variant="outline">Resume {recent.title} <ArrowRight size={16} aria-hidden="true" /></LinkButton>}
      <nav aria-label="Filter lessons by art form" className="my-6 flex flex-wrap gap-x-5 gap-y-1 text-sm font-semibold">
        <Link className="editorial-link" to="/learn" aria-current={!params.has('art_form') ? 'page' : undefined}>All art forms</Link>
        {forms.map((f) => <Link key={f.slug} className="editorial-link capitalize" aria-current={params.get('art_form') === f.slug ? 'page' : undefined} to={`/learn?art_form=${f.slug}`}>{f.slug}</Link>)}
      </nav>
      {error && <ErrorState message={error.message} onRetry={reload} />}
      {loading && <Skeleton className="h-64" />}
      {!loading && data && filtered.map((form) => {
        const lessons = data.lessons.filter((lesson) => lesson.art_form === form.slug)
        const completed = lessons.filter((lesson) => progress[lesson.id]?.completed).length
        return <section className="mb-9 grid gap-5 border-b border-parchment-400 pb-8 md:grid-cols-[1fr_1.6fr]" key={form.slug}>
          <div className="self-start">
            <ResponsiveImage slug={form.image_slug} ratio="3 / 2" sizes="(min-width:768px) 37vw, 92vw" imgClassName={['gond', 'pattachitra'].includes(form.slug) ? '!object-contain' : undefined} />
            <h2 className="mt-3 text-2xl font-semibold text-forest">{form.name}</h2>
            <p className="my-2 text-sm text-muted">{form.subtitle}</p>
            <Badge tone="forest">{completed} of {lessons.length} complete</Badge>
          </div>
          <ol>{lessons.map((lesson) => <LessonRow key={lesson.id} lesson={lesson} complete={!!progress[lesson.id]?.completed} />)}</ol>
        </section>
      })}
      {!loading && forms.length > 0 && !filtered.length && <p>There is no learning path for this selection. <Link className="underline" to="/learn">See all paths</Link>.</p>}
    </div>
  )
}
