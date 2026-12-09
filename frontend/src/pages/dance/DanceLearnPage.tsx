import { useEffect, useState } from 'react'
import { ArrowRight, BookOpen, Camera, CheckCircle2, ExternalLink, Hand } from 'lucide-react'
import { Link, useSearchParams } from 'react-router-dom'
import { DanceSubnav } from '../../components/dance/DanceSubnav'
import { DanceCoachWidget } from '../../components/dance/DanceCoachWidget'
import { Skeleton } from '../../components/ui/basic'
import { apiFetch } from '../../lib/api'
import { useApi, usePageTitle } from '../../lib/hooks'
import type { DanceLessonsPayload } from '../../lib/mudra'
import { jsonInit } from '../../lib/upload'
import { cn } from '../../lib/cn'

export default function DanceLearnPage() {
  usePageTitle('Bharatanatyam Curriculum · 6 Structured Modules')
  const [params, setParams] = useSearchParams()
  const { data, loading, error, reload } = useApi<DanceLessonsPayload>('/api/mudra/lessons')
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({})
  const [quizSubmitted, setQuizSubmitted] = useState(false)
  const [saving, setSaving] = useState(false)

  const lessons = data?.lessons ?? []
  const activeId = params.get('lesson') || lessons[0]?.id || ''
  const activeLesson = lessons.find((l) => l.id === activeId) ?? lessons[0]
  const activeProgress = activeLesson ? data?.progress?.[activeLesson.id] : undefined

  const activeLessonId = activeLesson?.id
  useEffect(() => {
    setSelectedAnswers({})
    setQuizSubmitted(false)
    if (activeLessonId) {
      void apiFetch(`/api/mudra/lessons/${activeLessonId}/progress`, jsonInit('POST', { viewed: true })).catch(() => {})
    }
  }, [activeLessonId])

  function chooseLesson(id: string) {
    setParams({ lesson: id })
  }

  async function markProgress(payload: { completed?: boolean; practised?: boolean; quiz_correct?: number; quiz_total?: number }) {
    if (!activeLesson || saving) return
    setSaving(true)
    try {
      await apiFetch(`/api/mudra/lessons/${activeLesson.id}/progress`, jsonInit('POST', payload))
      reload()
    } finally {
      setSaving(false)
    }
  }

  async function submitQuiz() {
    if (!activeLesson) return
    const total = activeLesson.quiz.length
    const correct = activeLesson.quiz.filter((q) => selectedAnswers[q.id] === q.correct_index).length
    setQuizSubmitted(true)
    await markProgress({ quiz_correct: correct, quiz_total: total, completed: correct === total ? true : undefined })
  }

  const completedCount = Object.values(data?.progress ?? {}).filter((p) => p.completed).length

  return (
    <div className="pb-16">
      <DanceSubnav />

      <div className="container-page py-8">
        <header className="border-b border-ochre pb-5">
          <p className="text-[0.7rem] font-bold uppercase tracking-[0.16em] text-burgundy">
            Structured Bharatanatyam Curriculum · {completedCount} of {lessons.length || 12} Completed
          </p>
          <h1 className="mt-2 font-serif text-3xl font-semibold text-burgundy-dark sm:text-5xl">
            Learn Bharatanatyam Mudras
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">
            Progress step by step through six beginner modules covering foundations, single-hand and double-hand
            mudras, active recall, and traditional cultural expression.
          </p>
        </header>

        {loading && <Skeleton className="mt-6 h-80" />}
        {error && <p className="mt-6 text-sm text-terracotta-text">{error.message}</p>}

        {data && activeLesson && (
          <div className="mt-6 grid gap-8 lg:grid-cols-[320px_1fr]">
            {/* Module & Lesson Sidebar */}
            <aside aria-label="Course modules" className="space-y-4">
              {data.modules.map((mod) => {
                const modLessons = lessons.filter((l) => l.module_id === mod.id)
                return (
                  <div key={mod.id} className="rounded-card border border-parchment-300 bg-parchment-50 p-4">
                    <p className="text-[0.68rem] font-bold uppercase tracking-wider text-burgundy">
                      Module {mod.number}
                    </p>
                    <h2 className="mt-0.5 font-serif text-lg font-semibold text-ink">{mod.title}</h2>
                    <ul className="mt-2.5 space-y-1.5">
                      {modLessons.map((lesson) => {
                        const isDone = Boolean(data.progress[lesson.id]?.completed)
                        const isCurrent = lesson.id === activeLesson.id
                        return (
                          <li key={lesson.id}>
                            <button
                              type="button"
                              onClick={() => chooseLesson(lesson.id)}
                              className={cn(
                                'flex min-h-[42px] w-full items-start gap-2 rounded-control px-2.5 py-2 text-left text-xs font-medium transition-colors',
                                isCurrent
                                  ? 'bg-burgundy text-white'
                                  : 'bg-white text-ink hover:bg-burgundy-50',
                              )}
                            >
                              <CheckCircle2
                                className={cn(
                                  'mt-0.5 h-4 w-4 shrink-0',
                                  isCurrent ? 'text-white' : isDone ? 'text-forest' : 'text-parchment-400',
                                )}
                                aria-hidden="true"
                              />
                              <span>{lesson.title}</span>
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                )
              })}
            </aside>

            {/* Active Lesson Content */}
            <article className="space-y-6">
              <div className="rounded-card border border-parchment-300 bg-white p-6 shadow-warm">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold uppercase tracking-wider text-burgundy">
                  <span>Module {activeLesson.module_number} · {activeLesson.module_title}</span>
                  <span>{activeLesson.minutes} min · {activeLesson.difficulty}</span>
                </div>
                <h2 className="mt-2 font-serif text-3xl font-semibold text-burgundy-dark">{activeLesson.title}</h2>
                <p className="mt-2 text-sm leading-6 text-muted">{activeLesson.summary}</p>

                <div className="mt-5 rounded-control border border-burgundy/15 bg-burgundy-50/50 p-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-burgundy">Learning Objectives</p>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-ink">
                    {activeLesson.objectives.map((obj, i) => (
                      <li key={i}>{obj}</li>
                    ))}
                  </ul>
                </div>

                <div className="mt-6 space-y-5">
                  {activeLesson.sections.map((sec) => (
                    <section key={sec.heading}>
                      <h3 className="font-serif text-xl font-semibold text-ink">{sec.heading}</h3>
                      <p className="mt-1.5 text-sm leading-7 text-ink/90">{sec.body}</p>
                    </section>
                  ))}
                </div>

                {/* Practical Exercise */}
                <section className="mt-6 rounded-card border border-ochre bg-ochre-50/50 p-5">
                  <p className="text-xs font-bold uppercase tracking-wider text-terracotta-text">Practical Exercise</p>
                  <h3 className="mt-1 font-serif text-xl font-semibold text-ink">{activeLesson.practice_exercise.title}</h3>
                  <p className="mt-2 text-sm leading-6 text-ink/90">{activeLesson.practice_exercise.instructions}</p>
                  <p className="mt-2 text-xs text-muted">
                    <strong className="text-ink">Self-check:</strong> {activeLesson.practice_exercise.self_check}
                  </p>
                  <div className="mt-4 flex flex-wrap gap-2">
                    <Link
                      to={`/dance/bharatanatyam/hasta-studio/${activeLesson.practice_exercise.target_mudras[0] ?? 'pathaka'}`}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-control bg-burgundy px-4 text-xs font-semibold text-white hover:bg-burgundy-dark"
                    >
                      <Hand className="h-4 w-4" aria-hidden="true" /> Build in Hasta Studio (3D)
                    </Link>
                    <Link
                      to={`/dance/bharatanatyam/studio?gesture=${activeLesson.practice_exercise.target_mudras[0] ?? 'pathaka'}`}
                      className="inline-flex min-h-[40px] items-center gap-1.5 rounded-control border border-burgundy/35 bg-white px-4 text-xs font-semibold text-burgundy-dark hover:bg-burgundy-50"
                    >
                      <Camera className="h-4 w-4" aria-hidden="true" /> Practise in Mudra Studio
                    </Link>
                    {activeLesson.related_mudras.slice(0, 4).map((slug) => (
                      <Link
                        key={slug}
                        to={`/dance/bharatanatyam/mudras/${slug}`}
                        className="inline-flex min-h-[40px] items-center gap-1 rounded-control border border-parchment-400 bg-white px-3 text-xs font-semibold capitalize text-ink hover:border-burgundy"
                      >
                        <BookOpen className="h-3.5 w-3.5 text-burgundy" aria-hidden="true" /> {slug.replace(/-/g, ' ')}
                      </Link>
                    ))}
                  </div>
                </section>

                {/* Knowledge Check Quiz */}
                {activeLesson.quiz.length > 0 && (
                  <section className="mt-6 rounded-card border border-parchment-300 bg-parchment-50 p-5">
                    <h3 className="font-serif text-xl font-semibold text-ink">Knowledge Check</h3>
                    <div className="mt-4 space-y-5">
                      {activeLesson.quiz.map((q) => {
                        const picked = selectedAnswers[q.id]
                        return (
                          <fieldset key={q.id} className="space-y-2">
                            <legend className="text-sm font-semibold text-ink">{q.question}</legend>
                            <div className="grid gap-2">
                              {q.options.map((opt, idx) => {
                                const isSelected = picked === idx
                                const isRight = idx === q.correct_index
                                return (
                                  <label
                                    key={idx}
                                    className={cn(
                                      'flex min-h-[42px] cursor-pointer items-center gap-2.5 rounded-control border px-3 py-2 text-sm',
                                      quizSubmitted && isRight
                                        ? 'border-forest bg-forest/10 font-semibold text-forest'
                                        : quizSubmitted && isSelected && !isRight
                                          ? 'border-terracotta bg-terracotta-50 text-terracotta-text'
                                          : isSelected
                                            ? 'border-burgundy bg-burgundy-50 font-medium text-burgundy-dark'
                                            : 'border-parchment-300 bg-white text-ink',
                                    )}
                                  >
                                    <input
                                      type="radio"
                                      name={q.id}
                                      checked={isSelected}
                                      onChange={() => setSelectedAnswers((prev) => ({ ...prev, [q.id]: idx }))}
                                    />
                                    <span>{opt}</span>
                                  </label>
                                )
                              })}
                            </div>
                            {quizSubmitted && (
                              <p className="text-xs leading-5 text-muted">
                                <strong className="text-ink">Explanation:</strong> {q.explanation}
                              </p>
                            )}
                          </fieldset>
                        )
                      })}
                    </div>
                    <div className="mt-4 flex flex-wrap items-center gap-3">
                      <button
                        type="button"
                        disabled={Object.keys(selectedAnswers).length < activeLesson.quiz.length || saving}
                        onClick={() => void submitQuiz()}
                        className="min-h-[42px] rounded-control bg-burgundy px-4 text-sm font-semibold text-white hover:bg-burgundy-dark disabled:opacity-50"
                      >
                        Check Answers & Save Quiz
                      </button>
                      {activeProgress && activeProgress.quiz_total > 0 && (
                        <span className="text-xs font-semibold text-forest">
                          Last saved quiz: {activeProgress.quiz_correct}/{activeProgress.quiz_total}
                        </span>
                      )}
                    </div>
                  </section>
                )}

                {/* Completion & Next Lesson Controls */}
                <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-parchment-300 pt-5">
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void markProgress({ completed: !activeProgress?.completed })}
                      className={cn(
                        'inline-flex min-h-[44px] items-center gap-1.5 rounded-control px-4 text-sm font-semibold',
                        activeProgress?.completed
                          ? 'bg-forest text-white'
                          : 'border border-forest text-forest hover:bg-forest/5',
                      )}
                    >
                      <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                      {activeProgress?.completed ? 'Completed' : 'Mark Lesson Complete'}
                    </button>
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void markProgress({ practised: !activeProgress?.practised })}
                      className="min-h-[44px] rounded-control border border-parchment-400 bg-parchment-50 px-4 text-sm font-semibold text-ink hover:bg-parchment-200"
                    >
                      {activeProgress?.practised ? 'Practised ✓' : 'Mark Practised'}
                    </button>
                  </div>

                  {activeLesson.next_lesson_id && (
                    <button
                      type="button"
                      onClick={() => chooseLesson(activeLesson.next_lesson_id!)}
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-control bg-burgundy px-4 text-sm font-semibold text-white hover:bg-burgundy-dark"
                    >
                      Next Lesson <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </button>
                  )}
                </div>

                {/* Sources */}
                <footer className="mt-6 border-t border-parchment-200 pt-4">
                  <p className="text-xs font-bold uppercase tracking-wider text-muted">Sources & References</p>
                  <div className="mt-2 flex flex-wrap gap-3 text-xs">
                    {activeLesson.sources.map((src) => (
                      <a
                        key={src.url}
                        href={src.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 font-medium text-burgundy hover:underline"
                      >
                        {src.title} <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      </a>
                    ))}
                  </div>
                </footer>
              </div>

              <DanceCoachWidget lessonId={activeLesson.id} gestureSlug={activeLesson.related_mudras[0]} />
            </article>
          </div>
        )}
      </div>
    </div>
  )
}
