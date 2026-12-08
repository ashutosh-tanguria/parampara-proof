import { useCallback, useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { Info, ScanSearch, X } from 'lucide-react'
import { Dropzone } from '../components/ui/Dropzone'
import { Stepper } from '../components/ui/Stepper'
import { Badge, Button, ErrorState, LinkButton } from '../components/ui/basic'
import { ArtCredit, REFERENCE_SLUG } from '../components/ArtCredit'
import { ResponsiveImage } from '../components/ResponsiveImage'
import { analyzeImage, ApiError, isAbort } from '../lib/api'
import { SAMPLE_THUMBS, useArtForms } from '../lib/artForms'
import { useAuth } from '../lib/auth'
import { useLanguage } from '../lib/language'
import { FIRST_LESSON } from '../lib/learning'
import { saveHistoryEntry, useApi, usePageTitle } from '../lib/hooks'
import { validateImageFile } from '../lib/validate'
import type { AnalysisReport, HealthPayload } from '../types'

type Phase = 'upload' | 'select' | 'running' | 'error'
type RunStage = 'uploading' | 'analysing' | 'preparing'

const STAGES = [
  { id: 'uploading', label: 'Uploading your image' },
  { id: 'analysing', label: 'Reviewing your image' },
  { id: 'preparing', label: 'Preparing feedback' },
] as const
const NOTE_MAX = 500
const AI_EVIDENCE_PREF_KEY = 'pp:ai_share_evidence'

export default function AnalysePage() {
  usePageTitle('Analyse your artwork')
  const nav = useNavigate()
  const [params] = useSearchParams()
  const { forms, loading: loadingForms, error: formsError, reload } = useArtForms()
  const { user, loading: authLoading } = useAuth()
  const { t, language } = useLanguage()
  const inputFromPractice = useLocation().state as { practiceImage?: File } | null
  const selection = useRef(0)
  const [validating, setValidating] = useState(false)
  const [notice, setNotice] = useState('')
  const [zoom, setZoom] = useState(1)
  const [showReferences, setShowReferences] = useState(false)
  const [phase, setPhase] = useState<Phase>('upload')
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [warning, setWarning] = useState<string | null>(null)
  const [artForm, setArtForm] = useState<string>(params.get('art_form') ?? '')
  const [note, setNote] = useState('')
  const [shareEvidence, setShareEvidence] = useState<boolean>(() => {
    try { return localStorage.getItem(AI_EVIDENCE_PREF_KEY) === '1' } catch { return false }
  })
  const [stage, setStage] = useState<RunStage>('uploading')
  const [uploadPct, setUploadPct] = useState(0)
  const [runError, setRunError] = useState<ApiError | null>(null)
  const ctrl = useRef<AbortController | null>(null)
  const busy = useRef(false)

  const previewUrl = useRef<string | null>(null)
  // Cancel any request and release the preview if the user leaves the page.
  useEffect(
    () => () => {
      selection.current += 1
      ctrl.current?.abort()
      if (previewUrl.current) URL.revokeObjectURL(previewUrl.current)
    },
    [],
  )
  const setImage = useCallback((f: File | null) => {
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current)
    previewUrl.current = f ? URL.createObjectURL(f) : null
    setFile(f)
    setPreview(previewUrl.current)
    setZoom(1)
  }, [])

  const accept = useCallback(async (f: File, sampleArt?: string, request = ++selection.current) => {
    setFileError(null)
    setWarning(null)
    setValidating(true)
    const res = await validateImageFile(f)
    if (request !== selection.current) return
    setValidating(false)
    if (!res.ok) {
      setImage(null)
      setFileError(res.error ?? null)
      return
    }
    setWarning(res.warning ?? null)
    setImage(f)
    if (sampleArt) setArtForm(sampleArt)
  }, [setImage])

  useEffect(() => {
    if (!inputFromPractice?.practiceImage) return
    void accept(inputFromPractice.practiceImage)
  }, [inputFromPractice, accept])

  const loadSample = async (art: string, licensed = false) => {
    const request = ++selection.current
    setValidating(true)
    setFileError(null)
    try {
      const res = await fetch(`/assets/samples/${licensed ? 'reference' : 'sample'}-${art}.jpg`)
      if (!res.ok) throw new Error('missing')
      const blob = await res.blob()
      if (request === selection.current) await accept(new File([blob], `sample-${art}.jpg`, { type: 'image/jpeg' }), art, request)
    } catch {
      if (request !== selection.current) return
      setValidating(false)
      setFileError('Could not load the sample image. Please try another file.')
    }
  }

  const run = async () => {
    if (!file || !forms.some((form) => form.slug === artForm) || busy.current || authLoading) return
    busy.current = true
    setRunError(null)
    setNotice('')
    setStage('uploading')
    setUploadPct(0)
    setPhase('running')
    ctrl.current = new AbortController()
    try {
      const report: AnalysisReport = await analyzeImage(file, artForm, note, {
        signal: ctrl.current.signal,
        onUploadProgress: (f) => setUploadPct(Math.round(f * 100)),
        onUploaded: () => setStage('analysing'),
        shareArtworkEvidence: shareEvidence,
      })
      setStage('preparing')
      saveHistoryEntry({
        id: report.id,
        art_form: report.target_art_form,
        target_name: report.target_name,
        style_match: report.automated_supported && report.looks_like_artwork
          && (!report.advanced_analysis || report.advanced_analysis.state === 'style_estimate') ? report.style_match_score : null,
        created_at: report.created_at ?? new Date().toISOString(),
        image_url: report.image_url,
      }, user?.id)
      const lesson = params.get('lesson')
      nav(`/analysis/${report.id}${lesson ? `?lesson=${encodeURIComponent(lesson)}` : ''}`)
    } catch (e) {
      if (isAbort(e)) {
        setNotice('Analysis cancelled. Your selection is ready to try again.')
        setPhase('select')
      } else {
        setRunError(e instanceof ApiError ? e : new ApiError(0, 'unknown', 'Something went wrong.'))
        setPhase('error')
      }
    } finally {
      busy.current = false
    }
  }

  const cancel = () => ctrl.current?.abort()
  const reset = () => {
    selection.current += 1
    setValidating(false)
    setImage(null)
    setPhase('upload')
    setFileError(null)
    setWarning(null)
  }
  const step = phase === 'upload' ? 1 : phase === 'select' ? 2 : 3
  const stageIndex = STAGES.findIndex((s) => s.id === stage)
  const selectedForm = forms.find((form) => form.slug === artForm)
  const readiness = useApi<HealthPayload>(phase === 'select' && selectedForm?.automated_supported ? '/api/health' : null)

  return (
    <div className="container-page py-8">
      <p className="eyebrow mb-3"><ScanSearch size={16} aria-hidden="true" /> The analysis studio</p>
      <Stepper current={step} />
      <h1 lang={language} className="mb-1 mt-6 text-4xl font-semibold text-forest">
        {t(phase === 'running' ? 'Analysing Your Artwork' : phase === 'select' ? 'Select Art Form' : 'Upload Your Artwork')}
      </h1>
      <p className="mb-6 text-muted">Get a style-similarity estimate and practice tips. It is not a quality score or a judgement of authenticity.</p>

      {phase === 'upload' && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div>
            <Dropzone onFile={(file) => void accept(file)} error={fileError} camera />
            {validating && <p className="my-2 text-sm" role="status">Checking your image…</p>}
            <p className="mt-3 flex items-start gap-2 text-sm text-muted">
              <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" /> {t('Private to this browser or your signed-in account. Uploads expire after 24 hours.')}
            </p>
          </div>
          <div>
            {file && preview ? (
              <div className="relative overflow-hidden rounded-card border border-parchment-300 bg-parchment-50 shadow-warm">
                <div className="max-h-[360px] overflow-auto" tabIndex={zoom > 1 ? 0 : undefined} aria-label={zoom > 1 ? 'Scrollable artwork preview' : undefined}>
                  <img src={preview} alt="Preview of your uploaded artwork" className="max-w-none object-contain" style={{ width: `${zoom * 100}%`, maxHeight: zoom === 1 ? 360 : undefined }} />
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-parchment-300 p-3 text-sm">
                  <span className="min-w-0 break-all">{file.name} · {Math.max(1, Math.round(file.size / 1024))} KB</span>
                  <label className="flex min-h-11 items-center gap-2">Zoom <input type="range" min="1" max="3" step="0.25" value={zoom} onChange={(e) => setZoom(Number(e.target.value))} /></label>
                </div>
                <button type="button" onClick={reset} aria-label="Remove image" className="absolute right-2 top-2 flex h-11 w-11 items-center justify-center rounded-full bg-parchment-50/95 shadow-warm">
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <div className="flex h-full min-h-[200px] items-center justify-center rounded-card border border-parchment-300 bg-parchment-200 p-6 text-center text-muted">
                Your image preview will appear here.
              </div>
            )}
            {warning && <p role="status" className="mt-2 text-sm text-[#7A4B00]">{warning}</p>}
          </div>
          <div className="lg:col-span-2">
            <p className="mb-1 text-sm font-semibold">{t('Try with a sample')}</p>
            <p className="mb-2 text-xs text-muted">
              Try the upload flow with labelled illustrations or the credited Gond photograph. Sample results do not measure accuracy.
            </p>
            <ul className="flex flex-wrap gap-3">
              {Object.entries(SAMPLE_THUMBS).map(([art, thumb]) => (
                <li key={art}>
                  <button type="button" onClick={() => void loadSample(art, art === 'gond')} className="group w-24 text-center" aria-label={`Use the ${art} sample image`}>
                    <ResponsiveImage slug={thumb} ratio="1 / 1" sizes="96px" className="rounded-control border border-parchment-300" />
                    <span className="mt-1 block text-xs capitalize">{art}</span>
                  </button>
                  <p className="text-center text-[0.65rem] text-muted">{art === 'gond' ? 'Artwork photo' : 'Illustration'}</p>
                </li>
              ))}
            </ul>
            <details onToggle={(e) => setShowReferences(e.currentTarget.open)} className="mt-4 border-y border-parchment-300 py-2">
              <summary className="min-h-11 cursor-pointer py-3 text-sm font-semibold">Credited artwork photographs</summary>
              {showReferences && <ul className="grid grid-cols-2 gap-3 py-2 sm:grid-cols-4">
                {Object.entries(REFERENCE_SLUG).map(([art, slug]) => <li key={art} className="text-xs">
                  <button type="button" aria-label={`Use the ${art} reference photograph`} onClick={() => void loadSample(art, true)} className="block w-full text-left font-semibold capitalize">
                    <ResponsiveImage slug={slug} ratio="4 / 3" imgClassName="!object-contain" sizes="160px" /><span className="inline-flex min-h-11 items-center">{art}</span>
                  </button>
                  <ArtCredit slug={slug} />
                </li>)}
              </ul>}
            </details>
            <label htmlFor="note" className="mb-1 mt-6 block text-sm font-semibold">
              Tell us about your artwork (optional)
            </label>
            <textarea
              id="note"
              value={note}
              maxLength={NOTE_MAX}
              onChange={(e) => setNote(e.target.value)}
              rows={2}
              dir="auto"
              placeholder="For example: I am trying to draw a village scene but am unsure about the proportions."
              className="w-full rounded-control border border-parchment-400 bg-parchment-50 p-3"
            />
            <p className="text-right text-xs text-muted">{note.length}/{NOTE_MAX}</p>
            <div className="mt-4 flex justify-end">
              <Button variant="primary" disabled={!file || validating} onClick={() => setPhase('select')}>
                {t('Next')}
              </Button>
            </div>
          </div>
        </div>
      )}

      {phase === 'select' && (
        <div>
          <p className="mb-3 font-medium">Which art form is this artwork meant to be?</p>
          {formsError && <ErrorState message={formsError.message} onRetry={reload} />}
          {loadingForms && <p role="status">Loading art forms…</p>}
          {notice && <p className="mb-4 text-sm text-forest" role="status">{notice}</p>}
          <div role="group" aria-label="Art form" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {forms.map((f) => <button key={f.slug} type="button" aria-pressed={artForm === f.slug} onClick={() => setArtForm(f.slug)}
              className={`flex min-w-0 items-start gap-3 rounded-control border p-3 text-left ${artForm === f.slug ? 'border-forest bg-forest/10' : 'border-parchment-400 bg-parchment-50'}`}>
                <ResponsiveImage slug={f.image_slug} ratio="1 / 1" sizes="60px" className="w-14 shrink-0" />
                <span className="min-w-0"><strong className="block">{f.name}</strong><span className="my-1 block text-sm text-muted">{f.subtitle}</span>
                  <Badge tone={f.automated_supported ? 'forest' : 'ochre'}>{f.automated_supported ? 'Automated analysis' : 'Guidance only'}</Badge>
                </span>
              </button>)}
          </div>
          {selectedForm && !selectedForm.automated_supported && (
            <div className="mt-4 rounded-control bg-ochre-50 p-3 text-sm">
              <p>Get a written checklist to review your own work, or open the lesson without uploading.</p>
              <LinkButton variant="ghost" to={`/learn/${FIRST_LESSON[artForm]}`}>Open the guidance lesson</LinkButton>
            </div>
          )}
          {readiness.data && !readiness.data.model_loaded && <div className="mt-4 rounded-control bg-ochre-50 p-3 text-sm" role="status">
            <p>{readiness.data.status === 'loading' ? 'The model is starting. Check again before submitting.' : 'The model is unavailable. You can still open a written lesson.'}</p>
            <button type="button" onClick={readiness.reload} className="min-h-11 font-semibold underline">Check model readiness</button>
          </div>}
          <label className="mt-4 flex min-h-11 items-start gap-3 rounded-control border border-parchment-300 bg-parchment-50 p-3 text-sm">
            <input
              type="checkbox"
              className="mt-1 h-5 w-5 shrink-0"
              checked={shareEvidence}
              onChange={(e) => {
                const next = e.target.checked
                setShareEvidence(next)
                try { localStorage.setItem(AI_EVIDENCE_PREF_KEY, next ? '1' : '0') } catch { /* ignore */ }
              }}
            />
            <span>
              <strong className="block font-medium">Include visual observations in automatic AI explanation</strong>
              <span className="text-xs text-muted">
                Shares only minimized style probabilities, uncertainty flags and photo-quality guidance with the configured AI provider. Your image and personal note are never sent.
              </span>
            </span>
          </label>
          <div className="mt-6 flex justify-between">
            <Button variant="outline" onClick={() => setPhase('upload')}>{t('Back')}</Button>
            <Button disabled={!selectedForm || authLoading} onClick={run}>{selectedForm?.automated_supported === false ? 'Get written guidance' : t('Analyse artwork')}</Button>
          </div>
        </div>
      )}

      {phase === 'running' && (
        <div className="max-w-xl">
          <div aria-live="polite" role="status">
            <ul className="space-y-3">
              {STAGES.map((s, i) => (
                <li key={s.id} className={i <= stageIndex ? 'font-semibold text-ink' : 'text-muted'}>
                  {i < stageIndex ? '✓ ' : i === stageIndex ? '• ' : '○ '}
                  {s.id === 'analysing' && !selectedForm?.automated_supported ? 'Reviewing the upload' : t(s.label)}
                  {s.id === 'uploading' && stage === 'uploading' ? ` (${uploadPct}%)` : ''}
                </li>
              ))}
            </ul>
          </div>
          <progress className="my-5 block h-3 w-full accent-forest" max={100} value={stage === 'uploading' ? uploadPct : undefined} aria-label="Analysis progress" />
          <p className="text-sm text-muted">The first analysis after the server starts can take longer while the model warms up.</p>
          <Button variant="outline" className="mt-4" onClick={cancel}>{t('Cancel')}</Button>
        </div>
      )}

      {phase === 'error' && runError && (
        <ErrorState
          title={runError.code === 'model_unavailable' ? 'Analysis is temporarily unavailable' : 'The analysis did not finish'}
          message={runError.message}
          onRetry={run}
        />
      )}
      {phase === 'error' && (
        <div className="mt-4">
          <Button variant="ghost" onClick={reset}>Start over</Button>
        </div>
      )}
    </div>
  )
}
