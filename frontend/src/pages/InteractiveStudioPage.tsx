import { useRef, useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowRight, Check, Paintbrush } from 'lucide-react'
import { Link, useParams, useSearchParams } from 'react-router-dom'
import { Button, Chip, ErrorState, LinkButton, Skeleton } from '../components/ui/basic'
import { SaveStudioPack } from '../components/OfflineLearning'
import { usePilotIntervention } from '../components/PilotIntervention'
import { ColouringDesk } from '../components/studio/ColouringDesk'
import { Demonstration, ProjectDiagram } from '../components/studio/Demonstration'
import { DrawingDesk } from '../components/studio/DrawingDesk'
import type { Project, ProjectStep } from '../components/studio/art'
import { apiFetch } from '../lib/api'
import { useAuth } from '../lib/auth'
import { useApi, usePageTitle } from '../lib/hooks'
import { useLanguage } from '../lib/language'
import { readJSON, writeJSON, removeKey } from '../lib/storage'
import { jsonInit } from '../lib/upload'

const API = '/api/guided-projects'
const FORMS = [['madhubani', 'Madhubani'], ['warli', 'Warli'], ['gond', 'Gond'], ['pattachitra', 'Pattachitra'], ['kalamkari', 'Kalamkari'], ['pottery', 'Pottery']]
const nameOf = (slug: string) => FORMS.find(([id]) => id === slug)?.[1] ?? slug
type Progress = Record<string, { done: boolean; note: string }>
type CoachReply = { text: string; source: 'local' | 'external' | 'local_fallback'; step_title: string; references: Project['sources'] }

function StepCoach({ project, step }: { project: Project; step: ProjectStep }) {
  const [question, setQuestion] = useState('')
  const [history, setHistory] = useState<{ question: string; reply: CoachReply }[]>([])
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  async function ask(text: string) {
    setBusy(true)
    setStatus('')
    try {
      const reply = await apiFetch<CoachReply>(`${API}/${project.id}/steps/${step.id}/coach`, jsonInit('POST', { question: text }), 60000)
      setHistory((turns) => [...turns.slice(-5), { question: text, reply }])
      setQuestion('')
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Art Coach is unavailable. Use the step instructions to keep practising.')
    } finally { setBusy(false) }
  }
  return <details className="rounded-card border border-parchment-400 bg-parchment-50 p-4">
    <summary className="cursor-pointer font-semibold text-forest">Art Coach · {step.title}</summary>
    <div className="mt-4 space-y-3">
      <p className="text-sm text-muted">Guidance in English based on the current exercise.</p>
      <div className="flex flex-wrap gap-2">
        {['Explain this step', 'Why is this pattern used?', 'What materials do I need?', 'Give me an easier exercise', 'What comes next?'].map((text) =>
          <Button key={text} variant="outline" disabled={busy} onClick={() => void ask(text)}>{text}</Button>)}
      </div>
      <div role="log" aria-label="Step Coach conversation" className="space-y-3">
        {history.map((item, index) => <div key={index} className="rounded-control bg-parchment-200 p-3 text-sm">
          <p className="font-semibold">{item.question}</p><p className="my-2 whitespace-pre-line">{item.reply.text}</p>
          <p className="text-muted">{item.reply.source === 'external' ? 'AI Coach' : item.reply.source === 'local_fallback' ? 'AI unavailable · Local guidance' : 'Local guidance'} · {item.reply.step_title} and project readings</p>
          <ul>{item.reply.references.map((source) => <li key={source.url}><a className="editorial-link" href={source.url}>{source.title}</a></li>)}</ul>
        </div>)}
      </div>
      <form className="flex flex-wrap items-end gap-2" onSubmit={(event: FormEvent) => {
        event.preventDefault()
        if (question.trim() && !busy) void ask(question.trim())
      }}>
        <label className="grid min-w-[15rem] flex-1 gap-1 text-sm font-semibold">Your question
          <input className="min-h-11 rounded-control border border-parchment-400 bg-white px-3" value={question} maxLength={300} onChange={(e) => setQuestion(e.target.value)} />
        </label>
        <Button type="submit" disabled={!question.trim() || busy}>{busy ? 'Looking up guidance…' : 'Ask Coach'}</Button>
      </form>
      {status && <p role="status" className="text-sm text-terracotta-dark">{status}</p>}
    </div>
  </details>
}

function ProjectWorkspace({ project, initial, account, related }: { project: Project; initial: Progress; account?: number; related?: Project }) {
  const key = `pp:studio:${account ?? 'guest'}:${project.id}:v${project.version}`
  const [progress, setProgress] = useState<Progress>(() => account ? initial : readJSON(`${key}:progress`, {}))
  const [index, setIndex] = useState(() => Math.max(0, project.steps.findIndex((step) => !(account ? initial : readJSON<Progress>(`${key}:progress`, {}))[step.id]?.done)))
  const [mode, setMode] = useState<'drawing' | 'colouring' | 'physical'>(project.mode)
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const [reset, setReset] = useState(false)
  const heading = useRef<HTMLHeadingElement>(null)
  const { tutorial, busy: checkingPilot } = usePilotIntervention()
  const step = project.steps[index]
  const doneCount = project.steps.filter((item) => progress[item.id]?.done).length

  function selectStep(next: number) {
    setIndex(next)
    setStatus('')
    requestAnimationFrame(() => heading.current?.focus({ preventScroll: true }))
  }

  async function save(update: Partial<Progress[string]>) {
    setBusy(true)
    try {
      const fallback = { ...(progress[step.id] ?? { done: false, note: '' }), ...update }
      const value = account
        ? await apiFetch<Progress[string]>(`${API}/${project.id}/progress/${step.id}`, jsonInit('PATCH', update))
        : fallback
      const next = { ...progress, [step.id]: value }
      setProgress(next)
      setStatus(!account && !writeJSON(`${key}:progress`, next) ? 'Progress is available until this tab closes.' : 'Progress saved.')
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Progress could not be saved.')
    } finally { setBusy(false) }
  }

  async function restart() {
    setBusy(true)
    try {
      if (account) await apiFetch(`${API}/${project.id}/progress`, { method: 'DELETE' })
      else removeKey(`${key}:progress`)
      setProgress({})
      setReset(false)
      selectStep(0)
      setStatus('Step progress and reflections cleared.')
    } catch (error) {
      setStatus(error instanceof Error ? error.message : 'Progress could not be cleared.')
    } finally { setBusy(false) }
  }

  return <>
    <div className="grid gap-7 border-b border-parchment-400 pb-7 lg:grid-cols-[1.15fr_.85fr]">
      <header className="self-center">
        <Link to={`/interactive-studio?art=${project.art_form}`} className="editorial-link inline-flex items-center gap-2 text-sm"><ArrowLeft size={16} /> Guided projects</Link>
        <p className="eyebrow mt-4">{nameOf(project.art_form)} · {project.difficulty} · {project.minutes} min</p>
        <h1 className="mt-2 text-4xl font-semibold text-forest sm:text-6xl">{project.title}</h1>
        <p className="mt-3 text-lg">{project.objective}</p>
        <p className="mt-2 text-sm text-muted">{project.context}</p>
        <p className="mt-4 text-sm"><strong>Materials</strong> · {project.materials.join(' · ')}</p>
      </header>
      <figure className="overflow-hidden rounded-card border border-parchment-400 bg-parchment-50">
        <ProjectDiagram project={project} label={`Finished study for ${project.title}`} />
        <figcaption className="px-4 py-2 text-sm text-muted">{project.mode === 'physical' ? 'Process overview' : 'Finished example'} · Original teaching diagram</figcaption>
      </figure>
    </div>
    <section className="mt-6" aria-label="Project roadmap">
      <h2 className="text-2xl font-semibold text-forest">Project roadmap</h2>
      <p className="mt-1 text-sm text-muted">{doneCount} of {project.steps.length} steps complete. Follow the sequence or revisit any step.</p>
      <ol className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
        {project.steps.map((item, i) => <li key={item.id}>
          <button type="button" aria-current={index === i ? 'step' : undefined} onClick={() => selectStep(i)} disabled={busy}
            className={`flex h-full min-h-12 w-full items-center gap-2 rounded-control border px-3 py-2 text-left text-sm ${i === index ? 'border-forest bg-forest text-white' : 'border-parchment-400 bg-parchment-50'}`}>
            {progress[item.id]?.done ? <Check aria-label="Complete" size={17} className="shrink-0" /> : <span className="shrink-0">{i + 1}.</span>}
            <span>{item.title}</span>
          </button>
        </li>)}
      </ol>
    </section>
    <div className="mt-6 grid items-start gap-5 lg:grid-cols-[1.4fr_1fr]">
      <Demonstration key={step.id} project={project} index={index} />
      <section className="space-y-3 rounded-card border border-parchment-400 bg-parchment-50 p-4 sm:p-5">
        <p className="eyebrow">Step {index + 1} of {project.steps.length}</p>
        <h2 ref={heading} tabIndex={-1} className="text-3xl font-semibold text-forest">{step.title}</h2>
        <p>{step.instruction}</p>
        <p className="text-sm"><strong>Practice tip</strong> · {step.pitfall}</p>
        <p className="border-l-4 border-ochre pl-3 text-sm"><strong>Self-check</strong> · {step.check}</p>
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => void save({ done: !progress[step.id]?.done })} disabled={busy}>
            {progress[step.id]?.done ? 'Mark incomplete' : 'Mark step complete'}
          </Button>
          {index > 0 && <Button variant="outline" disabled={busy} onClick={() => selectStep(index - 1)}>Previous</Button>}
          {index + 1 < project.steps.length && <Button variant="outline" disabled={busy} onClick={() => selectStep(index + 1)}>Next step <ArrowRight size={16} /></Button>}
        </div>
        <p role="status" className="text-sm text-muted">{status}</p>
      </section>
    </div>
    <div className="mt-5 grid items-start gap-5 lg:grid-cols-[1.4fr_1fr]">
      <section className="min-w-0 space-y-3 rounded-card border border-parchment-400 bg-parchment-50 p-4 sm:p-5">
        <h2 className="text-2xl font-semibold text-forest">Practice desk</h2>
        {project.mode === 'drawing' && <div className="flex flex-wrap gap-2" aria-label="Practice mode">
          <Chip active={mode === 'drawing'} onClick={() => setMode('drawing')}>Drawing</Chip>
          <Chip active={mode === 'colouring'} onClick={() => setMode('colouring')}>Colouring</Chip>
          <Chip active={mode === 'physical'} onClick={() => setMode('physical')}>Paper and materials</Chip>
        </div>}
        {project.mode === 'drawing' && <>
          <div hidden={mode !== 'drawing'}><DrawingDesk project={project} storageKey={`${key}:drawing`} allowAnalysis={!tutorial && !checkingPilot} /></div>
          <div hidden={mode !== 'colouring'}><ColouringDesk project={project} storageKey={`${key}:colouring`} /></div>
        </>}
        {mode === 'physical' && <>
          <p className="text-sm text-muted">{project.mode === 'physical' ? 'Make the piece with the listed materials and use each diagram as a checkpoint.' : 'Follow the demonstration with your own paper and materials.'} Write a reflection after each step.</p>
          {['warli', 'madhubani', 'gond', 'pattachitra'].includes(project.art_form) && !tutorial &&
            <LinkButton variant="outline" to={`/analyse?art_form=${project.art_form}`}>Upload a finished artwork for feedback</LinkButton>}
          <Reflection key={step.id} initial={progress[step.id]?.note ?? ''} disabled={busy} save={(note) => void save({ note })} />
        </>}
      </section>
      <aside className="min-w-0 space-y-4">
        {!tutorial && !checkingPilot && <StepCoach key={step.id} project={project} step={step} />}
        <details className="rounded-card border border-parchment-400 bg-parchment-50 p-4">
          <summary className="cursor-pointer font-semibold text-forest">Sources and teaching credits</summary>
          <p className="my-2 text-sm">{project.author} · {project.review}</p>
          <ul className="space-y-1 text-sm">{project.sources.map((source) => <li key={source.url}><a className="editorial-link" href={source.url}>{source.title}</a></li>)}</ul>
        </details>
        {doneCount === project.steps.length && <div className="space-y-2 rounded-card bg-forest/10 p-4">
          <h2 className="text-xl font-semibold text-forest">Project complete</h2>
          {related && <Link className="editorial-link" to={`/interactive-studio/${related.id}`}>Next project · {related.title}</Link>}
          <p><Link className="editorial-link" to={`/learn?art_form=${project.art_form}`}>Continue learning {nameOf(project.art_form)}</Link></p>
        </div>}
        {Object.keys(progress).length > 0 && <div>
          {reset ? <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => setReset(false)}>Keep progress</Button>
            <Button disabled={busy} onClick={() => void restart()}>Clear steps and reflections</Button></div> :
            <Button variant="ghost" onClick={() => setReset(true)}>Reset step progress</Button>}
        </div>}
      </aside>
    </div>
  </>
}

function Reflection({ initial, disabled, save }: { initial: string; disabled: boolean; save: (note: string) => void }) {
  const [note, setNote] = useState(initial)
  return <form className="space-y-2" onSubmit={(event) => { event.preventDefault(); save(note) }}>
    <label className="grid gap-1 text-sm font-semibold">Private reflection
      <textarea className="w-full rounded-control border border-parchment-400 bg-white p-3" value={note} maxLength={1000} rows={3} onChange={(e) => setNote(e.target.value)} />
    </label>
    <Button type="submit" variant="outline" disabled={disabled}>Save reflection</Button>
  </form>
}

export default function InteractiveStudioPage() {
  const { projectId } = useParams()
  const [search, setSearch] = useSearchParams()
  const { user, loading: authLoading } = useAuth()
  const { t } = useLanguage()
  const catalogue = useApi<{ projects: Project[] }>(API)
  const project = catalogue.data?.projects.find((item) => item.id === projectId)
  const progress = useApi<Progress>(user && projectId ? `${API}/${encodeURIComponent(projectId)}/progress?account=${user.id}` : null)
  usePageTitle(project?.title ?? t('Interactive Art Studio'))
  const filter = search.get('art') ?? 'all'
  const projects = catalogue.data?.projects.filter((item) => filter === 'all' || item.art_form === filter)
  return <div className="container-page pb-14 pt-8 sm:pt-12">
    {catalogue.error && <ErrorState message={catalogue.error.message} onRetry={catalogue.reload} />}
    {catalogue.loading && <Skeleton className="h-64" />}
    {projectId && !catalogue.loading && !catalogue.error && (project
      ? (authLoading || progress.loading ? <Skeleton className="h-64" /> : progress.error
        ? <ErrorState message={progress.error.message} onRetry={progress.reload} />
        : <ProjectWorkspace key={`${project.id}:${user?.id ?? 'guest'}`} project={project} account={user?.id}
          initial={progress.data ?? {}} related={catalogue.data?.projects.find((item) => item.id !== project.id && item.art_form === project.art_form)} />)
      : <p>This project is unavailable. <Link className="editorial-link" to="/interactive-studio">All guided projects</Link></p>)}
    {!projectId && <>
      <header className="max-w-3xl border-b border-ochre pb-6">
        <p className="eyebrow"><Paintbrush size={15} aria-hidden="true" /> Guided projects</p>
        <h1 className="mt-2 text-4xl font-semibold text-forest sm:text-6xl">{t('Interactive Art Studio')}</h1>
        <p className="mt-3 max-w-xl text-muted">Follow illustrated steps and practise on paper, with clay, or at the digital drawing desk.</p>
        <SaveStudioPack />
      </header>
      <nav aria-label="Filter projects by tradition" className="my-5 flex flex-wrap gap-2">
        {[['all', 'All traditions'], ...FORMS].map(([id, name]) => <Chip active={filter === id} key={id} onClick={() => setSearch(id === 'all' ? {} : { art: id })}>{name}</Chip>)}
      </nav>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {projects?.map((item) => <Link key={item.id} to={`/interactive-studio/${item.id}`}
          className="group overflow-hidden rounded-card border border-parchment-400 bg-parchment-50 hover:border-terracotta">
          <ProjectDiagram project={item} label={`Finished example for ${item.title}`} />
          <div className="p-4">
            <p className="eyebrow">{nameOf(item.art_form)} · {item.minutes} min</p>
            <h2 className="mt-1 text-2xl font-semibold text-forest group-hover:text-terracotta-dark">{item.title}</h2>
            <p className="mt-1 text-sm text-muted">{item.objective}</p>
          </div>
        </Link>)}
      </div>
      {projects?.length === 0 && <p>No guided projects match this tradition.</p>}
    </>}
  </div>
}
