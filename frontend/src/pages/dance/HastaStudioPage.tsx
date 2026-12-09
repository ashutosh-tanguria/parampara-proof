import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  AlertTriangle,
  ArrowRight,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  ExternalLink,
  Hand,
  ListFilter,
  Pause,
  Play,
  RefreshCw,
  RotateCcw,
  Search,
  Sliders,
  Sparkles,
  Upload,
  X,
} from 'lucide-react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { DanceSubnav } from '../../components/dance/DanceSubnav'
import { DanceCoachWidget } from '../../components/dance/DanceCoachWidget'
import { HastaViewport3D } from '../../components/dance/HastaViewport3D'
import { FingerExplorerPanel } from '../../components/dance/FingerExplorerPanel'
import { MudraCamera } from '../../components/dance/MudraCamera'
import { MudraCropper } from '../../components/dance/MudraCropper'
import { Skeleton } from '../../components/ui/basic'
import { useApi, usePageTitle } from '../../lib/hooks'
import {
  analyzeMudraImage,
  localizeMudraImage,
  saveDancePractice,
  saveMudraState,
  updateHastaProgress,
  type CropBox,
  type GesturesPayload,
  type LocalizationResponse,
  type MudraAnalysisResponse,
} from '../../lib/mudra'
import {
  ANIMATED_HASTA_DEFINITIONS,
  ANIMATED_SLUGS,
  resolveHastaDefinition,
} from '../../lib/hasta/gestures'
import { HastaAnimationEngine, type AnimationSnapshot } from '../../lib/hasta/animationEngine'
import { buildLandmarkObservations } from '../../lib/hasta/landmarkChecks'
import type {
  FingerIdentifier,
  HastaLearningMode,
  HastaOverviewPayload,
  PlaybackSpeed,
} from '../../lib/hasta/types'
import { cn } from '../../lib/cn'

const SPEEDS: PlaybackSpeed[] = [0.25, 0.5, 1, 1.5]

const FINGER_LABELS: Record<FingerIdentifier, string> = {
  thumb: 'Thumb',
  index: 'Index finger',
  middle: 'Middle finger',
  ring: 'Ring finger',
  little: 'Little finger',
  wrist: 'Wrist',
  palm: 'Palm',
}

export default function HastaStudioPage() {
  const { gestureSlug } = useParams()
  const [searchParams, setSearchParams] = useSearchParams()
  const navigate = useNavigate()

  const { data: catalog, loading: catalogLoading } = useApi<GesturesPayload>('/api/mudra/gestures')
  const { data: overview, reload: reloadOverview } = useApi<HastaOverviewPayload>('/api/mudra/hasta-studio/overview')

  const initialMode = (searchParams.get('mode') as HastaLearningMode) || 'learn'
  const [mode, setMode] = useState<HastaLearningMode>(
    ['learn', 'follow_along', 'test_yourself'].includes(initialMode) ? initialMode : 'learn',
  )

  const selectedSlug = gestureSlug || searchParams.get('gesture') || 'mayura'

  // Library filters & mobile sheet
  const [search, setSearch] = useState('')
  const [libFilter, setLibFilter] = useState<'all' | 'animated' | 'single_hand' | 'double_hand' | 'saved'>('all')
  const [pathwayId, setPathwayId] = useState<string>('all')
  const [mobileLibOpen, setMobileLibOpen] = useState(false)
  const [localSaved, setLocalSaved] = useState<Record<string, boolean>>({})

  // Right inspector tab
  const [rightTab, setRightTab] = useState<'steps' | 'reference' | 'coach'>('steps')

  // Viewport options
  const [showLabels, setShowLabels] = useState(false)
  const [autoCamera, setAutoCamera] = useState(true)
  const [force2D, setForce2D] = useState(false)
  const [explorerOpen, setExplorerOpen] = useState(false)
  const [testRevealed, setTestRevealed] = useState(false)

  // Animation engine (persistent single instance across renders)
  const engineRef = useRef<HastaAnimationEngine | null>(null)
  if (!engineRef.current) {
    engineRef.current = new HastaAnimationEngine()
  }
  const engine = engineRef.current
  const [anim, setAnim] = useState<AnimationSnapshot>(() => engine.getSnapshot())

  // Follow-along / Test Yourself capture & recognition state (reusing Mudra Studio pipeline)
  const fileInputRef = useRef<HTMLInputElement | null>(null)
  const [cameraOpen, setCameraOpen] = useState(false)
  const [imageFile, setImageFile] = useState<File | null>(null)
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const [localizing, setLocalizing] = useState(false)
  const [localization, setLocalization] = useState<LocalizationResponse | null>(null)
  const [inputMode, setInputMode] = useState<'original_hand_image' | 'automatic_hand_crop' | 'manual_hand_crop'>(
    'original_hand_image',
  )
  const [cropBox, setCropBox] = useState<CropBox>({ x: 0.15, y: 0.15, w: 0.7, h: 0.7 })
  const [selectedHandIndex, setSelectedHandIndex] = useState<number | null>(null)
  const [analyzing, setAnalyzing] = useState(false)
  const [result, setResult] = useState<MudraAnalysisResponse | null>(null)
  const [verifyError, setVerifyError] = useState('')
  const [reflection, setReflection] = useState('')
  const [progressNotice, setProgressNotice] = useState('')

  const gestures = useMemo(() => catalog?.gestures ?? [], [catalog?.gestures])
  const currentMudra = useMemo(
    () => gestures.find((g) => g.slug === selectedSlug) ?? gestures.find((g) => g.slug === 'mayura') ?? gestures[0] ?? null,
    [gestures, selectedSlug],
  )
  const currentDef = useMemo(() => resolveHastaDefinition(currentMudra), [currentMudra])
  const currentProgress = currentMudra ? overview?.progress?.[currentMudra.slug] : undefined

  usePageTitle(
    currentDef ? `${currentDef.displayName} · Hasta Studio` : 'Hasta Studio · Interactive 3D Mudra Builder',
  )

  // Subscribe to animation engine & reduced-motion media preference
  useEffect(() => {
    const unsub = engine.subscribe(setAnim)
    const mq = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null
    if (mq?.matches) engine.setReducedMotion(true)
    const onMqChange = (e: MediaQueryListEvent) => engine.setReducedMotion(e.matches)
    mq?.addEventListener?.('change', onMqChange)
    return () => {
      unsub()
      mq?.removeEventListener?.('change', onMqChange)
    }
  }, [engine])

  // Load gesture into animation engine whenever selected gesture changes, resuming saved step if present
  const loadedSlugRef = useRef<string | null>(null)
  useEffect(() => {
    if (!currentDef) return
    const savedStep = overview?.progress?.[currentDef.slug]?.last_step_index ?? 0
    if (loadedSlugRef.current !== currentDef.slug) {
      loadedSlugRef.current = currentDef.slug
      engine.loadGesture(currentDef, currentDef.steps.length > 0 ? Math.min(savedStep, currentDef.steps.length - 1) : 0)
      setExplorerOpen(false)
      setTestRevealed(false)
      setProgressNotice('')
      // Record gesture opened quietly
      void updateHastaProgress({ gesture_slug: currentDef.slug, step_index: savedStep, opened: true }).catch(() => {})
    }
  }, [currentDef, engine, overview?.progress])

  // Cleanup image preview URL on unmount
  useEffect(() => {
    return () => {
      if (imageUrl) URL.revokeObjectURL(imageUrl)
    }
  }, [imageUrl])

  // Close camera when leaving follow_along / test_yourself modes
  useEffect(() => {
    if (mode === 'learn') {
      setCameraOpen(false)
    }
  }, [mode])

  const filteredGestures = useMemo(() => {
    const q = search.trim().toLowerCase()
    const activePathway =
      pathwayId !== 'all' ? overview?.pathways.find((p) => p.id === pathwayId) ?? null : null
    const pathwaySet = activePathway ? new Set(activePathway.gestures) : null

    return gestures.filter((g) => {
      if (pathwaySet && !pathwaySet.has(g.slug)) return false
      const isSaved = localSaved[g.slug] ?? Boolean(g.saved)
      if (libFilter === 'animated' && !ANIMATED_SLUGS.has(g.slug)) return false
      if (libFilter === 'single_hand' && g.gesture_type !== 'single_hand') return false
      if (libFilter === 'double_hand' && g.gesture_type !== 'double_hand') return false
      if (libFilter === 'saved' && !isSaved) return false
      if (!q) return true
      return [g.display_name, g.model_label, ...g.alternative_names, g.traditional_meaning]
        .join(' ')
        .toLowerCase()
        .includes(q)
    })
  }, [gestures, search, libFilter, pathwayId, overview?.pathways, localSaved])

  const clearCapture = useCallback(() => {
    if (imageUrl) URL.revokeObjectURL(imageUrl)
    setImageFile(null)
    setImageUrl(null)
    setLocalization(null)
    setResult(null)
    setVerifyError('')
    setReflection('')
  }, [imageUrl])

  function selectGesture(slug: string) {
    clearCapture()
    setMobileLibOpen(false)
    const p = new URLSearchParams(searchParams)
    p.delete('gesture')
    const qs = p.toString()
    navigate(`/dance/bharatanatyam/hasta-studio/${slug}${qs ? `?${qs}` : ''}`)
  }

  function changeMode(next: HastaLearningMode) {
    setMode(next)
    setTestRevealed(false)
    const p = new URLSearchParams(searchParams)
    if (next === 'learn') p.delete('mode')
    else p.set('mode', next)
    setSearchParams(p, { replace: true })
  }

  async function toggleBookmark() {
    if (!currentMudra) return
    const next = !(localSaved[currentMudra.slug] ?? Boolean(currentMudra.saved))
    setLocalSaved((prev) => ({ ...prev, [currentMudra.slug]: next }))
    try {
      await saveMudraState(currentMudra.slug, { saved: next })
    } catch {
      setLocalSaved((prev) => ({ ...prev, [currentMudra.slug]: !next }))
    }
  }

  const persistStep = useCallback(
    async (stepIdx: number, opts: { markStepDone?: boolean; markDemoDone?: boolean; markFollowDone?: boolean } = {}) => {
      if (!currentDef) return
      try {
        await updateHastaProgress({
          gesture_slug: currentDef.slug,
          step_index: stepIdx,
          completed_step_index: opts.markStepDone ? stepIdx : undefined,
          demo_completed: opts.markDemoDone ? true : undefined,
          follow_along_completed: opts.markFollowDone ? true : undefined,
        })
        reloadOverview()
        if (opts.markDemoDone) {
          setProgressNotice(`Saved guided demonstration progress for ${currentDef.displayName}.`)
        }
      } catch {
        // Non-blocking persistence error
      }
    },
    [currentDef, reloadOverview],
  )

  function handleStepChange(nextIdx: number) {
    setExplorerOpen(false)
    engine.goToStep(nextIdx, { animate: true })
    void persistStep(nextIdx, { markStepDone: true })
  }

  function handleNextStep() {
    if (!currentDef || currentDef.steps.length === 0) return
    const cur = anim.stepIndex
    if (cur < currentDef.steps.length - 1) {
      const next = cur + 1
      setExplorerOpen(false)
      engine.goToStep(next, { animate: true })
      void persistStep(next, {
        markStepDone: true,
        markDemoDone: next === currentDef.steps.length - 1,
      })
    } else {
      void persistStep(cur, { markStepDone: true, markDemoDone: true })
    }
  }

  function handlePrevStep() {
    if (anim.stepIndex > 0) {
      setExplorerOpen(false)
      const prev = anim.stepIndex - 1
      engine.goToStep(prev, { animate: true })
      void persistStep(prev)
    }
  }

  async function handleFileSelected(file: File) {
    clearCapture()
    const url = URL.createObjectURL(file)
    setImageFile(file)
    setImageUrl(url)
    setCameraOpen(false)
    setLocalizing(true)
    setVerifyError('')
    try {
      const loc = await localizeMudraImage(file, currentMudra?.model_label)
      setLocalization(loc)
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
    } catch (e) {
      setVerifyError(e instanceof Error ? e.message : 'Could not localize hand in image.')
    } finally {
      setLocalizing(false)
    }
  }

  async function runVerification() {
    if (!imageFile || !currentMudra || analyzing) return
    setAnalyzing(true)
    setVerifyError('')
    try {
      const res = await analyzeMudraImage(imageFile, {
        targetGesture: currentMudra.model_label,
        inputMode,
        practiceMode: mode === 'test_yourself' ? 'recall_challenge' : 'guided_practice',
        crop: inputMode === 'manual_hand_crop' ? cropBox : undefined,
        handIndex: inputMode === 'automatic_hand_crop' ? selectedHandIndex : undefined,
      })
      setResult(res)
      if (mode === 'test_yourself') setTestRevealed(true)
      if (mode === 'follow_along') {
        void persistStep(anim.stepIndex, { markFollowDone: true })
      }
    } catch (e) {
      setVerifyError(e instanceof Error ? e.message : 'Mudra recognition is temporarily unavailable.')
    } finally {
      setAnalyzing(false)
    }
  }

  async function saveVerificationReflection() {
    if (!result || !reflection.trim()) return
    try {
      await saveDancePractice({ attempt_id: result.id, reflection: reflection.trim() })
      setProgressNotice('Practice note saved to your Bharatanatyam learning history.')
      setReflection('')
    } catch (e) {
      setVerifyError(e instanceof Error ? e.message : 'Could not save reflection.')
    }
  }

  const landmarkObservations = useMemo(
    () =>
      buildLandmarkObservations(
        localization,
        currentDef?.gestureType ?? 'single_hand',
        currentDef?.slug,
      ),
    [localization, currentDef?.gestureType, currentDef?.slug],
  )

  const currentStep = anim.currentStep ?? (currentDef?.steps[0] ?? null)
  const isAnimated = currentDef?.animationStatus === 'available'
  const isSaved = currentMudra ? localSaved[currentMudra.slug] ?? Boolean(currentMudra.saved) : false
  const completedStepsSet = useMemo(
    () => new Set(currentProgress?.completed_steps ?? []),
    [currentProgress?.completed_steps],
  )
  const completedDemoCount = overview?.completed_demos.length ?? 0

  // Shared library sidebar contents (reused for desktop left column + mobile drawer)
  const libraryPanel = (
    <div className="flex h-full flex-col gap-3">
      <div className="relative">
        <label htmlFor="hasta-search" className="sr-only">
          Search mudras in Hasta Studio
        </label>
        <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted" aria-hidden="true" />
        <input
          id="hasta-search"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search 50 mudras…"
          className="min-h-[40px] w-full rounded-control border border-parchment-400 bg-white pl-9 pr-3 text-sm text-ink placeholder:text-muted/70"
        />
      </div>

      {/* Learning Pathway selector */}
      {overview && overview.pathways.length > 0 && (
        <label className="block">
          <span className="text-[0.68rem] font-bold uppercase tracking-wider text-muted">Learning Pathway</span>
          <select
            value={pathwayId}
            onChange={(e) => setPathwayId(e.target.value)}
            className="mt-1 min-h-[38px] w-full rounded-control border border-parchment-400 bg-white px-2.5 text-xs font-medium text-ink"
          >
            <option value="all">All 50 Mudras ({ANIMATED_HASTA_DEFINITIONS.length} Animated 3D)</option>
            {overview.pathways.map((pw) => (
              <option key={pw.id} value={pw.id}>
                {pw.title} ({pw.gestures.length})
              </option>
            ))}
          </select>
        </label>
      )}

      {/* Compact filter pills */}
      <div className="flex flex-wrap gap-1" role="group" aria-label="Filter gesture library">
        {(
          [
            { id: 'all', label: 'All' },
            { id: 'animated', label: `3D (${ANIMATED_HASTA_DEFINITIONS.length})` },
            { id: 'single_hand', label: 'Single' },
            { id: 'double_hand', label: 'Double' },
            { id: 'saved', label: 'Saved' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setLibFilter(tab.id)}
            className={cn(
              'min-h-[30px] rounded-control px-2.5 text-xs font-semibold transition-colors',
              libFilter === tab.id
                ? 'bg-burgundy text-white'
                : 'border border-parchment-400 bg-white text-ink hover:bg-burgundy-50',
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Gesture List */}
      <ul className="max-h-[460px] flex-1 space-y-1.5 overflow-y-auto pr-1" aria-label="Gesture library">
        {filteredGestures.length === 0 ? (
          <li className="rounded-control border border-parchment-300 bg-parchment-50 p-4 text-center text-xs text-muted">
            No mudras match this filter.
          </li>
        ) : (
          filteredGestures.map((g) => {
            const active = g.slug === currentMudra?.slug
            const has3D = ANIMATED_SLUGS.has(g.slug)
            const done = Boolean(overview?.progress?.[g.slug]?.demo_completed)
            return (
              <li key={g.slug}>
                <button
                  type="button"
                  onClick={() => selectGesture(g.slug)}
                  aria-current={active ? 'true' : undefined}
                  className={cn(
                    'flex min-h-[44px] w-full items-center justify-between gap-2 rounded-control border px-3 py-2 text-left transition-colors',
                    active
                      ? 'border-burgundy bg-burgundy text-white shadow-sm'
                      : 'border-parchment-300 bg-white text-ink hover:border-burgundy/40 hover:bg-burgundy-50/40',
                  )}
                >
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold">{g.display_name}</p>
                    <p className={cn('truncate text-[0.7rem]', active ? 'text-parchment-200' : 'text-muted')}>
                      {g.gesture_type === 'double_hand' ? 'Double' : 'Single'} · {g.traditional_meaning}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1">
                    {done && (
                      <CheckCircle2
                        className={cn('h-3.5 w-3.5', active ? 'text-ochre-light' : 'text-forest')}
                        aria-label="Demonstration completed"
                      />
                    )}
                    <span
                      className={cn(
                        'rounded px-1.5 py-0.5 text-[0.62rem] font-bold uppercase tracking-wider',
                        has3D
                          ? active
                            ? 'bg-ochre text-ink'
                            : 'bg-ochre-50 text-burgundy-dark border border-ochre/60'
                          : active
                            ? 'bg-white/15 text-parchment-100'
                            : 'bg-parchment-200 text-muted',
                      )}
                    >
                      {has3D ? '3D' : 'Ref'}
                    </span>
                  </div>
                </button>
              </li>
            )
          })
        )}
      </ul>
    </div>
  )

  return (
    <div className="pb-16">
      <DanceSubnav />

      <div className="container-page py-5 sm:py-6 space-y-5">
        {/* Top Studio Header Bar */}
        <header className="rounded-card border border-ochre/70 bg-gradient-to-r from-burgundy-50/80 via-parchment-50 to-ochre-50/50 p-4 sm:p-5 shadow-warm">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2 text-[0.7rem] font-bold uppercase tracking-[0.15em] text-burgundy">
                <span className="inline-block h-2 w-2 rotate-45 border border-burgundy" aria-hidden="true" />
                Hasta Studio · Interactive 3D Mudra Builder
              </div>
              <h1 className="mt-1 font-serif text-2xl font-semibold text-burgundy-dark sm:text-3xl">
                {currentDef ? (
                  <>
                    {currentDef.displayName}{' '}
                    <span className="text-base font-normal text-muted">· {currentDef.traditionalMeaning}</span>
                  </>
                ) : (
                  'Hasta Studio'
                )}
              </h1>
              <p className="mt-0.5 text-xs text-muted sm:text-sm">
                Learn every gesture, one movement at a time.{' '}
                <span className="hidden sm:inline">
                  Hasta Studio teaches construction step by step; Mudra Studio verifies performed gestures.
                </span>
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {/* Progress pill */}
              <div className="rounded-control border border-parchment-400 bg-white px-3 py-1.5 text-xs">
                <span className="font-bold text-burgundy-dark">{completedDemoCount}</span>
                <span className="text-muted">/{ANIMATED_HASTA_DEFINITIONS.length} 3D demos completed</span>
              </div>

              {currentMudra && (
                <button
                  type="button"
                  onClick={() => void toggleBookmark()}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-control border border-burgundy/30 bg-white px-3 text-xs font-semibold text-burgundy-dark hover:bg-burgundy-50"
                >
                  {isSaved ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
                  {isSaved ? 'Saved' : 'Save'}
                </button>
              )}

              <Link
                to={`/dance/bharatanatyam/studio?gesture=${currentDef?.slug ?? 'mayura'}`}
                className="inline-flex min-h-[38px] items-center gap-1.5 rounded-control bg-burgundy px-3.5 text-xs font-semibold text-white hover:bg-burgundy-dark"
              >
                <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                Open in Mudra Studio
              </Link>
            </div>
          </div>

          {/* Learning Modes & Mobile Gesture Drawer Button */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-parchment-300 pt-3">
            <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Hasta Studio learning modes">
              {(
                [
                  { id: 'learn', label: 'Learn', hint: 'Guided 3D step-by-step builder (no camera needed)' },
                  { id: 'follow_along', label: 'Follow Along', hint: 'Side-by-side 3D hand & live camera practice' },
                  { id: 'test_yourself', label: 'Test Yourself', hint: 'Perform from name alone, then reveal 3D reference' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={mode === m.id}
                  title={m.hint}
                  onClick={() => changeMode(m.id)}
                  className={cn(
                    'min-h-[38px] rounded-control px-3.5 text-xs font-semibold transition-colors sm:text-sm',
                    mode === m.id
                      ? 'bg-burgundy text-white shadow-sm'
                      : 'border border-parchment-400 bg-white text-ink hover:bg-burgundy-50',
                  )}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setMobileLibOpen(true)}
              className="inline-flex min-h-[38px] items-center gap-1.5 rounded-control border border-burgundy/35 bg-white px-3 text-xs font-semibold text-burgundy-dark lg:hidden"
            >
              <ListFilter className="h-4 w-4" aria-hidden="true" />
              Select Mudra ({gestures.length || 50})
            </button>
          </div>
        </header>

        {progressNotice && (
          <div role="status" className="rounded-control border border-forest/30 bg-forest/5 px-4 py-2.5 text-xs font-medium text-forest flex items-center justify-between gap-2">
            <span>{progressNotice}</span>
            <button type="button" onClick={() => setProgressNotice('')} aria-label="Dismiss notice">
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Mobile Gesture Library Sheet */}
        {mobileLibOpen && (
          <div className="fixed inset-0 z-50 flex items-end bg-ink/50 lg:hidden" role="dialog" aria-modal="true" aria-label="Select a Bharatanatyam Mudra">
            <div className="max-h-[82vh] w-full overflow-y-auto rounded-t-2xl border-t border-ochre bg-parchment-50 p-4 shadow-warm-lg">
              <div className="mb-3 flex items-center justify-between border-b border-parchment-300 pb-2.5">
                <h2 className="font-serif text-xl font-semibold text-burgundy-dark">Gesture Library</h2>
                <button
                  type="button"
                  onClick={() => setMobileLibOpen(false)}
                  aria-label="Close gesture library"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-white text-ink border border-parchment-400"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {libraryPanel}
            </div>
          </div>
        )}

        {catalogLoading ? (
          <Skeleton className="h-[480px] w-full" />
        ) : !currentDef ? (
          <div className="rounded-card border border-parchment-300 bg-parchment-50 p-8 text-center">
            <p className="font-serif text-xl font-semibold text-ink">Unable to load mudra catalog.</p>
          </div>
        ) : (
          /* Main Responsive Studio Workspace */
          <div
            className={cn(
              'grid gap-5 items-start',
              mode === 'learn'
                ? 'lg:grid-cols-[265px_minmax(0,1fr)_330px]'
                : 'lg:grid-cols-[250px_minmax(0,1fr)]',
            )}
          >
            {/* Desktop Left Sidebar — Gesture Library */}
            <aside
              aria-label="Gesture Library Sidebar"
              className="hidden rounded-card border border-parchment-300 bg-parchment-50 p-3.5 shadow-warm lg:block"
            >
              <p className="mb-2 text-xs font-bold uppercase tracking-wider text-burgundy">Gesture Library</p>
              {libraryPanel}
            </aside>

            {/* Center Stage */}
            <section className="min-w-0 space-y-4">
              {/* Side-by-side layout when in Follow Along or Test Yourself */}
              <div className={cn('grid gap-4', mode !== 'learn' && 'xl:grid-cols-2')}>
                {/* 3D Hand Stage (or Recall Hidden Prompt / Text Reference View) */}
                <div className="min-w-0 space-y-3">
                  {mode === 'test_yourself' && !testRevealed ? (
                    <div
                      data-testid="hasta-test-hidden"
                      className="flex min-h-[360px] flex-col items-center justify-center rounded-card border-2 border-dashed border-ochre bg-parchment-50 p-6 text-center shadow-warm"
                    >
                      <span className="rounded bg-burgundy-50 px-2.5 py-1 text-[0.7rem] font-bold uppercase tracking-wider text-burgundy">
                        Active Recall · Test Yourself
                      </span>
                      <h2 className="mt-3 font-serif text-3xl font-semibold text-burgundy-dark">
                        {currentDef.displayName}
                      </h2>
                      <p className="mt-1 text-sm text-muted">
                        {currentDef.sanskritTerm} ·{' '}
                        {currentDef.gestureType === 'double_hand' ? 'Double-Hand (Samyuta)' : 'Single-Hand (Asamyuta)'}
                      </p>
                      <p className="mt-3 max-w-md text-xs leading-6 text-muted">
                        Form <strong>{currentDef.displayName}</strong> from memory without looking at the 3D hand.
                        Capture or upload your photo on the right to verify with the V2 ensemble, then reveal the
                        animated reference to compare.
                      </p>
                      <button
                        type="button"
                        onClick={() => setTestRevealed(true)}
                        className="mt-5 inline-flex min-h-[42px] items-center gap-2 rounded-control border border-burgundy/40 bg-white px-4 text-sm font-semibold text-burgundy-dark hover:bg-burgundy-50"
                      >
                        <Eye className="h-4 w-4" aria-hidden="true" /> Reveal 3D Demonstration
                      </button>
                    </div>
                  ) : isAnimated ? (
                    <HastaViewport3D
                      engine={engine}
                      pose={anim.currentPose}
                      step={currentStep}
                      gestureName={currentDef.displayName}
                      configuration={currentDef.gestureType === 'double_hand' ? 'double_hand' : 'single_hand'}
                      recommendedPreset={currentStep?.cameraPreset}
                      autoCamera={autoCamera}
                      onToggleAutoCamera={() => setAutoCamera((v) => !v)}
                      showLabels={showLabels}
                      onToggleLabels={() => setShowLabels((v) => !v)}
                      force2D={force2D}
                      onToggle2D={() => setForce2D((v) => !v)}
                      compact={mode !== 'learn'}
                    />
                  ) : (
                    /* Honest Text & Reference Learning View for the remaining 36 mudras */
                    <div
                      data-testid="hasta-reference-only"
                      className="rounded-card border border-parchment-400 bg-parchment-50 p-6 shadow-warm space-y-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="rounded bg-parchment-200 px-2.5 py-1 text-[0.7rem] font-bold uppercase tracking-wider text-ink">
                          Text & Reference Learning · 3D Animation Pending Review
                        </span>
                        <span className="text-xs text-muted">Model label: {currentDef.modelLabel}</span>
                      </div>
                      <p className="text-sm leading-6 text-ink">{currentDef.description}</p>
                      <div className="rounded-control border border-parchment-300 bg-white p-4">
                        <h2 className="font-serif text-lg font-semibold text-burgundy-dark">
                          Sourced Construction Steps
                        </h2>
                        <ol className="mt-2 list-decimal space-y-2 pl-5 text-sm leading-6 text-ink">
                          {(currentMudra?.construction_steps ?? []).map((s, i) => (
                            <li key={i}>{s}</li>
                          ))}
                        </ol>
                      </div>
                      <p className="text-xs leading-5 text-muted">
                        We do not fabricate unreviewed 3D poses. You can study the sourced instructions here, practise
                        with Follow Along camera verification, or switch to one of the {ANIMATED_HASTA_DEFINITIONS.length}{' '}
                        animated 3D demonstrations.
                      </p>
                      <button
                        type="button"
                        onClick={() => selectGesture('mayura')}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-control bg-burgundy px-3.5 text-xs font-semibold text-white hover:bg-burgundy-dark"
                      >
                        Try Animated Mayura Demo <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  )}

                  {/* Honest provenance strip beneath 3D stage */}
                  {isAnimated && (mode !== 'test_yourself' || testRevealed) && (
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-control border border-parchment-300 bg-parchment-50 px-3 py-2 text-[0.72rem] text-muted">
                      <span>
                        <strong className="text-ink">Visualization:</strong> Procedural articulated 3D hand · Team-curated
                        from Abhinaya Darpana (pending practitioner review).
                      </span>
                      {mode === 'learn' && (
                        <button
                          type="button"
                          onClick={() => setExplorerOpen((v) => !v)}
                          className="inline-flex items-center gap-1 font-semibold text-burgundy hover:underline"
                        >
                          <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
                          {explorerOpen ? 'Close Finger Explorer' : 'Free Finger Explorer'}
                        </button>
                      )}
                      {mode === 'test_yourself' && testRevealed && (
                        <button
                          type="button"
                          onClick={() => setTestRevealed(false)}
                          className="inline-flex items-center gap-1 font-semibold text-burgundy hover:underline"
                        >
                          <EyeOff className="h-3.5 w-3.5" aria-hidden="true" /> Hide 3D Reference
                        </button>
                      )}
                    </div>
                  )}

                  {/* Optional Free Finger Articulation Explorer */}
                  {mode === 'learn' && isAnimated && explorerOpen && (
                    <FingerExplorerPanel
                      pose={anim.currentPose}
                      onChangePose={(nextPose) => engine.setManualPose(nextPose)}
                      onSnapToGesture={() => {
                        setExplorerOpen(false)
                        engine.goToStep(anim.stepIndex, { animate: true })
                      }}
                    />
                  )}
                </div>

                {/* Right side of Split Stage in Follow Along / Test Yourself: Camera + Localization + Recognition */}
                {mode !== 'learn' && (
                  <div className="min-w-0 space-y-4 rounded-card border border-burgundy/25 bg-white p-4 shadow-warm">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-parchment-300 pb-3">
                      <div>
                        <p className="text-[0.7rem] font-bold uppercase tracking-wider text-burgundy">
                          {mode === 'follow_along' ? 'Follow Along · Side-by-Side Practice' : 'Test Yourself · Verify Performed Gesture'}
                        </p>
                        <p className="text-xs text-muted">
                          Perform the <strong>completed {currentDef.displayName}</strong> gesture, then capture or upload a
                          static photograph for the existing V2 ensemble.
                        </p>
                      </div>
                    </div>

                    {/* Capture / Upload controls */}
                    {!cameraOpen && !imageUrl && (
                      <div className="grid gap-3 sm:grid-cols-2">
                        <button
                          type="button"
                          onClick={() => setCameraOpen(true)}
                          className="flex min-h-[110px] flex-col items-center justify-center gap-2 rounded-card border-2 border-dashed border-burgundy/35 bg-burgundy-50/50 p-4 text-center transition-colors hover:bg-burgundy-50"
                        >
                          <Camera className="h-6 w-6 text-burgundy" aria-hidden="true" />
                          <span className="text-sm font-semibold text-burgundy-dark">Open Live Camera</span>
                          <span className="text-[0.7rem] text-muted">Local preview · Explicit static capture only</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="flex min-h-[110px] flex-col items-center justify-center gap-2 rounded-card border-2 border-dashed border-parchment-400 bg-parchment-50 p-4 text-center transition-colors hover:border-burgundy/40"
                        >
                          <Upload className="h-6 w-6 text-forest" aria-hidden="true" />
                          <span className="text-sm font-semibold text-ink">Upload Photograph</span>
                          <span className="text-[0.7rem] text-muted">Close-up hand or upper/full-body JPEG/PNG</span>
                        </button>
                      </div>
                    )}

                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      className="hidden"
                      aria-label="Upload mudra photograph for verification"
                      onChange={(e) => {
                        const f = e.target.files?.[0]
                        if (f) void handleFileSelected(f)
                        e.currentTarget.value = ''
                      }}
                    />

                    {cameraOpen && (
                      <MudraCamera
                        gestureType={currentDef.gestureType}
                        onCapture={(file) => void handleFileSelected(file)}
                        onClose={() => setCameraOpen(false)}
                      />
                    )}

                    {imageUrl && (
                      <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-ink">
                            {localizing ? 'Running MediaPipe hand localization…' : 'Review framing & hand crop'}
                          </span>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                clearCapture()
                                setCameraOpen(true)
                              }}
                              className="inline-flex min-h-[34px] items-center gap-1 rounded-control border border-parchment-400 bg-white px-2.5 text-xs font-semibold text-ink hover:bg-parchment-200"
                            >
                              <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Retake
                            </button>
                            <button
                              type="button"
                              onClick={clearCapture}
                              className="min-h-[34px] rounded-control border border-parchment-400 bg-white px-2.5 text-xs font-semibold text-muted hover:text-ink"
                            >
                              Clear
                            </button>
                          </div>
                        </div>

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

                        {/* Optional MediaPipe Landmark Geometric Observations */}
                        {landmarkObservations.length > 0 && (
                          <div className="rounded-control border border-parchment-300 bg-parchment-50 p-3 space-y-1.5">
                            <p className="text-[0.68rem] font-bold uppercase tracking-wider text-burgundy">
                              MediaPipe Landmark Observations (Experimental Visual Aid)
                            </p>
                            <ul className="space-y-1 text-xs">
                              {landmarkObservations.map((o) => (
                                <li key={o.id} className="leading-5">
                                  <strong className={o.status === 'attention' ? 'text-terracotta-text' : 'text-ink'}>
                                    {o.label}:
                                  </strong>{' '}
                                  <span className="text-muted">{o.detail}</span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        )}

                        <button
                          type="button"
                          disabled={analyzing || localizing}
                          onClick={() => void runVerification()}
                          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-control bg-burgundy px-4 text-sm font-semibold text-white hover:bg-burgundy-dark disabled:opacity-50"
                        >
                          <Sparkles className="h-4 w-4" aria-hidden="true" />
                          {analyzing ? 'Analyzing with V2 Ensemble…' : `Verify ${currentDef.displayName} with AI`}
                        </button>
                      </div>
                    )}

                    {verifyError && (
                      <div role="alert" className="flex items-start gap-2 rounded-control border border-terracotta/40 bg-terracotta-50 p-3 text-xs text-terracotta-text">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>{verifyError}</span>
                      </div>
                    )}

                    {/* Real V2 Ensemble Recognition Results */}
                    {result && (
                      <div
                        data-testid="hasta-verification-result"
                        className="space-y-3 rounded-card border border-burgundy/25 bg-burgundy-50/40 p-4"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <p className="text-[0.68rem] font-bold uppercase tracking-wider text-burgundy">
                              V2 Ensemble Recognition · Intended: {currentDef.displayName}
                            </p>
                            <p className="mt-0.5 font-serif text-xl font-semibold text-burgundy-dark">
                              Predicted: {result.predicted_display_name}{' '}
                              <span className="text-xs font-sans font-normal text-muted">({result.predicted_gesture})</span>
                            </p>
                          </div>
                          <span
                            className={cn(
                              'rounded px-2.5 py-1 text-xs font-bold',
                              result.assessment.matched_target
                                ? 'bg-forest text-white'
                                : result.assessment.abstained
                                  ? 'bg-ochre text-ink'
                                  : 'bg-terracotta text-white',
                            )}
                          >
                            {result.assessment.matched_target
                              ? 'Matches Target'
                              : result.assessment.abstained
                                ? 'Uncertain / Review'
                                : 'Different Label'}
                          </span>
                        </div>

                        <p className="text-xs leading-5 text-ink">{result.assessment.summary}</p>

                        {/* Top 3 alternatives */}
                        <ul className="space-y-1 text-xs">
                          {result.predictions.slice(0, 3).map((p) => (
                            <li
                              key={p.model_label}
                              className="flex items-center justify-between rounded bg-white px-2.5 py-1.5 border border-parchment-300"
                            >
                              <span className="font-semibold text-ink">
                                #{p.rank} {p.display_name}{' '}
                                <span className="font-normal text-muted">({p.model_label})</span>
                              </span>
                              <span className="text-muted">
                                Raw {Math.round(p.raw_score * 100)}% · Prov. {Math.round(p.provisional_temperature_score * 100)}%
                              </span>
                            </li>
                          ))}
                        </ul>

                        <p className="text-[0.7rem] leading-4 text-muted">
                          Provisional calibration only (not a percentage of finger-position correctness). Compare your hand
                          visually against the 3D demonstration and sourced steps.
                        </p>

                        {/* Save quick practice reflection */}
                        <div className="flex gap-2">
                          <input
                            type="text"
                            value={reflection}
                            onChange={(e) => setReflection(e.target.value)}
                            placeholder="Add a brief practice reflection…"
                            maxLength={400}
                            className="min-h-[38px] flex-1 rounded-control border border-parchment-400 bg-white px-2.5 text-xs"
                          />
                          <button
                            type="button"
                            disabled={!reflection.trim()}
                            onClick={() => void saveVerificationReflection()}
                            className="min-h-[38px] rounded-control bg-forest px-3 text-xs font-semibold text-white hover:bg-forest-900 disabled:opacity-50"
                          >
                            Save Note
                          </button>
                        </div>
                      </div>
                    )}

                    {/* Embedded Step-Aware Dance Coach right below verification in Follow Along / Test Yourself */}
                    <DanceCoachWidget
                      gestureSlug={currentDef.slug}
                      gestureName={currentDef.displayName}
                      attemptId={result?.id}
                      compact
                      hastaContext={
                        currentStep
                          ? {
                              stepIndex: anim.stepIndex,
                              stepId: currentStep.id,
                              stepTitle: currentStep.title,
                              instruction: currentStep.instruction,
                              highlightedFingers: currentStep.highlightedFingers,
                              landmarkObservations: landmarkObservations.map((o) => `${o.label}: ${o.detail}`),
                            }
                          : undefined
                      }
                    />
                  </div>
                )}
              </div>

              {/* Bottom Animation Transport & Step Timeline Bar */}
              {isAnimated && (mode !== 'test_yourself' || testRevealed) && (
                <section
                  aria-label="Animation timeline and playback controls"
                  className="rounded-card border border-parchment-300 bg-white p-3.5 shadow-warm space-y-3"
                >
                  {/* Step timeline pills */}
                  <div className="flex flex-wrap items-center gap-1.5" role="list" aria-label="Construction steps">
                    {currentDef.steps.map((s, idx) => {
                      const active = idx === anim.stepIndex
                      const visited = completedStepsSet.has(idx) || idx < anim.stepIndex
                      return (
                        <button
                          key={s.id}
                          type="button"
                          onClick={() => handleStepChange(idx)}
                          aria-current={active ? 'step' : undefined}
                          className={cn(
                            'inline-flex min-h-[34px] items-center gap-1.5 rounded-control border px-2.5 text-xs font-semibold transition-colors',
                            active
                              ? 'border-burgundy bg-burgundy text-white'
                              : visited
                                ? 'border-forest/35 bg-forest/5 text-forest hover:bg-forest/10'
                                : 'border-parchment-400 bg-parchment-50 text-ink hover:border-burgundy/40',
                          )}
                        >
                          <span>{idx + 1}.</span>
                          <span className="max-w-[140px] truncate">{s.title}</span>
                        </button>
                      )
                    })}
                  </div>

                  {/* Continuous timeline seek slider */}
                  <div className="flex items-center gap-3">
                    <label htmlFor="hasta-timeline-seek" className="text-[0.72rem] font-semibold text-muted shrink-0">
                      Timeline
                    </label>
                    <input
                      id="hasta-timeline-seek"
                      type="range"
                      min={0}
                      max={100}
                      value={Math.round(anim.overallProgress * 100)}
                      onChange={(e) => engine.seekTimeline(Number(e.target.value) / 100)}
                      className="flex-1 accent-burgundy"
                    />
                    <span className="w-16 text-right text-xs font-semibold text-ink">
                      Step {anim.stepIndex + 1}/{anim.stepCount}
                    </span>
                  </div>

                  {/* Transport controls */}
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-parchment-200 pt-2.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        disabled={anim.stepIndex === 0}
                        onClick={handlePrevStep}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-control border border-parchment-400 bg-parchment-50 px-3 text-xs font-semibold text-ink hover:bg-parchment-200 disabled:opacity-40"
                      >
                        <ChevronLeft className="h-4 w-4" aria-hidden="true" /> Previous
                      </button>

                      <button
                        type="button"
                        onClick={() => engine.togglePlayPause()}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-control bg-burgundy px-3.5 text-xs font-semibold text-white hover:bg-burgundy-dark"
                      >
                        {anim.isPlaying ? <Pause className="h-3.5 w-3.5" aria-hidden="true" /> : <Play className="h-3.5 w-3.5" aria-hidden="true" />}
                        {anim.isPlaying ? 'Pause' : 'Play'}
                      </button>

                      <button
                        type="button"
                        onClick={handleNextStep}
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-control border border-burgundy/40 bg-burgundy-50 px-3 text-xs font-semibold text-burgundy-dark hover:bg-burgundy/10"
                      >
                        {anim.stepIndex < anim.stepCount - 1 ? (
                          <>
                            Next <ChevronRight className="h-4 w-4" aria-hidden="true" />
                          </>
                        ) : (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Complete
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => engine.replayCurrentStep()}
                        title="Replay current step"
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-control border border-parchment-400 bg-white px-2.5 text-xs font-semibold text-ink hover:bg-parchment-200"
                      >
                        <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" /> Replay Step
                      </button>

                      <button
                        type="button"
                        onClick={() => engine.replayFullGesture()}
                        title="Play complete gesture sequence from start to finish"
                        className="inline-flex min-h-[38px] items-center gap-1 rounded-control border border-parchment-400 bg-white px-2.5 text-xs font-semibold text-ink hover:bg-parchment-200"
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Replay Full
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {/* Speed selector */}
                      <div className="flex items-center gap-1 rounded-control border border-parchment-300 bg-parchment-50 p-0.5" role="group" aria-label="Playback speed">
                        {SPEEDS.map((sp) => (
                          <button
                            key={sp}
                            type="button"
                            onClick={() => engine.setSpeed(sp)}
                            className={cn(
                              'min-h-[28px] rounded px-2 text-xs font-semibold transition-colors',
                              anim.speed === sp ? 'bg-burgundy text-white' : 'text-muted hover:text-ink',
                            )}
                          >
                            {sp}×
                          </button>
                        ))}
                      </div>

                      <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-medium text-ink">
                        <input
                          type="checkbox"
                          checked={anim.autoplay}
                          onChange={(e) => engine.setAutoplay(e.target.checked)}
                        />
                        Autoplay
                      </label>

                      {mode === 'learn' && (
                        <button
                          type="button"
                          onClick={() => changeMode('follow_along')}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-control bg-forest px-3.5 text-xs font-semibold text-white hover:bg-forest-900"
                        >
                          <Camera className="h-3.5 w-3.5" aria-hidden="true" /> Practise with AI
                        </button>
                      )}
                    </div>
                  </div>
                </section>
              )}
            </section>

            {/* Desktop Right Inspector Column (in Learn mode) */}
            {mode === 'learn' && (
              <aside
                aria-label="Current Step Instructions and AI Coach"
                className="min-w-0 rounded-card border border-parchment-300 bg-white p-4 shadow-warm space-y-4"
              >
                {/* Right inspector tabs */}
                <div className="grid grid-cols-3 gap-1 rounded-control border border-parchment-300 bg-parchment-100 p-1" role="tablist">
                  {(
                    [
                      { id: 'steps', label: 'Current Step' },
                      { id: 'reference', label: 'Reference' },
                      { id: 'coach', label: 'AI Coach' },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      role="tab"
                      aria-selected={rightTab === t.id}
                      onClick={() => setRightTab(t.id)}
                      className={cn(
                        'min-h-[34px] rounded text-xs font-semibold transition-colors',
                        rightTab === t.id ? 'bg-burgundy text-white shadow-sm' : 'text-muted hover:text-ink',
                      )}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>

                {rightTab === 'steps' && (
                  <div className="space-y-4">
                    {isAnimated && currentStep ? (
                      <>
                        <div>
                          <p className="text-[0.68rem] font-bold uppercase tracking-wider text-burgundy">
                            Step {anim.stepIndex + 1} of {anim.stepCount}
                            {currentStep.activeHands && currentDef.gestureType === 'double_hand' && (
                              <span className="ml-2 text-terracotta-text">
                                · {currentStep.activeHands.length === 2 ? 'Both Hands' : `${currentStep.activeHands[0]} Hand`}
                              </span>
                            )}
                          </p>
                          <h2 className="mt-1 font-serif text-xl font-semibold text-ink">{currentStep.title}</h2>
                          <p className="mt-2 text-sm leading-6 text-ink/90">{currentStep.instruction}</p>
                        </div>

                        {/* Highlighted Fingers */}
                        <div className="rounded-control border border-ochre/70 bg-ochre-50/60 p-3">
                          <p className="flex items-center gap-1.5 text-[0.7rem] font-bold uppercase tracking-wider text-burgundy-dark">
                            <Hand className="h-3.5 w-3.5 text-ochre" aria-hidden="true" /> Highlighted Focus Area
                          </p>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {currentStep.highlightedFingers.map((f) => (
                              <span
                                key={f}
                                className="rounded-control border border-ochre bg-white px-2.5 py-1 text-xs font-semibold text-burgundy-dark"
                              >
                                {FINGER_LABELS[f]}
                              </span>
                            ))}
                          </div>
                        </div>

                        {/* Self-checks */}
                        <div className="rounded-control border border-parchment-300 bg-parchment-50 p-3">
                          <p className="text-[0.7rem] font-bold uppercase tracking-wider text-forest">Self-Check Cues</p>
                          <ul className="mt-1.5 list-disc space-y-1 pl-4 text-xs leading-5 text-ink/90">
                            {currentStep.selfChecks.map((chk, i) => (
                              <li key={i}>{chk}</li>
                            ))}
                          </ul>
                        </div>

                        <div className="flex flex-wrap gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => void persistStep(anim.stepIndex, { markStepDone: true, markDemoDone: anim.stepIndex === anim.stepCount - 1 })}
                            className="inline-flex min-h-[38px] flex-1 items-center justify-center gap-1.5 rounded-control border border-forest/40 bg-forest/5 px-3 text-xs font-semibold text-forest hover:bg-forest/10"
                          >
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            {currentProgress?.demo_completed ? 'Demo Recorded ✓' : 'Save Step Progress'}
                          </button>
                          <button
                            type="button"
                            onClick={() => setRightTab('coach')}
                            className="inline-flex min-h-[38px] items-center gap-1 rounded-control border border-burgundy/30 bg-burgundy-50 px-3 text-xs font-semibold text-burgundy-dark hover:bg-burgundy/10"
                          >
                            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Ask Coach
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className="space-y-3 text-sm">
                        <h2 className="font-serif text-xl font-semibold text-ink">{currentDef.displayName}</h2>
                        <p className="text-xs leading-6 text-muted">{currentDef.description}</p>
                        <ul className="list-disc space-y-1 pl-4 text-xs leading-5 text-ink">
                          {(currentMudra?.self_check_guidance ?? []).map((tip, i) => (
                            <li key={i}>{tip}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                )}

                {rightTab === 'reference' && (
                  <div className="space-y-3 text-xs leading-5">
                    <div>
                      <p className="font-bold uppercase tracking-wider text-burgundy">Classical Identity</p>
                      <p className="mt-1 text-sm font-semibold text-ink">
                        {currentDef.displayName} · {currentDef.sanskritTerm}
                      </p>
                      <p className="text-muted">
                        Dataset model label: <code>{currentDef.modelLabel}</code> · Meaning: {currentDef.traditionalMeaning}
                      </p>
                      <p className="mt-1 text-muted">Alt spellings: {currentDef.alternativeNames.join(', ')}</p>
                    </div>

                    {currentMudra && (
                      <div>
                        <p className="font-bold uppercase tracking-wider text-burgundy">Traditional Uses (Viniyoga)</p>
                        <ul className="mt-1 list-disc space-y-1 pl-4 text-ink/90">
                          {currentMudra.cultural_uses.map((u, i) => (
                            <li key={i}>{u}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <div className="rounded-control border border-parchment-300 bg-parchment-50 p-2.5">
                      <p className="font-bold text-ink">Review & Provenance Status</p>
                      <p className="mt-1 text-muted">
                        Status: <code>{currentDef.reviewStatus}</code>. Procedural 3D poses are team-curated from
                        published treatises and do not claim practitioner sign-off.
                      </p>
                    </div>

                    <div>
                      <p className="font-bold uppercase tracking-wider text-burgundy">Credited Sources</p>
                      <ul className="mt-1.5 space-y-1.5">
                        {currentDef.references.map((ref) => (
                          <li key={ref.id} className="rounded border border-parchment-300 bg-parchment-50 p-2">
                            <a
                              href={ref.url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 font-semibold text-burgundy hover:underline"
                            >
                              {ref.title} <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                            </a>
                            <p className="text-[0.68rem] text-muted">{ref.attribution}</p>
                          </li>
                        ))}
                      </ul>
                    </div>

                    <Link
                      to={`/dance/bharatanatyam/mudras/${currentDef.slug}`}
                      className="inline-flex items-center gap-1 font-semibold text-burgundy hover:underline"
                    >
                      <BookOpen className="h-3.5 w-3.5" aria-hidden="true" /> Full Encyclopedia Entry
                    </Link>
                  </div>
                )}

                {rightTab === 'coach' && (
                  <DanceCoachWidget
                    gestureSlug={currentDef.slug}
                    gestureName={currentDef.displayName}
                    compact
                    hastaContext={
                      currentStep
                        ? {
                            stepIndex: anim.stepIndex,
                            stepId: currentStep.id,
                            stepTitle: currentStep.title,
                            instruction: currentStep.instruction,
                            highlightedFingers: currentStep.highlightedFingers,
                          }
                        : undefined
                    }
                  />
                )}
              </aside>
            )}
          </div>
        )}
      </div>
    </div>
  )
}
