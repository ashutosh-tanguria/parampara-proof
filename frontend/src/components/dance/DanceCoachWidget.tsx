import { useEffect, useState } from 'react'
import { Send, Sparkles, BookOpen, Trash2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { apiFetch } from '../../lib/api'
import { askDanceCoach, type DanceCoachResponse } from '../../lib/mudra'
import { cn } from '../../lib/cn'

interface Message {
  id: string
  role: 'user' | 'assistant'
  text: string
  data?: DanceCoachResponse
}

interface StoredTurn {
  id: string
  question: string
  reply: DanceCoachResponse
}

export interface HastaCoachContext {
  stepIndex: number
  stepId: string
  stepTitle: string
  instruction: string
  highlightedFingers: string[]
  landmarkObservations?: string[]
}

export function DanceCoachWidget({
  gestureSlug,
  gestureName,
  lessonId,
  attemptId,
  hastaContext,
  compact = false,
  persistHistory = false,
  className,
}: {
  gestureSlug?: string
  gestureName?: string
  lessonId?: string
  attemptId?: string
  hastaContext?: HastaCoachContext
  compact?: boolean
  persistHistory?: boolean
  className?: string
}) {
  const [messages, setMessages] = useState<Message[]>([])
  const [input, setInput] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!persistHistory) return
    let active = true
    apiFetch<{ turns: StoredTurn[] }>('/api/mudra/coach/history')
      .then((res) => {
        if (!active || !res.turns?.length) return
        setMessages(
          res.turns.flatMap((t): Message[] => [
            { id: t.id, role: 'user', text: t.question },
            { id: t.id + 'r', role: 'assistant', text: t.reply.response, data: t.reply },
          ]),
        )
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [persistHistory])

  const starters = hastaContext && gestureName
    ? [
        'Which finger should I move now?',
        'Can you explain this step more simply?',
        `How can I remember ${gestureName}?`,
        `What should I practise after ${gestureName}?`,
      ]
    : gestureName
      ? [
          `How do I perform ${gestureName}?`,
          `What does ${gestureName} traditionally represent?`,
          attemptId ? 'Why did the model give this prediction?' : `What should I compare when practising ${gestureName}?`,
        ]
      : [
          'What is the difference between Pathaka and Tripathaka?',
          'Give me a five-minute practice routine',
          'How can I improve my mudra photograph?',
        ]

  async function sendQuestion(question: string) {
    const q = question.trim()
    if (!q || pending) return
    setPending(true)
    setError('')
    const uid = String(Date.now())
    setMessages((prev) => [...prev, { id: uid, role: 'user', text: q }])
    setInput('')
    try {
      const reply = await askDanceCoach({
        message: q,
        gesture_slug: gestureSlug,
        lesson_id: lessonId,
        attempt_id: attemptId,
        allow_external: true,
        ...(hastaContext
          ? {
              feature: 'hasta_studio',
              current_step_index: hastaContext.stepIndex,
              current_step_id: hastaContext.stepId,
              current_step_title: hastaContext.stepTitle,
              current_instruction: hastaContext.instruction,
              highlighted_fingers: hastaContext.highlightedFingers,
              landmark_observations: hastaContext.landmarkObservations ?? [],
            }
          : {}),
      })
      setMessages((prev) => [...prev, { id: uid + 'r', role: 'assistant', text: reply.response, data: reply }])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Dance Coach could not answer right now.')
    } finally {
      setPending(false)
    }
  }

  async function clearHistory() {
    setMessages([])
    setError('')
    try {
      await apiFetch('/api/mudra/coach/history', { method: 'DELETE' })
    } catch {
      /* ignore */
    }
  }

  return (
    <section
      aria-label="AI Dance Coach"
      className={cn('rounded-card border border-burgundy/20 bg-parchment-50 p-4 sm:p-5', className)}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-parchment-300 pb-3">
        <div>
          <p className="flex items-center gap-1.5 text-[0.7rem] font-bold uppercase tracking-[0.14em] text-burgundy">
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" /> Bharatanatyam AI Dance Coach
          </p>
          <p className="mt-0.5 text-xs text-muted">
            Grounded in curated Abhinaya Darpana notes & model evidence. Raw photos are never sent externally.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={() => void clearHistory()}
              className="inline-flex min-h-[32px] items-center gap-1 rounded border border-parchment-400 bg-white px-2.5 text-xs font-medium text-muted hover:text-ink"
            >
              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" /> Clear
            </button>
          )}
          {!compact && !persistHistory && (
            <Link to="/chat?domain=dance" className="text-xs font-semibold text-burgundy underline-offset-4 hover:underline">
              Open full Coach
            </Link>
          )}
        </div>
      </div>

      <div className={cn('mt-3 space-y-3 overflow-y-auto', compact ? 'max-h-72' : 'max-h-[420px]')} aria-live="polite">
        {messages.length === 0 ? (
          <div className="space-y-2 py-2">
            <p className="text-sm text-muted">Ask a question or pick a prompt to begin:</p>
            <div className="flex flex-wrap gap-2">
              {starters.map((s) => (
                <button
                  key={s}
                  type="button"
                  disabled={pending}
                  onClick={() => void sendQuestion(s)}
                  className="min-h-[38px] rounded-control border border-burgundy/25 bg-burgundy-50 px-3 py-1.5 text-left text-xs font-medium text-burgundy-dark transition-colors hover:bg-burgundy/10"
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m) => (
            <div
              key={m.id}
              className={cn(
                'rounded-control px-3.5 py-2.5 text-sm leading-relaxed',
                m.role === 'user'
                  ? 'ml-8 bg-burgundy text-white'
                  : 'mr-4 border border-parchment-300 bg-white text-ink',
              )}
            >
              <p className="whitespace-pre-wrap">{m.text}</p>
              {m.data && (
                <div className="mt-2.5 space-y-2 border-t border-parchment-200 pt-2 text-xs text-muted">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded bg-parchment-200 px-1.5 py-0.5 font-medium text-ink">
                      {m.data.provider === 'external'
                        ? 'AI Coach · OpenRouter + Dance RAG'
                        : m.data.provider === 'local_fallback'
                          ? 'Grounded Local Fallback'
                          : 'Grounded Local Dance RAG'}
                    </span>
                    {m.data.sources.slice(0, 3).map((src) => (
                      <span key={src.id} className="inline-flex items-center gap-1 rounded bg-burgundy-50 px-1.5 py-0.5 text-burgundy-dark">
                        <BookOpen className="h-3 w-3" aria-hidden="true" /> {src.title.slice(0, 42)}
                      </span>
                    ))}
                  </div>
                  {m.data.suggestions.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {m.data.suggestions.map((sug) => (
                        <button
                          key={sug}
                          type="button"
                          disabled={pending}
                          onClick={() => void sendQuestion(sug)}
                          className="rounded-control border border-parchment-300 bg-parchment-50 px-2.5 py-1 text-left text-xs font-medium text-ink hover:border-burgundy/40"
                        >
                          {sug}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          ))
        )}
        {pending && <p className="text-xs font-medium text-burgundy">Consulting Bharatanatyam references…</p>}
        {error && <p role="alert" className="text-xs font-medium text-terracotta-text">{error}</p>}
      </div>

      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          void sendQuestion(input)
        }}
      >
        <label htmlFor={`dance-coach-input-${gestureSlug ?? 'global'}`} className="sr-only">
          Ask the Bharatanatyam Dance Coach
        </label>
        <input
          id={`dance-coach-input-${gestureSlug ?? 'global'}`}
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          maxLength={600}
          placeholder="Ask about a mudra, comparison, photo tip, or routine…"
          className="min-h-[44px] flex-1 rounded-control border border-parchment-400 bg-white px-3 text-sm text-ink placeholder:text-muted/70"
        />
        <button
          type="submit"
          disabled={pending || !input.trim()}
          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-control bg-burgundy px-4 text-sm font-semibold text-white transition-colors hover:bg-burgundy-dark disabled:opacity-50"
        >
          <Send className="h-4 w-4" aria-hidden="true" /> Ask
        </button>
      </form>
    </section>
  )
}
