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

export function HybridAnalysis({ id, report }: { id?: string; report: HybridReport }) {
  const { t } = useLanguage()
  const { update, saving, progress, problem } = useLearning()
  const [override, setOverride] = useState<HybridReport['enhancement']>(null)
  const [pending, setPending] = useState(false)
  const [failed, setFailed] = useState(false)
  const enhancement = override ?? report.enhancement

  async function tailorWithEvidence() {
    if (!id || pending) return
    setPending(true)
    setFailed(false)
    try {
      const result = await apiFetch<NonNullable<HybridReport['enhancement']>>(
        `/api/analysis/${encodeURIComponent(id)}/explanation`, jsonInit('POST', { share_artwork_evidence: true }), 65000)
      if (result.status === 'ai_assisted') setOverride(result)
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
    {enhancement && <div className="mt-5 border-t border-ochre pt-4">
      {enhancement.status === 'local_fallback' ? <p className="text-sm text-muted">
        {t('Enhanced AI is unavailable. The local report and practice plan are available above.')}
      </p> : <>
        <h3 className="font-semibold">{t('AI-assisted explanation')}</h3>
        <p className="mt-1 whitespace-pre-line">{enhancement.explanation}</p>
        {enhancement.next_steps && enhancement.next_steps.length > 0 && <ol className="mt-3 list-decimal space-y-1 pl-5 text-sm">
          {enhancement.next_steps.map((step) => <li key={step}>{step}</li>)}
        </ol>}
        <p className="mt-2 text-sm">{enhancement.exercise.activity}</p>
        <Link className="inline-flex min-h-11 items-center underline" to={`/learn/${enhancement.exercise.lesson_id}`}>{enhancement.exercise.title}</Link>
        <Readings item={enhancement.teaching} />
      </>}
      {id && report.external_available && (enhancement.status !== 'ai_assisted' || !enhancement.includes_observations) && (
        <div className="no-print mt-4 border-t border-parchment-300 pt-3">
          <p className="mb-2 text-xs text-muted">
            Include minimized style probabilities and photo observations in the AI explanation. Your image and personal note are never sent.
          </p>
          <Button type="button" variant="outline" disabled={pending} onClick={() => void tailorWithEvidence()}>
            {pending ? t('Preparing feedback') : 'Tailor explanation with visual observations'}
          </Button>
          {failed && <p role="status" className="mt-2 text-xs text-muted">{t('Enhanced AI is unavailable. The local report and practice plan are available above.')}</p>}
        </div>
      )}
    </div>}
  </section>
}
