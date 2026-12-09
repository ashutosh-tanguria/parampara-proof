import { useState } from 'react'
import { ArrowLeft, Bookmark, BookmarkCheck, Camera, CheckCircle2, ExternalLink, Hand } from 'lucide-react'
import { Link, useParams } from 'react-router-dom'
import { DanceSubnav } from '../../components/dance/DanceSubnav'
import { DanceCoachWidget } from '../../components/dance/DanceCoachWidget'
import { Skeleton } from '../../components/ui/basic'
import { useApi, usePageTitle } from '../../lib/hooks'
import { saveMudraState, type MudraRecord } from '../../lib/mudra'
import { ANIMATED_SLUGS } from '../../lib/hasta/gestures'

export default function MudraDetailPage() {
  const { slug = '' } = useParams()
  const { data: mudra, loading, error, reload } = useApi<MudraRecord>(`/api/mudra/gestures/${slug}`)
  const [saving, setSaving] = useState(false)
  usePageTitle(mudra ? `${mudra.display_name} · Bharatanatyam Mudra` : 'Mudra Details')

  async function toggle(field: 'saved' | 'studied') {
    if (!mudra || saving) return
    setSaving(true)
    try {
      await saveMudraState(mudra.slug, { [field]: !mudra[field] })
      reload()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="pb-16">
      <DanceSubnav />

      <div className="container-page py-8">
        <Link
          to="/dance/bharatanatyam/mudras"
          className="inline-flex min-h-[40px] items-center gap-1.5 text-sm font-semibold text-burgundy hover:underline"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" /> Back to Mudra Encyclopedia
        </Link>

        {loading && <Skeleton className="mt-4 h-72" />}
        {error && (
          <div className="mt-4 rounded-card border border-terracotta/40 bg-terracotta-50 p-5 text-sm text-terracotta-text">
            {error.message}
          </div>
        )}

        {mudra && (
          <div className="mt-4 grid gap-8 lg:grid-cols-[1.25fr_0.75fr]">
            <article className="space-y-6">
              <header className="border-b border-ochre pb-5">
                <div className="flex flex-wrap items-center gap-2 text-xs font-bold uppercase tracking-wider">
                  <span className="rounded bg-burgundy-50 px-2.5 py-1 text-burgundy">
                    {mudra.gesture_type === 'single_hand' ? 'Single-Hand · Asamyuta Hasta' : 'Double-Hand · Samyuta Hasta'}
                  </span>
                  <span className="rounded bg-parchment-200 px-2.5 py-1 text-ink">
                    Model Label: {mudra.model_label} (Class #{mudra.class_index + 1})
                  </span>
                  <span className="rounded bg-forest/10 px-2.5 py-1 text-forest capitalize">{mudra.difficulty}</span>
                </div>

                <h1 className="mt-3 font-serif text-4xl font-semibold text-burgundy-dark sm:text-5xl">
                  {mudra.display_name}
                </h1>
                <p className="mt-1 text-base font-medium text-burgundy">
                  {mudra.sanskrit_term} — {mudra.traditional_meaning}
                </p>
                <p className="mt-1 text-xs text-muted">
                  Alternative spellings & names: {mudra.alternative_names.join(', ')}
                </p>

                <div className="mt-5 flex flex-wrap gap-2.5">
                  <Link
                    to={`/dance/bharatanatyam/hasta-studio/${mudra.slug}`}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-control bg-burgundy px-5 text-sm font-semibold text-white hover:bg-burgundy-dark"
                  >
                    <Hand className="h-4 w-4" aria-hidden="true" />
                    {ANIMATED_SLUGS.has(mudra.slug) ? 'Build Step-by-Step in Hasta Studio (3D)' : 'Study in Hasta Studio'}
                  </Link>
                  <Link
                    to={`/dance/bharatanatyam/studio?gesture=${mudra.slug}`}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-control border border-ochre bg-ochre-50 px-5 text-sm font-semibold text-ink hover:bg-ochre/20"
                  >
                    <Camera className="h-4 w-4 text-burgundy" aria-hidden="true" /> Verify in Mudra Studio
                  </Link>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void toggle('saved')}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-control border border-burgundy/30 bg-parchment-50 px-4 text-sm font-semibold text-burgundy-dark hover:bg-burgundy-50"
                  >
                    {mudra.saved ? <BookmarkCheck className="h-4 w-4" /> : <Bookmark className="h-4 w-4" />}
                    {mudra.saved ? 'Saved' : 'Save Mudra'}
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void toggle('studied')}
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-control border border-forest/30 bg-parchment-50 px-4 text-sm font-semibold text-forest hover:bg-forest/5"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    {mudra.studied ? 'Marked Studied' : 'Mark as Studied'}
                  </button>
                </div>
              </header>

              <section>
                <h2 className="font-serif text-2xl font-semibold text-ink">Overview</h2>
                <p className="mt-2 text-sm leading-7 text-ink/90 sm:text-base">{mudra.description}</p>
              </section>

              <section className="rounded-card border border-parchment-300 bg-parchment-50 p-5">
                <h2 className="font-serif text-xl font-semibold text-burgundy-dark">Gesture Construction Steps</h2>
                <ol className="mt-3 list-decimal space-y-2.5 pl-5 text-sm leading-6 text-ink">
                  {mudra.construction_steps.map((step, i) => (
                    <li key={i}>{step}</li>
                  ))}
                </ol>
              </section>

              <section className="rounded-card border border-ochre/70 bg-ochre-50/50 p-5">
                <h2 className="font-serif text-xl font-semibold text-ink">Self-Check Guidance</h2>
                <ul className="mt-2.5 list-disc space-y-1.5 pl-5 text-sm leading-6 text-ink/90">
                  {mudra.self_check_guidance.map((tip, i) => (
                    <li key={i}>{tip}</li>
                  ))}
                </ul>
              </section>

              <section>
                <h2 className="font-serif text-2xl font-semibold text-ink">Traditional Uses (Viniyoga)</h2>
                <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                  {mudra.cultural_uses.map((use, i) => (
                    <li key={i} className="rounded-control border border-parchment-300 bg-white px-3.5 py-2.5 text-sm text-ink">
                      {use}
                    </li>
                  ))}
                </ul>
              </section>

              {/* Visual Reference Notice — honest, zero AI-generated hands */}
              <section className="rounded-card border border-parchment-400 bg-parchment-100 p-5">
                <h2 className="font-serif text-lg font-semibold text-ink">Visual Reference Status</h2>
                <p className="mt-1.5 text-sm leading-6 text-muted">
                  <strong className="text-ink">Reference photography pending rights clearance.</strong>{' '}
                  {mudra.reference_image_note}
                </p>
                <p className="mt-2 text-xs text-muted">
                  Editorial review status: <code>{mudra.review_status}</code>
                </p>
              </section>

              {/* Credited Sources */}
              <section>
                <h2 className="font-serif text-xl font-semibold text-ink">Credited References</h2>
                <ul className="mt-2.5 space-y-2 text-sm">
                  {mudra.references.map((ref) => (
                    <li key={ref.url} className="rounded-control border border-parchment-300 bg-parchment-50 p-3">
                      <a
                        href={ref.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 font-semibold text-burgundy hover:underline"
                      >
                        {ref.title} <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                      </a>
                      <p className="mt-0.5 text-xs text-muted">{ref.attribution}</p>
                    </li>
                  ))}
                </ul>
              </section>
            </article>

            <aside className="space-y-6">
              <DanceCoachWidget gestureSlug={mudra.slug} gestureName={mudra.display_name} compact />

              {mudra.related && mudra.related.length > 0 && (
                <section className="rounded-card border border-parchment-300 bg-parchment-50 p-5">
                  <h2 className="font-serif text-xl font-semibold text-ink">Related & Comparable Mudras</h2>
                  <ul className="mt-3 space-y-2.5">
                    {mudra.related.map((rel) => (
                      <li key={rel.slug}>
                        <Link
                          to={`/dance/bharatanatyam/mudras/${rel.slug}`}
                          className="block rounded-control border border-parchment-300 bg-white p-3 transition-colors hover:border-burgundy/40"
                        >
                          <p className="font-semibold text-burgundy-dark">{rel.display_name}</p>
                          <p className="text-xs text-muted">
                            {rel.model_label} · {rel.traditional_meaning}
                          </p>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              )}

              {mudra.lessons && mudra.lessons.length > 0 && (
                <section className="rounded-card border border-parchment-300 bg-parchment-50 p-5">
                  <h2 className="font-serif text-xl font-semibold text-ink">Relevant Lessons</h2>
                  <ul className="mt-3 space-y-2">
                    {mudra.lessons.map((l) => (
                      <li key={l.id}>
                        <Link
                          to={`/dance/bharatanatyam/learn?lesson=${l.id}`}
                          className="block rounded-control border border-parchment-300 bg-white p-3 hover:border-burgundy/40"
                        >
                          <p className="text-xs font-semibold text-burgundy">{l.module_title}</p>
                          <p className="font-medium text-ink">{l.title}</p>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
            </aside>
          </div>
        )}
      </div>
    </div>
  )
}
