import { useState } from 'react'
import type { AnalysisReport, HistoryEntry } from '../types'
import { useApi } from '../lib/hooks'
import { useLearning } from '../lib/learning'
import { PaletteSwatches } from './AdvancedResults'
import { Card } from './ui/basic'
import { Link } from 'react-router-dom'

export function PracticeComparison({ report, history }: { report: AnalysisReport; history: HistoryEntry[] }) {
  const [id, setId] = useState('')
  const { progress } = useLearning()
  const next = report.advanced_analysis?.guidance
  const nextProgress = next ? progress[next.lesson_id] : undefined
  const { data, loading, error } = useApi<AnalysisReport>(id ? `/api/analysis/${encodeURIComponent(id)}` : null)
  const prior = data?.target_art_form === report.target_art_form ? data : null
  const candidates = history.filter((entry) => entry.id !== report.id && entry.art_form === report.target_art_form
    && (!report.created_at || entry.created_at <= report.created_at))
  if (!candidates.length) return null
  return <section className="no-print mt-8" aria-labelledby="practice-comparison-title">
    <h2 id="practice-comparison-title" className="mb-2 text-2xl font-semibold text-forest">Compare practice attempts</h2>
    <label className="text-sm">
      Earlier review
      <select className="ml-2 max-w-full rounded-control border border-parchment-300 bg-white p-2" value={id} onChange={(e) => setId(e.target.value)}>
        <option value="">Choose a review</option>
        {candidates.map((entry) => <option key={entry.id} value={entry.id}>{new Date(entry.created_at).toLocaleString()}</option>)}
      </select>
    </label>
    {loading && <p role="status" className="mt-3 text-sm">Opening the earlier review…</p>}
    {error && <p role="status" className="mt-3 text-sm">This earlier review is unavailable or has expired.</p>}
    {prior && <>
      <div className="mt-3 grid gap-4 sm:grid-cols-2">
        {[prior, report].map((item, index) => <Card key={item.id} className="min-w-0 p-4">
          <h3 className="mb-2 font-semibold">{index ? 'Current attempt' : 'Earlier attempt'}</h3>
          <img loading="lazy" src={item.image_url} alt={index ? 'Current practice artwork' : 'Earlier practice artwork'}
            className="mb-2 max-h-52 w-full bg-parchment-200 object-contain" />
          {item.user_note && <p className="mb-2 break-words text-sm">Practice objective · {item.user_note}</p>}
          <p className="mb-2 text-sm">{item.advanced_analysis?.guidance.exercise ?? item.next_exercise}</p>
          {!!item.advanced_analysis?.palette.length && <PaletteSwatches colours={item.advanced_analysis.palette}
            label={index ? 'Current photo palette' : 'Earlier photo palette'} />}
        </Card>)}
      </div>
      {next && <p className="mt-3 text-sm">
        <Link className="editorial-link" to={`/learn/${next.lesson_id}`}>{next.lesson_title}</Link>
        {nextProgress?.completed ? ' · Lesson complete' : nextProgress?.practised ? ' · Marked practised' : ' · Next lesson'}
      </p>}
      <p className="mt-3 text-sm text-muted">What changed in the part you chose to practise? Lighting and framing can change the photo colours.</p>
      <Link className="editorial-link mt-2 inline-block" to="/chat" state={{ art_form: report.target_art_form, analysis_id: report.id, previous_analysis_id: prior.id }}>Ask the Art Coach to compare</Link>
    </>}
  </section>
}
