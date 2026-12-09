import { useState } from 'react'
import { ArrowRight, Bookmark, Camera, CheckCircle2, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { DanceSubnav } from '../../components/dance/DanceSubnav'
import { Skeleton } from '../../components/ui/basic'
import { useApi, usePageTitle } from '../../lib/hooks'
import { deleteDanceAttempt, type DanceProgressSummary, type MudraPracticeAttempt } from '../../lib/mudra'

export default function DanceProgressPage() {
  usePageTitle('Bharatanatyam Learning Progress')
  const { data: progress, loading, reload: reloadProgress } = useApi<DanceProgressSummary>('/api/mudra/progress')
  const { data: history, reload: reloadHistory } = useApi<{ attempts: MudraPracticeAttempt[] }>('/api/mudra/practice/history')
  const [deleting, setDeleting] = useState('')

  async function removeAttempt(id: string) {
    setDeleting(id)
    try {
      await deleteDanceAttempt(id)
      reloadHistory()
      reloadProgress()
    } finally {
      setDeleting('')
    }
  }

  return (
    <div className="pb-16">
      <DanceSubnav />

      <div className="container-page py-8 space-y-8">
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-ochre pb-5">
          <div>
            <p className="text-[0.7rem] font-bold uppercase tracking-[0.16em] text-burgundy">Recorded Learning Events</p>
            <h1 className="mt-2 font-serif text-3xl font-semibold text-burgundy-dark sm:text-5xl">
              Bharatanatyam Progress
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-muted">
              Tracks actual completed lessons, studied and saved mudras, studio attempts, recognition matches, and quiz
              submissions. Stored privately for your session or signed-in account.
            </p>
          </div>
          <Link
            to="/portfolio"
            className="inline-flex min-h-[42px] items-center gap-1.5 rounded-control border border-forest/30 bg-parchment-50 px-4 text-sm font-semibold text-forest hover:bg-forest/5"
          >
            Unified My Learning Dashboard <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </Link>
        </header>

        {loading && <Skeleton className="h-40" />}

        {progress && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
              {[
                { label: 'Lessons Completed', value: `${progress.lessons_completed} / ${progress.lessons_total}` },
                {
                  label: '3D Hasta Demos',
                  value: `${progress.hasta_studio?.demos_completed ?? 0} / ${progress.hasta_studio?.animated_total ?? 14}`,
                },
                { label: 'Mudras Studied', value: `${progress.gestures_studied} / ${progress.gestures_total}` },
                { label: 'Studio Attempts', value: String(progress.practice_attempts) },
                { label: 'Target Matches', value: String(progress.recognition_matches) },
                { label: 'Quizzes Recorded', value: String(progress.quizzes_completed) },
              ].map((stat) => (
                <div key={stat.label} className="rounded-card border border-parchment-300 bg-parchment-50 p-4">
                  <p className="text-xs font-semibold text-muted">{stat.label}</p>
                  <p className="mt-1 font-serif text-3xl font-semibold text-burgundy-dark">{stat.value}</p>
                </div>
              ))}
            </div>

            {/* Hasta Studio Recent & Resume */}
            {progress.hasta_studio && (
              <section className="rounded-card border border-ochre/70 bg-parchment-50 p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-serif text-2xl font-semibold text-burgundy-dark">Hasta Studio Progress</h2>
                    <p className="text-xs text-muted">
                      Resume interactive 3D construction steps where you left off. Guided demonstration progress is kept
                      separate from recognition outcomes.
                    </p>
                  </div>
                  <Link
                    to={`/dance/bharatanatyam/hasta-studio/${progress.hasta_studio.recommended_next}`}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-control bg-burgundy px-4 text-xs font-semibold text-white hover:bg-burgundy-dark"
                  >
                    Open Recommended 3D Mudra <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>
                {progress.hasta_studio.recent_gestures.length > 0 ? (
                  <div className="flex flex-wrap gap-2">
                    {progress.hasta_studio.recent_gestures.map((g) => (
                      <Link
                        key={g.slug}
                        to={`/dance/bharatanatyam/hasta-studio/${g.slug}`}
                        className="inline-flex items-center gap-2 rounded-control border border-burgundy/25 bg-white px-3.5 py-2 text-xs font-semibold text-burgundy-dark hover:bg-burgundy-50"
                      >
                        <span>{g.display_name}</span>
                        <span className="text-muted font-normal">
                          {g.demo_completed ? 'Demo completed' : `Step ${g.last_step_index + 1}`}
                        </span>
                      </Link>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted">
                    No Hasta Studio demonstrations recorded yet. Start with Pataka, Mayura, or Anjali in 3D.
                  </p>
                )}
              </section>
            )}

            {/* Saved Mudras */}
            <section className="space-y-3">
              <h2 className="flex items-center gap-2 font-serif text-2xl font-semibold text-ink">
                <Bookmark className="h-5 w-5 text-burgundy" aria-hidden="true" /> Saved Mudras ({progress.saved_mudras.length})
              </h2>
              {progress.saved_mudras.length === 0 ? (
                <p className="text-sm text-muted">
                  No saved mudras yet. Bookmark any gesture in the{' '}
                  <Link to="/dance/bharatanatyam/mudras" className="font-semibold text-burgundy hover:underline">
                    Mudra Encyclopedia
                  </Link>
                  .
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {progress.saved_mudras.map((m) => (
                    <Link
                      key={m.slug}
                      to={`/dance/bharatanatyam/mudras/${m.slug}`}
                      className="rounded-control border border-burgundy/25 bg-burgundy-50 px-3.5 py-2 text-sm font-semibold text-burgundy-dark hover:bg-burgundy/10"
                    >
                      {m.display_name} <span className="text-xs font-normal text-muted">({m.model_label})</span>
                    </Link>
                  ))}
                </div>
              )}
            </section>
          </>
        )}

        {/* Practice History with private deletion */}
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-serif text-2xl font-semibold text-ink">Practice Attempt History</h2>
            <Link
              to="/dance/bharatanatyam/studio"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-control bg-burgundy px-4 text-xs font-semibold text-white hover:bg-burgundy-dark"
            >
              <Camera className="h-4 w-4" aria-hidden="true" /> New Studio Attempt
            </Link>
          </div>

          {!history?.attempts.length ? (
            <div className="rounded-card border border-parchment-300 bg-parchment-50 p-6 text-sm text-muted">
              No Mudra Studio recognition attempts yet. Open Mudra Studio to capture or upload a hand or full-body photo.
            </div>
          ) : (
            <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
              {history.attempts.map((a) => (
                <li key={a.id} className="flex flex-col justify-between rounded-card border border-parchment-300 bg-white p-4 shadow-warm">
                  <div>
                    <div className="flex items-start gap-3">
                      {a.crop_preview_url && (
                        <img
                          src={a.crop_preview_url}
                          alt="Analyzed hand crop"
                          className="h-16 w-16 rounded border border-parchment-300 object-cover"
                        />
                      )}
                      <div className="min-w-0 flex-1 text-xs">
                        <p className="font-semibold text-burgundy-dark">
                          Predicted: {a.predicted_gesture || '—'}
                        </p>
                        {a.target_gesture && <p className="text-muted">Target: {a.target_gesture}</p>}
                        <p className="mt-0.5 text-muted">
                          Mode: {a.input_mode.replace(/_/g, ' ')} · {a.hands_detected} hand(s)
                        </p>
                        {a.matched_target && (
                          <span className="mt-1 inline-flex items-center gap-1 font-semibold text-forest">
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> Target matched
                          </span>
                        )}
                      </div>
                    </div>
                    {a.reflection && <p className="mt-3 rounded bg-parchment-50 p-2 text-xs text-ink">“{a.reflection}”</p>}
                  </div>

                  <div className="mt-3 flex items-center justify-between border-t border-parchment-200 pt-2.5 text-xs text-muted">
                    <span>{new Date(a.created_at).toLocaleString()}</span>
                    <button
                      type="button"
                      disabled={deleting === a.id}
                      onClick={() => void removeAttempt(a.id)}
                      className="inline-flex items-center gap-1 font-semibold text-terracotta-text hover:underline"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Delete
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  )
}
