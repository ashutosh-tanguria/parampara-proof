import { useState } from 'react'
import { Link } from 'react-router-dom'
import { apiFetch } from '../lib/api'
import { useLearning } from '../lib/learning'
import { useLanguage } from '../lib/language'
import { jsonInit } from '../lib/upload'
import { Button } from './ui/basic'
import type { HybridReport, Teaching } from '../types'

function Readings({ item }: { item: Teaching }) {
  return <details className="mt-3">
    <summary className="min-h-11 cursor-pointer py-2 font-semibold">{item.title}</summary>
    <p lang="en" className="whitespace-pre-line">{item.text}</p>
    <ul className="mt-2 space-y-2">{item.sources.map((source) =>
      <li key={source.url}><a className="underline" href={source.url}>{source.title}</a></li>)}</ul>
  </details>
}

export function HybridAnalysis({ id, report }: { id: string; report: HybridReport }) {
  const { t } = useLanguage()
  const { update, saving, progress, problem } = useLearning()
  const [consent, setConsent] = useState(false)
  const [pending, setPending] = useState(false)
  const [explanation, setExplanation] = useState<{ explanation: string; teaching: Teaching } | null>(null)
  const [failed, setFailed] = useState(false)

  async function enhance() {
    if (!consent || pending) return
    setPending(true)
    setConsent(false)
    setFailed(false)
    setExplanation(null)
    try {
      const result = await apiFetch<{ status: string; explanation: string; teaching: Teaching }>(
        `/api/analysis/${encodeURIComponent(id)}/explanation`, jsonInit('POST', { share_artwork_evidence: true }), 40000)
      if (result.status === 'ai_assisted') setExplanation(result)
      else setFailed(true)
    } catch {
      setFailed(true)
    } finally {
      setPending(false)
    }
  }

  return <section className="mt-8 border-y border-ochre py-6" aria-labelledby="practice-heading">
    <h2 id="practice-heading" className="text-2xl font-semibold text-forest">{t('Practice plan')}</h2>
    <p className="mt-2 text-muted">{t('Source-based guidance')}</p>
    <ol className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {report.practice.map((exercise) => <li key={exercise.id} className="rounded-control border border-ochre p-4">
        <h3 className="font-semibold">{exercise.title}</h3>
        <p className="my-2 text-sm text-muted">{exercise.difficulty} · {exercise.minutes} min</p>
        <p lang="en">{exercise.activity}</p>
        <p lang="en" className="mt-2 text-sm">{exercise.self_check}</p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <Link className="inline-flex min-h-11 items-center underline" to={`/learn/${exercise.lesson_id}`}>{t('Open lesson')}</Link>
          <Button type="button" variant="outline" disabled={saving || !!progress[exercise.lesson_id]?.saved}
            onClick={() => void update(exercise.lesson_id, { saved: true })}>
            {progress[exercise.lesson_id]?.saved ? t('Saved') : t('Save lesson')}
          </Button>
        </div>
      </li>)}
    </ol>
    {problem && <p role="alert">{problem}</p>}
    <p className="mt-3" lang="en">{report.next_upload}</p>
    <div>{report.teaching.map((item) => <Readings key={item.id} item={item} />)}</div>
    <details className="mt-3"><summary className="min-h-11 cursor-pointer py-2 font-semibold">{t('Evidence and limitations')}</summary>
      <h3 className="font-semibold">{t('Measured image observations')}</h3>
      <ul className="mb-2 space-y-1">{report.evidence.capture_guidance.map((item) => <li key={item}>{item}</li>)}</ul>
      <ul className="mb-3 flex flex-wrap gap-2" aria-label={t('Measured image observations')}>
        {report.evidence.measured_palette.map((item) => <li className="flex items-center gap-2 rounded-control border border-ochre px-2 py-1" key={item.hex}>
          <span className="h-5 w-5 rounded border border-ochre" style={{ background: item.hex }} aria-hidden="true" />
          {item.hex} · {Math.round(item.proportion * 100)}%
        </li>)}
      </ul>
      <dl className="space-y-2">
        <dt className="font-semibold">{t('Computer vision estimate')}</dt><dd>{report.evidence.model_version || t('Unable to assess')}</dd>
        {Object.entries(report.evidence.class_probabilities).map(([style, probability]) =>
          <div key={style}><dt className="inline capitalize">{style}</dt> <dd className="inline">{(100 * probability).toFixed(1)}%</dd></div>)}
        {report.evidence.confidence_warning && <div><dt className="font-semibold">{t('Uncertainty')}</dt><dd>{report.evidence.confidence_warning}</dd></div>}
      </dl>
      <ul className="mt-2">{report.evidence.limitations.map((limit) => <li key={limit}>{limit}</li>)}</ul>
    </details>
    {report.external_available && <div className="no-print mt-5 border-t border-ochre pt-4">
      <label className="flex min-h-11 items-start gap-3 text-sm">
        <input type="checkbox" className="mt-1 h-5 w-5 shrink-0" checked={consent} onChange={(event) => setConsent(event.target.checked)} />
        {t('Share this tradition, assessment status and uncertainty flags with the configured AI provider for this request. The provider also receives public lessons and excerpts.')}
      </label>
      <Button disabled={!consent || pending} onClick={() => void enhance()}>{t('Request AI-assisted explanation')}</Button>
      <div role="status" className="mt-3">
        {pending && t('Preparing feedback')}
        {failed && t('Enhanced AI is unavailable. The local report and practice plan are available above.')}
        {explanation && <><h3 className="font-semibold">{t('AI-assisted explanation')}</h3><p>{explanation.explanation}</p><Readings item={explanation.teaching} /></>}
      </div>
    </div>}
  </section>
}
