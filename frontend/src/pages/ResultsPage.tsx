import { SavePracticeJournal } from '../components/PracticeJournal'
import { useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { Printer, Share2 } from 'lucide-react'
import { HybridAnalysis } from '../components/HybridAnalysis'
import { ResultsView } from '../components/ResultsView'
import { PracticeComparison } from '../components/PracticeComparison'
import { useAuth } from '../lib/auth'
import { apiFetch } from '../lib/api'
import { readJSON, writeJSON } from '../lib/storage'
import { Button, EmptyState, ErrorState, LinkButton, Skeleton } from '../components/ui/basic'
import { analysisHistoryKey, useApi, usePageTitle } from '../lib/hooks'
import { useLanguage } from '../lib/language'
import { FIRST_LESSON } from '../lib/learning'
import type { AnalysisReport, HistoryEntry } from '../types'

export default function ResultsPage() {
  const { id = '' } = useParams()
  const [params] = useSearchParams()
  const { user, loading: authLoading } = useAuth()
  const navigate = useNavigate()
  const [deleting, setDeleting] = useState(false)
  const [deleteError, setDeleteError] = useState('')
  const { t, language } = useLanguage()
  const { data: report, error, loading, reload } = useApi<AnalysisReport>(`/api/analysis/${encodeURIComponent(id)}`)
  usePageTitle(t('Analysis Results'))

  if (error?.status === 404) return <div className="container-page py-12"><EmptyState as="h1" title="We could not find this analysis" text="Open it from the original browser or signed-in account. Results are temporary and can expire or disappear when the server restarts." action={<LinkButton to="/analyse">Analyse a new artwork</LinkButton>} /></div>
  if (error) return <div className="container-page py-12"><ErrorState message={error.message} onRetry={reload} /></div>
  if (loading || !report) return <div className="container-page py-8" aria-busy="true"><Skeleton className="mb-4 h-10 w-1/3" /><Skeleton className="h-96" /></div>

  const art = report.target_art_form
  const historyKey = analysisHistoryKey(user?.id)
  const history = authLoading ? [] : readJSON<HistoryEntry[]>(historyKey, [])
  const lesson = params.get('lesson') || report.advanced_analysis?.guidance.lesson_id || (art === 'warli' ? 'l-3' : FIRST_LESSON[art])
  const context = { art_form: art, lesson_id: lesson ?? null, analysis_id: report.id }
  const removeReview = async () => {
    if (deleting || !window.confirm('Delete this review and its uploaded image?')) return
    setDeleting(true)
    setDeleteError('')
    try {
      await apiFetch<void>(`/api/analysis/${encodeURIComponent(report.id)}`, { method: 'DELETE' })
      writeJSON(historyKey, readJSON<HistoryEntry[]>(historyKey, []).filter((entry) => entry.id !== report.id))
      navigate('/portfolio', { replace: true })
    } catch {
      setDeleteError('This review could not be deleted. Try again.')
      setDeleting(false)
    }
  }
  return <div className="container-page py-9">
    <header className="mb-6 flex flex-wrap items-end justify-between gap-4 border-b border-ochre pb-5">
      <div><p className="eyebrow">The analysis studio</p><h1 lang={language} className="mt-2 text-4xl font-semibold text-forest sm:text-5xl">{t('Analysis Results')}</h1>
        <p className="mt-2 text-muted">{report.target_name} · Private review</p></div>
      <div className="no-print flex flex-wrap gap-2">
        <LinkButton to={`/community?analysis=${report.id}&art_form=${art}`} variant="outline"><Share2 size={16} aria-hidden="true" /> Share artwork</LinkButton>
        <Button variant="dark" onClick={() => window.print()}><Printer size={16} aria-hidden="true" /> Download report</Button>
      </div>
    </header>
    <ResultsView report={report} />
    {report.hybrid_report && <HybridAnalysis key={report.id} id={report.id} report={report.hybrid_report} />}
    <SavePracticeJournal id={id} />
    <PracticeComparison key={report.id} report={report} history={history} />
    <section className="no-print mt-8 border-y border-ochre py-5">
      <h2 className="mb-3 text-2xl font-semibold text-forest">Continue learning</h2>
      <div className="flex flex-wrap gap-2">
        {lesson && <LinkButton to={`/learn/${encodeURIComponent(lesson)}`}>Open a related lesson</LinkButton>}
        {user && lesson && <LinkButton to={`/research?analysis=${encodeURIComponent(report.id)}&lesson=${encodeURIComponent(lesson)}`} variant="outline">Request practitioner feedback</LinkButton>}
        <LinkButton to="/chat" state={context} variant="dark">Ask the Art Coach</LinkButton>
        <LinkButton to={`/analyse?art_form=${art}`} variant="outline">Analyse another artwork</LinkButton>
        <LinkButton to="/portfolio" variant="outline">My portfolio</LinkButton>
        <Button variant="outline" onClick={() => void removeReview()} disabled={deleting || authLoading}>Delete private review</Button>
      </div>
      {deleteError && <p role="alert" className="mt-2 text-sm">{deleteError}</p>}
    </section>
  </div>
}
