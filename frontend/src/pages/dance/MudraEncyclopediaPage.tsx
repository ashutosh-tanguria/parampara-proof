import { useMemo, useState } from 'react'
import { Bookmark, BookmarkCheck, Camera, CheckCircle2, Hand, Search } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { DanceSubnav } from '../../components/dance/DanceSubnav'
import { Skeleton } from '../../components/ui/basic'
import { useApi, usePageTitle } from '../../lib/hooks'
import { saveMudraState, type GesturesPayload, type MudraRecord } from '../../lib/mudra'
import { ANIMATED_SLUGS } from '../../lib/hasta/gestures'
import { cn } from '../../lib/cn'

export default function MudraEncyclopediaPage() {
  usePageTitle('Bharatanatyam Mudra Encyclopedia · 50 Gestures')
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState(params.get('q') ?? '')
  const [gestureType, setGestureType] = useState(params.get('type') ?? 'all')
  const [difficulty, setDifficulty] = useState('all')
  const [savedOnly, setSavedOnly] = useState(false)
  const [studyMode, setStudyMode] = useState(false)

  const { data, loading, error, reload } = useApi<GesturesPayload>('/api/mudra/gestures')
  const [localSaved, setLocalSaved] = useState<Record<string, boolean>>({})

  const filtered = useMemo(() => {
    const list = data?.gestures ?? []
    const q = query.trim().toLowerCase()
    return list.filter((m) => {
      const isSaved = localSaved[m.slug] ?? Boolean(m.saved)
      if (savedOnly && !isSaved) return false
      if (gestureType !== 'all' && m.gesture_type !== gestureType) return false
      if (difficulty !== 'all' && m.difficulty !== difficulty) return false
      if (q) {
        const hay = [
          m.model_label,
          m.display_name,
          ...m.alternative_names,
          m.traditional_meaning,
          m.description,
          ...m.cultural_uses,
        ]
          .join(' ')
          .toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [data, query, gestureType, difficulty, savedOnly, localSaved])

  async function toggleSave(m: MudraRecord) {
    const next = !(localSaved[m.slug] ?? Boolean(m.saved))
    setLocalSaved((prev) => ({ ...prev, [m.slug]: next }))
    try {
      await saveMudraState(m.slug, { saved: next })
    } catch {
      setLocalSaved((prev) => ({ ...prev, [m.slug]: !next }))
    }
  }

  function selectType(next: string) {
    setGestureType(next)
    const p = new URLSearchParams(params)
    if (next === 'all') p.delete('type')
    else p.set('type', next)
    setParams(p, { replace: true })
  }

  return (
    <div className="pb-16">
      <DanceSubnav />

      <div className="container-page py-8 sm:py-10">
        <header className="border-b border-ochre pb-6">
          <p className="text-[0.7rem] font-bold uppercase tracking-[0.16em] text-burgundy">
            50-Class Bharatanatyam Catalog · Derived from V2 Model Labels
          </p>
          <div className="mt-2 flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="font-serif text-3xl font-semibold text-burgundy-dark sm:text-5xl">
                Mudra Encyclopedia
              </h1>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">
                Every one of the 50 exported gesture labels (29 single-hand Asamyuta Hastas and 21 double-hand Samyuta
                Hastas), mapped to traditional spellings, step-by-step construction cues, and cultural uses.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setStudyMode((v) => !v)}
                className={cn(
                  'min-h-[42px] rounded-control border px-4 text-sm font-semibold transition-colors',
                  studyMode
                    ? 'border-burgundy bg-burgundy text-white'
                    : 'border-burgundy/30 bg-parchment-50 text-burgundy-dark hover:bg-burgundy-50',
                )}
              >
                {studyMode ? 'Study Mode: Construction Expanded' : 'Enable Study Mode'}
              </button>
              <Link
                to="/dance/bharatanatyam/hasta-studio"
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-control bg-burgundy px-4 text-sm font-semibold text-white hover:bg-burgundy-dark"
              >
                <Hand className="h-4 w-4" aria-hidden="true" /> Open Hasta Studio (3D)
              </Link>
              <Link
                to="/dance/bharatanatyam/studio"
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-control bg-forest px-4 text-sm font-semibold text-white hover:bg-forest-900"
              >
                <Camera className="h-4 w-4" aria-hidden="true" /> Open Mudra Studio
              </Link>
            </div>
          </div>
        </header>

        {/* Search & Filter Controls */}
        <section aria-label="Search and filter mudras" className="mt-6 space-y-4">
          <div className="grid gap-3 md:grid-cols-[1fr_auto_auto]">
            <label className="relative block">
              <span className="sr-only">Search mudras by name, alternative spelling, or meaning</span>
              <Search className="pointer-events-none absolute left-3.5 top-3.5 h-4 w-4 text-muted" aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by name, spelling (e.g. Pataka, Tripataka, Shikhara), or meaning…"
                className="min-h-[44px] w-full rounded-control border border-parchment-400 bg-white pl-10 pr-4 text-sm text-ink placeholder:text-muted/70"
              />
            </label>

            <label className="flex items-center gap-2 text-sm font-medium text-ink">
              <span className="sr-only">Filter by difficulty</span>
              <select
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value)}
                className="min-h-[44px] rounded-control border border-parchment-400 bg-white px-3 text-sm"
              >
                <option value="all">All levels</option>
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
              </select>
            </label>

            <button
              type="button"
              onClick={() => setSavedOnly((v) => !v)}
              aria-pressed={savedOnly}
              className={cn(
                'inline-flex min-h-[44px] items-center gap-2 rounded-control border px-4 text-sm font-semibold',
                savedOnly
                  ? 'border-burgundy bg-burgundy text-white'
                  : 'border-parchment-400 bg-white text-ink hover:bg-parchment-200',
              )}
            >
              <Bookmark className="h-4 w-4" aria-hidden="true" /> Saved Only
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Gesture type filter">
            {[
              { id: 'all', label: `All Gestures (${data?.catalog_total ?? 50})` },
              { id: 'single_hand', label: `Single-Hand · Asamyuta (${data?.single_hand_total ?? 29})` },
              { id: 'double_hand', label: `Double-Hand · Samyuta (${data?.double_hand_total ?? 21})` },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => selectType(tab.id)}
                className={cn(
                  'min-h-[40px] rounded-control border px-3.5 text-sm font-medium transition-colors',
                  gestureType === tab.id
                    ? 'border-burgundy bg-burgundy text-white'
                    : 'border-parchment-400 bg-parchment-50 text-ink hover:border-burgundy/40',
                )}
              >
                {tab.label}
              </button>
            ))}
            <span className="ml-auto text-xs text-muted">
              Showing <strong className="text-ink">{filtered.length}</strong> of {data?.catalog_total ?? 50}
            </span>
          </div>
        </section>

        {error && (
          <div className="mt-6 rounded-card border border-terracotta/40 bg-terracotta-50 p-4 text-sm text-terracotta-text">
            {error.message}{' '}
            <button type="button" onClick={reload} className="ml-2 underline">
              Retry
            </button>
          </div>
        )}

        {loading ? (
          <div className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-48" />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="mt-8 rounded-card border border-parchment-300 bg-parchment-50 p-8 text-center">
            <p className="font-serif text-xl font-semibold text-ink">No matching mudras</p>
            <p className="mt-1 text-sm text-muted">Try clearing your search or switching gesture filters.</p>
          </div>
        ) : (
          <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {filtered.map((m) => {
              const isSaved = localSaved[m.slug] ?? Boolean(m.saved)
              return (
                <li
                  key={m.slug}
                  className="flex flex-col justify-between rounded-card border border-parchment-300 bg-parchment-50 p-5 transition-colors hover:border-burgundy/40 hover:bg-white"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span
                          className={cn(
                            'inline-block rounded px-2 py-0.5 text-[0.68rem] font-bold uppercase tracking-wider',
                            m.gesture_type === 'single_hand'
                              ? 'bg-burgundy-50 text-burgundy'
                              : 'bg-ochre-50 text-terracotta-text',
                          )}
                        >
                          {m.gesture_type === 'single_hand' ? 'Single-hand' : 'Double-hand'}
                        </span>
                        <span className="ml-1.5 text-xs text-muted">#{m.class_index + 1} · {m.model_label}</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => void toggleSave(m)}
                        aria-label={isSaved ? `Remove ${m.display_name} from saved` : `Save ${m.display_name}`}
                        className="flex h-9 w-9 items-center justify-center rounded-full text-burgundy hover:bg-burgundy-50"
                      >
                        {isSaved ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
                      </button>
                    </div>

                    <h2 className="mt-2 font-serif text-2xl font-semibold text-ink">
                      <Link to={`/dance/bharatanatyam/mudras/${m.slug}`} className="hover:text-burgundy">
                        {m.display_name}
                      </Link>
                    </h2>
                    <p className="text-xs font-medium text-burgundy/90">
                      {m.sanskrit_term} · {m.traditional_meaning}
                    </p>
                    <p className="mt-2 text-sm leading-6 text-muted">{m.description}</p>

                    {studyMode && (
                      <div className="mt-3 rounded-control border border-parchment-300 bg-parchment-100/80 p-3 text-xs leading-5 text-ink">
                        <p className="font-bold text-burgundy">How to form:</p>
                        <ol className="mt-1 list-decimal space-y-1 pl-4">
                          {m.construction_steps.map((step, i) => (
                            <li key={i}>{step}</li>
                          ))}
                        </ol>
                      </div>
                    )}
                  </div>

                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-parchment-300 pt-3">
                    <div className="flex items-center gap-2 text-xs text-muted">
                      {m.studied && (
                        <span className="inline-flex items-center gap-1 font-semibold text-forest">
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Studied
                        </span>
                      )}
                      <span>Alt: {m.alternative_names.slice(0, 2).join(', ')}</span>
                    </div>
                    <div className="flex items-center gap-2">
                      <Link
                        to={`/dance/bharatanatyam/mudras/${m.slug}`}
                        className="text-xs font-bold text-burgundy hover:underline"
                      >
                        Details
                      </Link>
                      <Link
                        to={`/dance/bharatanatyam/hasta-studio/${m.slug}`}
                        className="rounded-control border border-ochre bg-ochre-50 px-2.5 py-1.5 text-xs font-semibold text-burgundy-dark hover:bg-ochre/20"
                      >
                        {ANIMATED_SLUGS.has(m.slug) ? '3D Build' : 'Hasta Studio'}
                      </Link>
                      <Link
                        to={`/dance/bharatanatyam/studio?gesture=${m.slug}`}
                        className="rounded-control bg-burgundy px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-burgundy-dark"
                      >
                        Practise
                      </Link>
                    </div>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </div>
  )
}
