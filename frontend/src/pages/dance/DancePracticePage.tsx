import { useMemo, useState } from 'react'
import { ArrowRight, Camera, CheckCircle2, Layers, RotateCw, Shuffle, Trophy } from 'lucide-react'
import { Link } from 'react-router-dom'
import { DanceSubnav } from '../../components/dance/DanceSubnav'
import { useApi, usePageTitle } from '../../lib/hooks'
import { saveDancePractice, saveMudraState, type GesturesPayload } from '../../lib/mudra'
import { cn } from '../../lib/cn'

const COMPARISON_PAIRS: { a: string; b: string; note: string }[] = [
  {
    a: 'pathaka',
    b: 'tripathaka',
    note: 'Pathaka holds all four fingers straight and joined; Tripathaka bends only the ring finger downward while keeping the little finger upright.',
  },
  {
    a: 'tripathaka',
    b: 'ardhapathaka',
    note: 'Tripathaka bends only the ring finger; Ardhapathaka bends both the ring and little fingers while keeping index and middle joined.',
  },
  {
    a: 'anjali',
    b: 'kapotham',
    note: 'Anjali presses both flat palms together; Kapotham gently hollows the centers of both palms while edges and fingertips stay touching.',
  },
  {
    a: 'aralam',
    b: 'hamsasyam',
    note: 'Aralam curves the index finger downward without touching the thumb; Hamsasyam joins the thumb tip and index fingertip delicately.',
  },
  {
    a: 'suchi',
    b: 'chandrakala',
    note: 'Suchi folds the thumb over the closed fingers; Chandrakala stretches the thumb straight outward at a crescent angle from the raised index finger.',
  },
  {
    a: 'padmakosha',
    b: 'mukulam',
    note: 'Padmakosha cups all five separated fingers around a hollow center; Mukulam gathers all five fingertips together into a closed bud.',
  },
  {
    a: 'matsya',
    b: 'varaha',
    note: 'Both stack two hands one over the other. In the V2 archive evaluation, Varaha was often predicted as Matsya (223 confusions), so check hand posture carefully.',
  },
]

const KNOWLEDGE_QUESTIONS = [
  {
    q: 'How many single-hand (Asamyuta) and double-hand (Samyuta) labels are supported in Parampara Proof’s V2 mudra catalog?',
    options: ['29 single-hand and 21 double-hand (50 total)', '10 single-hand and 10 double-hand (20 total)', '50 single-hand only', '4 painting styles'],
    answer: 0,
  },
  {
    q: 'Which classical treatise translated by Coomaraswamy & Duggirala is cited for Bharatanatyam hasta terminology here?',
    options: ['Abhinaya Darpana by Nandikeshvara', 'Arthashastra', 'Panchatantra', 'Sushruta Samhita'],
    answer: 0,
  },
  {
    q: 'When uploading a full-body photograph of a double-hand gesture like Garuda or Anjali, how should it be cropped?',
    options: [
      'One combined crop containing both hands together so their relative spacing is preserved',
      'Crop each hand separately and merge predictions',
      'Stretch the full body into a 256×256 square without cropping',
      'Skip cropping even if hands are tiny',
    ],
    answer: 0,
  },
  {
    q: 'Which gesture joins the ring finger tip to the thumb tip while extending the other three fingers?',
    options: ['Mayura', 'Hamsasyam', 'Mushti', 'Suchi'],
    answer: 0,
  },
]

export default function DancePracticePage() {
  usePageTitle('Bharatanatyam Practice Challenges & Quizzes')
  const { data: catalog } = useApi<GesturesPayload>('/api/mudra/gestures')
  const [activity, setActivity] = useState<'flashcards' | 'identify' | 'compare' | 'quiz'>('flashcards')

  // Flashcard state
  const [cardIdx, setCardIdx] = useState(0)
  const [flipped, setFlipped] = useState(false)

  // Identify quiz state
  const [quizSeed, setQuizSeed] = useState(0)
  const [pickedIdentify, setPickedIdentify] = useState<string | null>(null)
  const [identifyStats, setIdentifyStats] = useState({ right: 0, total: 0 })

  // Knowledge quiz state
  const [kAnswers, setKAnswers] = useState<Record<number, number>>({})
  const [kSubmitted, setKSubmitted] = useState(false)

  const gestures = useMemo(() => catalog?.gestures ?? [], [catalog?.gestures])
  const bySlug = useMemo(() => Object.fromEntries(gestures.map((g) => [g.slug, g])), [gestures])
  const currentCard = gestures[cardIdx % Math.max(1, gestures.length)]

  const identifyQuestion = useMemo(() => {
    if (gestures.length < 4) return null
    const targetIdx = (quizSeed * 7 + 3) % gestures.length
    const target = gestures[targetIdx]
    const distractors = [
      gestures[(targetIdx + 5) % gestures.length],
      gestures[(targetIdx + 13) % gestures.length],
      gestures[(targetIdx + 23) % gestures.length],
    ]
    const options = [target, ...distractors].sort((a, b) => a.display_name.localeCompare(b.display_name))
    return { target, options }
  }, [gestures, quizSeed])

  async function pickIdentifyOption(slug: string) {
    if (!identifyQuestion || pickedIdentify) return
    setPickedIdentify(slug)
    const correct = slug === identifyQuestion.target.slug
    const next = { right: identifyStats.right + (correct ? 1 : 0), total: identifyStats.total + 1 }
    setIdentifyStats(next)
    try {
      await saveDancePractice({
        activity_type: 'identify_quiz',
        gesture_slug: identifyQuestion.target.slug,
        score: correct ? 1 : 0,
        total: 1,
      })
    } catch {
      /* ignore */
    }
  }

  async function submitKnowledgeQuiz() {
    setKSubmitted(true)
    const score = KNOWLEDGE_QUESTIONS.filter((item, idx) => kAnswers[idx] === item.answer).length
    try {
      await saveDancePractice({
        activity_type: 'knowledge_quiz',
        score,
        total: KNOWLEDGE_QUESTIONS.length,
      })
    } catch {
      /* ignore */
    }
  }

  return (
    <div className="pb-16">
      <DanceSubnav />

      <div className="container-page py-8">
        <header className="flex flex-wrap items-end justify-between gap-4 border-b border-ochre pb-5">
          <div>
            <p className="text-[0.7rem] font-bold uppercase tracking-[0.16em] text-burgundy">
              Active Learning · Non-Camera & Studio Challenges
            </p>
            <h1 className="mt-2 font-serif text-3xl font-semibold text-burgundy-dark sm:text-5xl">
              Practice Challenges
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">
              Reinforce mudra names, construction cues, and visual distinctions with flashcards, quizzes, comparisons,
              and name-to-gesture studio recall.
            </p>
          </div>
          <Link
            to="/dance/bharatanatyam/studio?mode=recall_challenge&gesture=tripathaka"
            className="inline-flex min-h-[44px] items-center gap-2 rounded-control bg-burgundy px-5 text-sm font-semibold text-white hover:bg-burgundy-dark"
          >
            <Camera className="h-4 w-4" aria-hidden="true" /> Launch Name-to-Gesture Recall
          </Link>
        </header>

        {/* Activity Selector Tabs */}
        <div className="mt-6 flex flex-wrap gap-2" role="tablist" aria-label="Practice activities">
          {[
            { id: 'flashcards', label: 'Flashcards', icon: Layers },
            { id: 'identify', label: 'Identify the Gesture', icon: Trophy },
            { id: 'compare', label: 'Compare Similar Gestures', icon: Shuffle },
            { id: 'quiz', label: 'Knowledge Quiz', icon: CheckCircle2 },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={activity === id}
              onClick={() => setActivity(id as typeof activity)}
              className={cn(
                'inline-flex min-h-[42px] items-center gap-2 rounded-control border px-4 text-sm font-semibold transition-colors',
                activity === id
                  ? 'border-burgundy bg-burgundy text-white'
                  : 'border-parchment-400 bg-parchment-50 text-ink hover:border-burgundy/40',
              )}
            >
              <Icon className="h-4 w-4" aria-hidden="true" /> {label}
            </button>
          ))}
        </div>

        {/* 1. FLASHCARDS */}
        {activity === 'flashcards' && currentCard && (
          <section className="mt-6 max-w-2xl space-y-4">
            <div
              onClick={() => setFlipped((f) => !f)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  setFlipped((f) => !f)
                }
              }}
              className="cursor-pointer rounded-card border border-burgundy/30 bg-white p-8 shadow-warm transition-colors hover:border-burgundy"
            >
              <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-burgundy">
                <span>
                  Card {cardIdx + 1} of {gestures.length} ·{' '}
                  {currentCard.gesture_type === 'single_hand' ? 'Single-Hand' : 'Double-Hand'}
                </span>
                <span className="inline-flex items-center gap-1 text-muted">
                  <RotateCw className="h-3.5 w-3.5" aria-hidden="true" /> Click to flip
                </span>
              </div>

              {!flipped ? (
                <div className="py-10 text-center">
                  <h2 className="font-serif text-4xl font-semibold text-burgundy-dark">{currentCard.display_name}</h2>
                  <p className="mt-2 text-base font-medium text-burgundy">{currentCard.sanskrit_term}</p>
                  <p className="mt-1 text-xs text-muted">Model label: {currentCard.model_label}</p>
                  <p className="mt-6 text-xs text-muted">Try forming this mudra from memory, then flip to check steps and meaning.</p>
                </div>
              ) : (
                <div className="mt-4 space-y-3 text-sm">
                  <p className="font-semibold text-burgundy-dark">Meaning: {currentCard.traditional_meaning}</p>
                  <p className="leading-6 text-ink/90">{currentCard.description}</p>
                  <ol className="list-decimal space-y-1 pl-5 text-xs leading-5 text-ink">
                    {currentCard.construction_steps.map((s, i) => (
                      <li key={i}>{s}</li>
                    ))}
                  </ol>
                  <p className="text-xs text-muted">
                    <strong className="text-ink">Cultural uses:</strong> {currentCard.cultural_uses.join('; ')}
                  </p>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => {
                  setFlipped(false)
                  setCardIdx((i) => (i - 1 + gestures.length) % gestures.length)
                }}
                className="min-h-[42px] rounded-control border border-parchment-400 bg-parchment-50 px-4 text-sm font-semibold text-ink"
              >
                Previous
              </button>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void saveMudraState(currentCard.slug, { studied: true })}
                  className="min-h-[42px] rounded-control border border-forest/40 bg-white px-4 text-xs font-semibold text-forest hover:bg-forest/5"
                >
                  Mark Studied
                </button>
                <Link
                  to={`/dance/bharatanatyam/studio?mode=recall_challenge&gesture=${currentCard.slug}`}
                  className="inline-flex min-h-[42px] items-center gap-1.5 rounded-control bg-burgundy px-4 text-xs font-semibold text-white hover:bg-burgundy-dark"
                >
                  Try in Studio <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
              </div>
              <button
                type="button"
                onClick={() => {
                  setFlipped(false)
                  setCardIdx((i) => (i + 1) % gestures.length)
                }}
                className="min-h-[42px] rounded-control border border-parchment-400 bg-parchment-50 px-4 text-sm font-semibold text-ink"
              >
                Next Card
              </button>
            </div>
          </section>
        )}

        {/* 2. IDENTIFY THE GESTURE */}
        {activity === 'identify' && identifyQuestion && (
          <section className="mt-6 max-w-2xl rounded-card border border-parchment-300 bg-white p-6 shadow-warm space-y-4">
            <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-burgundy">
              <span>Identify the Mudra from Construction Cues</span>
              <span>Score: {identifyStats.right} / {identifyStats.total}</span>
            </div>

            <div className="rounded-control border border-ochre bg-parchment-50 p-4 space-y-2 text-sm">
              <p className="text-xs font-bold uppercase tracking-wider text-muted">
                {identifyQuestion.target.gesture_type === 'single_hand' ? 'Single-hand (Asamyuta)' : 'Double-hand (Samyuta)'} · Meaning: {identifyQuestion.target.traditional_meaning}
              </p>
              <p className="leading-6 text-ink">{identifyQuestion.target.construction_steps[0]}</p>
              {identifyQuestion.target.construction_steps[1] && (
                <p className="text-xs leading-5 text-muted">{identifyQuestion.target.construction_steps[1]}</p>
              )}
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2">
              {identifyQuestion.options.map((opt) => {
                const chosen = pickedIdentify === opt.slug
                const isAnswer = opt.slug === identifyQuestion.target.slug
                return (
                  <button
                    key={opt.slug}
                    type="button"
                    disabled={Boolean(pickedIdentify)}
                    onClick={() => void pickIdentifyOption(opt.slug)}
                    className={cn(
                      'min-h-[48px] rounded-control border px-4 py-2.5 text-left text-sm font-semibold transition-colors',
                      pickedIdentify && isAnswer
                        ? 'border-forest bg-forest/10 text-forest'
                        : pickedIdentify && chosen && !isAnswer
                          ? 'border-terracotta bg-terracotta-50 text-terracotta-text'
                          : 'border-parchment-400 bg-parchment-50 text-ink hover:border-burgundy',
                    )}
                  >
                    {opt.display_name} <span className="text-xs font-normal text-muted">({opt.model_label})</span>
                  </button>
                )
              })}
            </div>

            {pickedIdentify && (
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-parchment-200 pt-3">
                <p className="text-sm font-medium text-ink">
                  {pickedIdentify === identifyQuestion.target.slug
                    ? `Correct! ${identifyQuestion.target.display_name} (${identifyQuestion.target.sanskrit_term}).`
                    : `The matching mudra is ${identifyQuestion.target.display_name} (${identifyQuestion.target.model_label}).`}
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setPickedIdentify(null)
                    setQuizSeed((s) => s + 1)
                  }}
                  className="min-h-[40px] rounded-control bg-burgundy px-4 text-xs font-semibold text-white hover:bg-burgundy-dark"
                >
                  Next Question
                </button>
              </div>
            )}
          </section>
        )}

        {/* 3. COMPARE SIMILAR GESTURES */}
        {activity === 'compare' && (
          <section className="mt-6 space-y-4">
            <p className="text-sm text-muted">
              Study sourced structural differences between mudras that learners and neural models most frequently confuse.
            </p>
            <div className="grid gap-4 lg:grid-cols-2">
              {COMPARISON_PAIRS.map((pair) => {
                const a = bySlug[pair.a]
                const b = bySlug[pair.b]
                if (!a || !b) return null
                return (
                  <article key={`${pair.a}-${pair.b}`} className="rounded-card border border-parchment-300 bg-parchment-50 p-5 space-y-3">
                    <div className="flex items-center justify-between gap-2">
                      <h2 className="font-serif text-xl font-semibold text-burgundy-dark">
                        {a.display_name} vs. {b.display_name}
                      </h2>
                      <span className="rounded bg-white px-2 py-0.5 text-[0.7rem] font-semibold text-muted">
                        {a.gesture_type === 'single_hand' ? 'Single-hand' : 'Double-hand'}
                      </span>
                    </div>
                    <p className="text-sm leading-6 text-ink">{pair.note}</p>
                    <div className="grid gap-2.5 sm:grid-cols-2 text-xs">
                      <div className="rounded border border-parchment-300 bg-white p-3">
                        <p className="font-bold text-burgundy">{a.display_name} ({a.model_label})</p>
                        <p className="mt-1 text-muted">{a.construction_steps[0]}</p>
                      </div>
                      <div className="rounded border border-parchment-300 bg-white p-3">
                        <p className="font-bold text-burgundy">{b.display_name} ({b.model_label})</p>
                        <p className="mt-1 text-muted">{b.construction_steps[0]}</p>
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-3 pt-1 text-xs font-semibold">
                      <Link to={`/dance/bharatanatyam/studio?gesture=${a.slug}`} className="text-burgundy hover:underline">
                        Practise {a.display_name} →
                      </Link>
                      <Link to={`/dance/bharatanatyam/studio?gesture=${b.slug}`} className="text-burgundy hover:underline">
                        Practise {b.display_name} →
                      </Link>
                    </div>
                  </article>
                )
              })}
            </div>
          </section>
        )}

        {/* 4. KNOWLEDGE QUIZ */}
        {activity === 'quiz' && (
          <section className="mt-6 max-w-2xl rounded-card border border-parchment-300 bg-white p-6 shadow-warm space-y-5">
            <h2 className="font-serif text-2xl font-semibold text-burgundy-dark">Bharatanatyam Foundations Quiz</h2>
            {KNOWLEDGE_QUESTIONS.map((item, qIdx) => (
              <fieldset key={qIdx} className="space-y-2 border-b border-parchment-200 pb-4 last:border-b-0">
                <legend className="text-sm font-semibold text-ink">
                  {qIdx + 1}. {item.q}
                </legend>
                <div className="space-y-1.5">
                  {item.options.map((opt, oIdx) => {
                    const checked = kAnswers[qIdx] === oIdx
                    const correct = oIdx === item.answer
                    return (
                      <label
                        key={oIdx}
                        className={cn(
                          'flex min-h-[42px] cursor-pointer items-center gap-2 rounded-control border px-3 py-2 text-sm',
                          kSubmitted && correct
                            ? 'border-forest bg-forest/10 font-semibold text-forest'
                            : kSubmitted && checked && !correct
                              ? 'border-terracotta bg-terracotta-50 text-terracotta-text'
                              : checked
                                ? 'border-burgundy bg-burgundy-50 text-burgundy-dark'
                                : 'border-parchment-300 bg-parchment-50 text-ink',
                        )}
                      >
                        <input
                          type="radio"
                          name={`kquiz-${qIdx}`}
                          checked={checked}
                          onChange={() => setKAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))}
                        />
                        <span>{opt}</span>
                      </label>
                    )
                  })}
                </div>
              </fieldset>
            ))}
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={Object.keys(kAnswers).length < KNOWLEDGE_QUESTIONS.length}
                onClick={() => void submitKnowledgeQuiz()}
                className="min-h-[44px] rounded-control bg-burgundy px-5 text-sm font-semibold text-white hover:bg-burgundy-dark disabled:opacity-50"
              >
                Submit Quiz
              </button>
              {kSubmitted && (
                <p role="status" className="text-sm font-semibold text-forest">
                  You answered {KNOWLEDGE_QUESTIONS.filter((item, idx) => kAnswers[idx] === item.answer).length} of{' '}
                  {KNOWLEDGE_QUESTIONS.length} correctly. Result saved to your dance progress.
                </p>
              )}
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
