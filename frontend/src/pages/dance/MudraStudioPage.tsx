import { useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Camera,
  CheckCircle2,
  Eye,
  HelpCircle,
  RefreshCw,
  Save,
  Search,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { DanceSubnav } from '../../components/dance/DanceSubnav'
import { DanceCoachWidget } from '../../components/dance/DanceCoachWidget'
import { MudraCamera } from '../../components/dance/MudraCamera'
import { MudraCropper } from '../../components/dance/MudraCropper'
import { useApi, usePageTitle } from '../../lib/hooks'
import {
  analyzeMudraImage,
  localizeMudraImage,
  saveDancePractice,
  saveMudraState,
  type CropBox,
  type DanceProgressSummary,
  type GesturesPayload,
  type LocalizationResponse,
  type MudraAnalysisResponse,
} from '../../lib/mudra'
import { cn } from '../../lib/cn'

type PracticeMode = 'guided_practice' | 'free_recognition' | 'recall_challenge' | 'reference_study'

const MODES: { id: PracticeMode; label: string; hint: string }[] = [
  { id: 'guided_practice', label: 'Guided Practice', hint: 'Select a target mudra, review steps, and analyze your capture.' },
  { id: 'free_recognition', label: 'Free Recognition', hint: 'No target needed—see the closest supported labels and uncertainty.' },
  { id: 'recall_challenge', label: 'Recall Challenge', hint: 'See only the gesture name first, perform it, then reveal reference cues.' },
  { id: 'reference_study', label: 'Reference Study', hint: 'Study written steps and cultural meanings without camera or inference.' },
]

export default function MudraStudioPage() {
  usePageTitle('Mudra Studio · Interactive Bharatanatyam Practice')
  const [params, setParams] = useSearchParams()
  const { data: catalog } = useApi<GesturesPayload>('/api/mudra/gestures')
  const { data: progress, reload: reloadProgress } = useApi<DanceProgressSummary>('/api/mudra/progress')
  const { data: health } = useApi<{ model: { status: string; error: string | null }; hand_localizer: { available: boolean } }>('/api/mudra/health')

  const initialMode = (params.get('mode') as PracticeMode) || 'guided_practice'
  const [mode, setMode] = useState<PracticeMode>(
    MODES.some((m) => m.id === initialMode) ? initialMode : 'guided_practice',
  )
  const [search, setSearch] = useState('')
  const [typeFilter, setTypeFilter] = useState<'all' | 'single_hand' | 'double_hand'>('all')
  const [selectedSlug, setSelectedSlug] = useState(params.get('gesture') || 'pathaka')
  const [revealRecallRef, setRevealRecallRef] = useState(false)

  // Capture / upload / localization state
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [cameraOpen, setCameraOpen] = useState(false)
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const [localizing, setLocalizing] = useState(false)
  const [localization, setLocalization] = useState<LocalizationResponse | null>(null)
  const [inputMode, setInputMode] = useState<'original_hand_image' | 'automatic_hand_crop' | 'manual_hand_crop'>('original_hand_image')
  const [cropBox, setCropBox] = useState<CropBox>({ x: 0.15, y: 0.15, w: 0.7, h: 0.7 })
  const [selectedHandIndex, setSelectedHandIndex] = useState<number | null>(null)

  // Inference & reference comparison state
  const [analyzing, setAnalyzing] = useState(false)
  const [result, setResult] = useState<MudraAnalysisResponse | null>(null)
  const [error, setError] = useState('')
  const [showCompare, setShowCompare] = useState(false)
  const [compareZoom, setCompareZoom] = useState(1)
  const [compareSource, setCompareSource] = useState<'crop' | 'original'>('crop')
  const [reflection, setReflection] = useState('')
  const [saveNotice, setSaveNotice] = useState('')

  const gestures = useMemo(() => catalog?.gestures ?? [], [catalog?.gestures])
  const filteredGestures = useMemo(() => {
    const q = search.trim().toLowerCase()
    return gestures.filter((g) => {
      if (typeFilter !== 'all' && g.gesture_type !== typeFilter) return false
      if (!q) return true
      return [g.display_name, g.model_label, ...g.alternative_names, g.traditional_meaning]
        .join(' ')
        .toLowerCase()
        .includes(q)
    })
  }, [gestures, search, typeFilter])

  const currentGesture = useMemo(
    () => gestures.find((g) => g.slug === selectedSlug) ?? gestures[0] ?? null,
    [gestures, selectedSlug],
  )

  useEffect(() => {
    const gParam = params.get('gesture')
    if (gParam && gParam !== selectedSlug) setSelectedSlug(gParam)
  }, [params, selectedSlug])

  useEffect(() => {
    return () => {
      if (imageUrl) URL.revokeObjectURL(imageUrl)
    }
  }, [imageUrl])

  function selectGesture(slug: string) {
    setSelectedSlug(slug)
    setRevealRecallRef(false)
    setSaveNotice('')
    const p = new URLSearchParams(params)
    p.set('gesture', slug)
    setParams(p, { replace: true })
  }

  function stepGesture(delta: number) {
    if (!gestures.length) return
    const idx = Math.max(0, gestures.findIndex((g) => g.slug === (currentGesture?.slug ?? '')))
    const next = gestures[(idx + delta + gestures.length) % gestures.length]
    selectGesture(next.slug)
    clearCapture()
  }

  function clearCapture() {
    if (imageUrl) URL.revokeObjectURL(imageUrl)
    setImageFile(null)
    setImageUrl(null)
    setLocalization(null)
    setResult(null)
    setError('')
    setShowCompare(false)
    setSaveNotice('')
    setReflection('')
  }

  async function handleFileSelected(file: File) {
    clearCapture()
    const url = URL.createObjectURL(file)
    setImageFile(file)
    setImageUrl(url)
    setCameraOpen(false)
    setLocalizing(true)
    setError('')
    try {
      const loc = await localizeMudraImage(
        file,
        mode === 'free_recognition' ? undefined : currentGesture?.model_label,
      )
      setLocalization(loc)
      setSelectedHandIndex(null)
      if (loc.recommended_box) {
        setCropBox(loc.recommended_box)
      } else {
        setCropBox({ x: 0.15, y: 0.15, w: 0.7, h: 0.7 })
      }
      if (loc.recommended_mode === 'automatic_hand_crop' && loc.recommended_box) {
        setInputMode('automatic_hand_crop')
      } else if (loc.recommended_mode === 'manual_hand_crop') {
        setInputMode('manual_hand_crop')
      } else {
        setInputMode('original_hand_image')
      }
    } catch {
      // Hand localization is strictly optional; manual crop and original image always stay available.
      setLocalization(null)
      setInputMode('original_hand_image')
    } finally {
      setLocalizing(false)
    }
  }

  async function runAnalysis() {
    if (!imageFile || analyzing) return
    setAnalyzing(true)
    setError('')
    setSaveNotice('')
    try {
      const res = await analyzeMudraImage(imageFile, {
        targetGesture: mode === 'free_recognition' ? undefined : currentGesture?.model_label,
        inputMode,
        practiceMode: mode,
        crop: inputMode === 'manual_hand_crop' ? cropBox : undefined,
        handIndex: inputMode === 'automatic_hand_crop' ? selectedHandIndex : undefined,
      })
      setResult(res)
      if (mode === 'recall_challenge') setRevealRecallRef(true)
      reloadProgress()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Mudra recognition could not complete. Try again or study the written steps.')
    } finally {
      setAnalyzing(false)
    }
  }

  async function handleSavePractice() {
    setSaveNotice('')
    try {
      if (result) {
        await saveDancePractice({
          attempt_id: result.id,
          reflection: reflection.trim() || `Practised ${currentGesture?.display_name ?? result.predicted_display_name} (${mode}).`,
          activity_type: mode === 'recall_challenge' ? 'recall' : 'reflection',
        })
      } else if (currentGesture) {
        await saveMudraState(currentGesture.slug, { studied: true })
      }
      setSaveNotice('Practice saved to your Bharatanatyam learning progress.')
      reloadProgress()
    } catch (e) {
      setSaveNotice(e instanceof Error ? e.message : 'Could not save practice.')
    }
  }

  const hideReferenceForRecall = mode === 'recall_challenge' && !revealRecallRef

  return (
    <div className="pb-16">
      <DanceSubnav />

      <div className="container-page py-6 sm:py-8">
        {/* Studio Header Bar */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-ochre pb-4">
          <div>
            <p className="text-[0.7rem] font-bold uppercase tracking-[0.16em] text-burgundy">
              Mudra Studio · V2 ConvNeXt-Tiny + EfficientNetV2-S Ensemble
            </p>
            <h1 className="mt-1 font-serif text-3xl font-semibold text-burgundy-dark sm:text-4xl">
              {mode === 'free_recognition'
                ? 'Free Mudra Recognition'
                : currentGesture
                  ? `${currentGesture.display_name} (${currentGesture.model_label})`
                  : 'Mudra Studio'}
            </h1>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {currentGesture && (
              <Link
                to={`/dance/bharatanatyam/hasta-studio/${currentGesture.slug}`}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-control border border-ochre bg-ochre-50 px-3 text-xs font-semibold text-burgundy-dark hover:bg-ochre/20"
              >
                Learn in Hasta Studio (3D) <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            )}
            {progress && (
              <div className="flex flex-wrap gap-3 rounded-control border border-parchment-300 bg-parchment-50 px-3.5 py-2 text-xs text-muted">
                <span><strong className="text-ink">{progress.gestures_studied}</strong>/50 studied</span>
                <span><strong className="text-ink">{progress.practice_attempts}</strong> attempts</span>
                <span><strong className="text-ink">{progress.recognition_matches}</strong> matches</span>
              </div>
            )}
          </div>
        </header>

        {/* Honest Model Unavailable Notice if disabled */}
        {health?.model.status === 'unavailable' && (
          <div role="status" className="mt-4 rounded-card border border-terracotta/40 bg-terracotta-50 p-4 text-sm text-terracotta-text">
            <strong>Recognition model currently unavailable:</strong> {health.model.error || 'Model weights are not loaded.'}{' '}
            Reference Study, written construction steps, encyclopedia, and lessons remain fully usable.
          </div>
        )}

        {/* 4 Practice Mode Tabs */}
        <div className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-4" role="tablist" aria-label="Mudra Studio practice modes">
          {MODES.map((m) => (
            <button
              key={m.id}
              type="button"
              role="tab"
              aria-selected={mode === m.id}
              onClick={() => {
                setMode(m.id)
                setRevealRecallRef(false)
              }}
              className={cn(
                'rounded-control border px-3.5 py-2.5 text-left transition-colors',
                mode === m.id
                  ? 'border-burgundy bg-burgundy text-white shadow-sm'
                  : 'border-parchment-300 bg-parchment-50 text-ink hover:border-burgundy/40',
              )}
            >
              <p className="text-sm font-semibold">{m.label}</p>
              <p className={cn('mt-0.5 text-[0.72rem]', mode === m.id ? 'text-white/85' : 'text-muted')}>{m.hint}</p>
            </button>
          ))}
        </div>

        {/* Main 3-Column Desktop / Stacked Mobile Studio Workspace */}
        <div className="mt-6 grid gap-6 xl:grid-cols-[290px_1fr_360px]">
          {/* LEFT COLUMN: Gesture Library & Reference Instructions */}
          <aside className="space-y-4">
            <section className="rounded-card border border-parchment-300 bg-parchment-50 p-4">
              <h2 className="font-serif text-lg font-semibold text-burgundy-dark">Gesture Library (50)</h2>
              <div className="mt-2.5 space-y-2">
                <label className="relative block">
                  <span className="sr-only">Search gestures</span>
                  <Search className="pointer-events-none absolute left-2.5 top-2.5 h-4 w-4 text-muted" aria-hidden="true" />
                  <input
                    type="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter mudras…"
                    className="min-h-[38px] w-full rounded-control border border-parchment-400 bg-white pl-8 pr-3 text-xs"
                  />
                </label>
                <div className="flex gap-1 text-[0.7rem]">
                  {(['all', 'single_hand', 'double_hand'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setTypeFilter(t)}
                      className={cn(
                        'flex-1 rounded border py-1 font-semibold',
                        typeFilter === t ? 'border-burgundy bg-burgundy text-white' : 'border-parchment-300 bg-white text-ink',
                      )}
                    >
                      {t === 'all' ? 'All' : t === 'single_hand' ? '1-Hand' : '2-Hand'}
                    </button>
                  ))}
                </div>
                <ul className="max-h-56 space-y-1 overflow-y-auto pr-1" aria-label="Select target mudra">
                  {filteredGestures.map((g) => (
                    <li key={g.slug}>
                      <button
                        type="button"
                        onClick={() => selectGesture(g.slug)}
                        className={cn(
                          'flex w-full items-center justify-between rounded-control px-2.5 py-2 text-left text-xs transition-colors',
                          currentGesture?.slug === g.slug
                            ? 'bg-burgundy font-semibold text-white'
                            : 'bg-white text-ink hover:bg-burgundy-50',
                        )}
                      >
                        <span>{g.display_name}</span>
                        <span className={cn('text-[0.68rem]', currentGesture?.slug === g.slug ? 'text-white/80' : 'text-muted')}>
                          {g.gesture_type === 'single_hand' ? '1H' : '2H'}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </section>

            {/* Reference & Construction Card */}
            {currentGesture && mode !== 'free_recognition' && (
              <section className="rounded-card border border-ochre/80 bg-parchment-50 p-4">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-serif text-lg font-semibold text-ink">Reference Steps</h2>
                  <span className="rounded bg-burgundy-50 px-2 py-0.5 text-[0.68rem] font-bold uppercase text-burgundy">
                    {currentGesture.gesture_type === 'single_hand' ? 'Single-hand' : 'Double-hand'}
                  </span>
                </div>

                {hideReferenceForRecall ? (
                  <div className="mt-3 space-y-3 rounded-control border border-burgundy/20 bg-white p-3.5 text-center">
                    <p className="text-sm font-semibold text-burgundy-dark">Recall Challenge Active</p>
                    <p className="text-xs text-muted">
                      Form <strong>{currentGesture.display_name}</strong> ({currentGesture.sanskrit_term}) from memory and
                      submit your capture before revealing the instructions.
                    </p>
                    <button
                      type="button"
                      onClick={() => setRevealRecallRef(true)}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-control border border-burgundy/35 px-3 text-xs font-semibold text-burgundy hover:bg-burgundy-50"
                    >
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" /> Reveal Reference
                    </button>
                  </div>
                ) : (
                  <div className="mt-2.5 space-y-3 text-xs leading-5">
                    <p className="font-medium text-burgundy">
                      {currentGesture.sanskrit_term} · {currentGesture.traditional_meaning}
                    </p>
                    <p className="text-muted">{currentGesture.description}</p>
                    <ol className="list-decimal space-y-1.5 pl-4 text-ink">
                      {currentGesture.construction_steps.map((step, i) => (
                        <li key={i}>{step}</li>
                      ))}
                    </ol>
                    <div className="rounded border border-parchment-300 bg-white p-2.5 text-[0.72rem] text-muted">
                      <strong className="text-ink">Self-check:</strong> {currentGesture.self_check_guidance[0]}
                    </div>
                    <p className="text-[0.68rem] text-muted">
                      Licensed hand reference photos are pending clearance; AI-generated hands are intentionally not used.
                    </p>
                    <Link
                      to={`/dance/bharatanatyam/mudras/${currentGesture.slug}`}
                      className="inline-block font-semibold text-burgundy hover:underline"
                    >
                      Open full encyclopedia entry →
                    </Link>
                  </div>
                )}
              </section>
            )}
          </aside>

          {/* CENTER COLUMN: Camera / Upload / Hand Localization / Cropper / Reference Comparison */}
          <section aria-label="Capture and crop workspace" className="space-y-4">
            {mode === 'reference_study' ? (
              <div className="rounded-card border border-parchment-300 bg-white p-6 shadow-warm">
                <p className="text-xs font-bold uppercase tracking-wider text-burgundy">Reference Study · No Camera Required</p>
                {currentGesture && (
                  <div className="mt-3 space-y-4">
                    <h2 className="font-serif text-3xl font-semibold text-burgundy-dark">
                      {currentGesture.display_name} ({currentGesture.model_label})
                    </h2>
                    <p className="text-sm leading-6 text-ink/90">{currentGesture.description}</p>
                    <div>
                      <h3 className="font-serif text-lg font-semibold text-ink">Traditional Uses (Viniyoga)</h3>
                      <ul className="mt-2 grid gap-2 sm:grid-cols-2">
                        {currentGesture.cultural_uses.map((u, i) => (
                          <li key={i} className="rounded border border-parchment-300 bg-parchment-50 px-3 py-2 text-sm">
                            {u}
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div className="flex flex-wrap gap-2 pt-2">
                      <button
                        type="button"
                        onClick={() => void handleSavePractice()}
                        className="inline-flex min-h-[42px] items-center gap-1.5 rounded-control bg-burgundy px-4 text-sm font-semibold text-white hover:bg-burgundy-dark"
                      >
                        <Save className="h-4 w-4" aria-hidden="true" /> Mark as Studied
                      </button>
                      <button
                        type="button"
                        onClick={() => setMode('guided_practice')}
                        className="inline-flex min-h-[42px] items-center gap-1.5 rounded-control border border-burgundy/35 px-4 text-sm font-semibold text-burgundy-dark hover:bg-burgundy-50"
                      >
                        Switch to Guided Practice
                      </button>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded-card border border-parchment-300 bg-white p-5 shadow-warm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-serif text-xl font-semibold text-ink">Camera & Photo Workspace</h2>
                    <p className="text-xs text-muted">
                      Supports close-up hand photos, upper-body photos, and full-body dance photos with hand localization & manual crop.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => setCameraOpen((v) => !v)}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-control bg-burgundy px-3.5 text-xs font-semibold text-white hover:bg-burgundy-dark"
                    >
                      <Camera className="h-4 w-4" aria-hidden="true" /> {cameraOpen ? 'Close Camera' : 'Open Camera'}
                    </button>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex min-h-[42px] items-center gap-1.5 rounded-control border border-burgundy/35 bg-parchment-50 px-3.5 text-xs font-semibold text-burgundy-dark hover:bg-burgundy-50"
                    >
                      <Upload className="h-4 w-4" aria-hidden="true" /> Upload Photo
                    </button>
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      aria-label="Upload mudra photograph"
                      className="sr-only"
                      onChange={(e) => {
                        const f = e.target.files?.[0]
                        if (f) void handleFileSelected(f)
                        e.currentTarget.value = ''
                      }}
                    />
                  </div>
                </div>

                {cameraOpen && (
                  <MudraCamera
                    gestureType={currentGesture?.gesture_type}
                    onCapture={(f) => void handleFileSelected(f)}
                    onClose={() => setCameraOpen(false)}
                  />
                )}

                {!imageUrl && !cameraOpen && (
                  <div
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault()
                      const f = e.dataTransfer.files?.[0]
                      if (f) void handleFileSelected(f)
                    }}
                    className="flex min-h-[260px] flex-col items-center justify-center rounded-card border-2 border-dashed border-ochre bg-parchment-50 p-6 text-center"
                  >
                    <Upload className="h-8 w-8 text-burgundy" aria-hidden="true" />
                    <p className="mt-3 font-serif text-xl font-semibold text-ink">Upload a hand or full-body photo, or open your camera</p>
                    <p className="mt-1 max-w-md text-xs leading-5 text-muted">
                      JPG, PNG, or WEBP up to 10 MB. Full-body and upper-body photographs are localized automatically so
                      you can preview and confirm the exact hand crop before analysis.
                    </p>
                    <div className="mt-4 flex flex-wrap justify-center gap-2">
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="min-h-[42px] rounded-control bg-burgundy px-4 text-xs font-semibold text-white hover:bg-burgundy-dark"
                      >
                        Choose Photograph
                      </button>
                      <button
                        type="button"
                        onClick={() => setCameraOpen(true)}
                        className="min-h-[42px] rounded-control border border-burgundy/35 bg-white px-4 text-xs font-semibold text-burgundy-dark hover:bg-burgundy-50"
                      >
                        Use Webcam
                      </button>
                    </div>
                  </div>
                )}

                {imageUrl && (
                  <div className="space-y-4">
                    {localizing && (
                      <p role="status" className="rounded-control bg-burgundy-50 px-3 py-2 text-xs font-medium text-burgundy">
                        Assessing framing and localizing hand regions…
                      </p>
                    )}

                    {localization && (
                      <div className="rounded-control border border-parchment-300 bg-parchment-50 p-3 text-xs space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-white px-2 py-0.5 font-semibold text-ink">
                            Framing: {localization.framing.replace(/_/g, ' ')}
                          </span>
                          <span className="rounded bg-white px-2 py-0.5 font-semibold text-ink">
                            Hands detected: {localization.hands_detected}
                          </span>
                          <span className="rounded bg-white px-2 py-0.5 font-semibold text-burgundy">
                            Quality: {localization.quality_status.replace(/_/g, ' ')}
                          </span>
                        </div>
                        {localization.warnings.map((w, i) => (
                          <p key={i} className="text-terracotta-text">• {w}</p>
                        ))}
                        {localization.guidance.map((g, i) => (
                          <p key={i} className="text-muted">• {g}</p>
                        ))}
                      </div>
                    )}

                    <MudraCropper
                      imageUrl={imageUrl}
                      localization={localization}
                      inputMode={inputMode}
                      cropBox={cropBox}
                      selectedHandIndex={selectedHandIndex}
                      onChangeMode={setInputMode}
                      onChangeCrop={setCropBox}
                      onSelectHand={(idx, box) => {
                        setSelectedHandIndex(idx)
                        if (box) setCropBox(box)
                      }}
                    />

                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-parchment-200 pt-3">
                      <button
                        type="button"
                        onClick={clearCapture}
                        className="inline-flex min-h-[42px] items-center gap-1.5 rounded-control border border-parchment-400 bg-parchment-50 px-3.5 text-xs font-semibold text-ink hover:bg-parchment-200"
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Retake / Clear
                      </button>
                      <button
                        type="button"
                        disabled={analyzing}
                        onClick={() => void runAnalysis()}
                        className="inline-flex min-h-[44px] items-center gap-2 rounded-control bg-burgundy px-5 text-sm font-semibold text-white hover:bg-burgundy-dark disabled:opacity-50"
                      >
                        {analyzing ? 'Running V2 Ensemble…' : 'Analyze Gesture'}
                      </button>
                    </div>
                  </div>
                )}

                {error && (
                  <div role="alert" className="rounded-control border border-terracotta/40 bg-terracotta-50 p-3.5 text-sm text-terracotta-text">
                    {error}
                  </div>
                )}
              </div>
            )}

            {/* Side-by-Side Reference Comparison Workspace */}
            {result && (
              <section aria-label="Reference Comparison" className="rounded-card border border-ochre bg-parchment-50 p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[0.68rem] font-bold uppercase tracking-wider text-burgundy">Reference Comparison</p>
                    <h2 className="font-serif text-xl font-semibold text-ink">Compare Reference Guidance & Your Captured Region</h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowCompare((v) => !v)}
                    className="min-h-[38px] rounded-control border border-burgundy/30 bg-white px-3 text-xs font-semibold text-burgundy"
                  >
                    {showCompare ? 'Hide Comparison' : 'Open Side-by-Side Comparison'}
                  </button>
                </div>

                {showCompare && (
                  <div className="grid gap-4 md:grid-cols-2">
                    <div className="rounded-control border border-parchment-300 bg-white p-4 text-xs space-y-2">
                      <p className="font-bold uppercase tracking-wider text-burgundy">
                        Target Reference: {currentGesture?.display_name ?? result.predicted_display_name}
                      </p>
                      <p className="text-muted">
                        Licensed hand reference photography is pending clearance (no AI-generated hands displayed).
                        Use the documented construction steps below:
                      </p>
                      <ol className="list-decimal space-y-1 pl-4 text-ink">
                        {(currentGesture?.construction_steps ?? []).map((s, i) => (
                          <li key={i}>{s}</li>
                        ))}
                      </ol>
                    </div>

                    <div className="rounded-control border border-parchment-300 bg-white p-4 space-y-2.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <div className="flex gap-1.5">
                          <button
                            type="button"
                            onClick={() => setCompareSource('crop')}
                            className={cn('rounded px-2 py-1 font-semibold', compareSource === 'crop' ? 'bg-burgundy text-white' : 'bg-parchment-200 text-ink')}
                          >
                            Cropped Input
                          </button>
                          <button
                            type="button"
                            onClick={() => setCompareSource('original')}
                            className={cn('rounded px-2 py-1 font-semibold', compareSource === 'original' ? 'bg-burgundy text-white' : 'bg-parchment-200 text-ink')}
                          >
                            Original Photo
                          </button>
                        </div>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            aria-label="Zoom out"
                            onClick={() => setCompareZoom((z) => Math.max(1, Number((z - 0.25).toFixed(2))))}
                            className="rounded border border-parchment-400 p-1"
                          >
                            <ZoomOut className="h-3.5 w-3.5" />
                          </button>
                          <span>{Math.round(compareZoom * 100)}%</span>
                          <button
                            type="button"
                            aria-label="Zoom in"
                            onClick={() => setCompareZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
                            className="rounded border border-parchment-400 p-1"
                          >
                            <ZoomIn className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>
                      <div className="overflow-auto rounded border border-parchment-300 bg-parchment-100 max-h-60">
                        <img
                          src={compareSource === 'crop' ? result.crop_preview_url : imageUrl || result.crop_preview_url}
                          alt="Actual region analyzed by the mudra ensemble"
                          style={{ transform: `scale(${compareZoom})`, transformOrigin: 'center top' }}
                          className="mx-auto max-h-56 object-contain transition-transform"
                        />
                      </div>
                      <p className="text-[0.7rem] text-muted">
                        Input mode: <strong>{result.input.mode.replace(/_/g, ' ')}</strong> ({result.input.analysis_width}×{result.input.analysis_height}px letterboxed to 256×256)
                      </p>
                    </div>
                  </div>
                )}
              </section>
            )}
          </section>

          {/* RIGHT COLUMN: Recognition Result + Educational Feedback + AI Dance Coach */}
          <aside className="space-y-4">
            <section
              aria-label="Recognition results"
              aria-live="polite"
              className="rounded-card border border-parchment-300 bg-parchment-50 p-4 sm:p-5 space-y-4"
            >
              <h2 className="font-serif text-xl font-semibold text-burgundy-dark">Recognition & Feedback</h2>

              {!result ? (
                <p className="text-sm leading-6 text-muted">
                  Capture or upload an image and press <strong>Analyze Gesture</strong> to run real CPU inference on
                  the ConvNeXt-Tiny + EfficientNetV2-S ensemble.
                </p>
              ) : (
                <div className="space-y-4">
                  {/* Honest Status Banner (Icon + Text — never color alone) */}
                  <div
                    className={cn(
                      'rounded-control border p-3.5 text-sm',
                      result.assessment.matched_target
                        ? 'border-forest/40 bg-forest/10 text-forest'
                        : result.assessment.abstained || result.assessment.status === 'low_hand_detail'
                          ? 'border-ochre bg-ochre-50 text-ink'
                          : 'border-burgundy/30 bg-burgundy-50 text-burgundy-dark',
                    )}
                  >
                    <p className="flex items-center gap-2 font-semibold">
                      {result.assessment.matched_target ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                      ) : result.assessment.abstained ? (
                        <HelpCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
                      ) : (
                        <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                      )}
                      <span>{result.assessment.summary}</span>
                    </p>
                    <p className="mt-1 text-xs opacity-90">
                      Status: <code>{result.assessment.status}</code> · Calibration verified:{' '}
                      <strong>{result.assessment.calibration_verified ? 'Yes' : 'No (Provisional)'}</strong>
                    </p>
                  </div>

                  {/* Actual Region Sent Preview */}
                  <div className="flex items-center gap-3 rounded-control border border-parchment-300 bg-white p-2.5">
                    <img
                      src={result.crop_preview_url}
                      alt="Actual cropped region sent to the classifier"
                      className="h-16 w-16 rounded border border-parchment-300 object-cover"
                    />
                    <div className="text-xs leading-5">
                      <p className="font-semibold text-ink">Actual region analyzed</p>
                      <p className="text-muted">Mode: {result.input.mode.replace(/_/g, ' ')}</p>
                      <p className="text-muted">
                        Ensemble: {result.timings_ms.ensemble_ms}ms (ConvNeXt {result.timings_ms.convnext_ms}ms + EffNet {result.timings_ms.efficientnet_ms}ms)
                      </p>
                    </div>
                  </div>

                  {/* Top-3 Predictions */}
                  <div>
                    <p className="text-xs font-bold uppercase tracking-wider text-muted">Top-3 Supported Labels (Raw Ensemble Score)</p>
                    <ol className="mt-2 space-y-2">
                      {result.predictions.map((p) => (
                        <li key={p.model_label} className="rounded-control border border-parchment-300 bg-white p-2.5 text-xs">
                          <div className="flex items-center justify-between font-semibold text-ink">
                            <Link to={`/dance/bharatanatyam/mudras/${p.slug}`} className="hover:text-burgundy hover:underline">
                              {p.rank}. {p.display_name} <span className="font-normal text-muted">({p.model_label})</span>
                            </Link>
                            <span>{(p.raw_score * 100).toFixed(1)}%</span>
                          </div>
                          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-parchment-200">
                            <div
                              className="h-full bg-burgundy"
                              style={{ width: `${Math.min(100, Math.round(p.raw_score * 100))}%` }}
                            />
                          </div>
                          <p className="mt-1 text-[0.68rem] text-muted">
                            ConvNeXt {(p.convnext_score * 100).toFixed(1)}% · EffNetV2 {(p.efficientnet_score * 100).toFixed(1)}% · Provisional temp {(p.provisional_temperature_score * 100).toFixed(1)}%
                          </p>
                        </li>
                      ))}
                    </ol>
                  </div>

                  {/* Educational Guidance */}
                  {result.educational_guidance.length > 0 && (
                    <div className="space-y-1.5 text-xs leading-5 text-ink">
                      <p className="font-bold uppercase tracking-wider text-muted">Guidance</p>
                      {result.educational_guidance.map((g, i) => (
                        <p key={i}>• {g}</p>
                      ))}
                    </div>
                  )}

                  {/* Save Practice & Reflection */}
                  <div className="space-y-2 border-t border-parchment-300 pt-3">
                    <label className="block text-xs font-semibold text-ink">
                      Practice reflection (optional)
                      <textarea
                        rows={2}
                        value={reflection}
                        onChange={(e) => setReflection(e.target.value)}
                        maxLength={500}
                        placeholder="Note one finger or framing cue to carry into your next attempt…"
                        className="mt-1 w-full rounded-control border border-parchment-400 bg-white p-2 text-xs"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => void handleSavePractice()}
                      className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-control bg-forest px-4 text-xs font-semibold text-white hover:bg-forest-900"
                    >
                      <Save className="h-3.5 w-3.5" aria-hidden="true" /> Save Practice Note
                    </button>
                    {saveNotice && <p role="status" className="text-xs font-medium text-forest">{saveNotice}</p>}
                  </div>

                  {/* Limitations */}
                  <details className="text-[0.7rem] text-muted">
                    <summary className="cursor-pointer font-semibold text-ink">Model scope & limitations</summary>
                    <ul className="mt-1.5 list-disc space-y-1 pl-4">
                      {result.limitations.map((lim, i) => (
                        <li key={i}>{lim}</li>
                      ))}
                    </ul>
                  </details>
                </div>
              )}
            </section>

            {/* Context-Aware AI Dance Coach */}
            <DanceCoachWidget
              compact
              gestureSlug={currentGesture?.slug}
              gestureName={currentGesture?.display_name}
              attemptId={result?.id}
            />
          </aside>
        </div>

        {/* Bottom Studio Control Bar */}
        <footer className="mt-6 flex flex-wrap items-center justify-between gap-3 rounded-card border border-parchment-300 bg-parchment-50 px-4 py-3">
          <button
            type="button"
            onClick={() => stepGesture(-1)}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-control border border-parchment-400 bg-white px-4 text-xs font-semibold text-ink hover:bg-parchment-200"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Previous Gesture
          </button>
          <div className="flex flex-wrap gap-2">
            {imageUrl && (
              <button
                type="button"
                onClick={clearCapture}
                className="min-h-[42px] rounded-control border border-parchment-400 bg-white px-4 text-xs font-semibold text-ink hover:bg-parchment-200"
              >
                Retake
              </button>
            )}
            <button
              type="button"
              onClick={() => void handleSavePractice()}
              className="min-h-[42px] rounded-control bg-burgundy px-4 text-xs font-semibold text-white hover:bg-burgundy-dark"
            >
              Save Practice
            </button>
          </div>
          <button
            type="button"
            onClick={() => stepGesture(1)}
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-control border border-parchment-400 bg-white px-4 text-xs font-semibold text-ink hover:bg-parchment-200"
          >
            Next Gesture <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </footer>
      </div>
    </div>
  )
}
