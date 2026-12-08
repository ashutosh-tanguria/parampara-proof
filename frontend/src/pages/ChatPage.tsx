import { useEffect, useRef, useState } from 'react'
import { BookOpen, Clipboard, Mic, Plus, Send, Volume2 } from 'lucide-react'
import { Link, useLocation, useSearchParams } from 'react-router-dom'
import { Button, Chip, Skeleton } from '../components/ui/basic'
import { ArtCredit } from '../components/ArtCredit'
import { ResponsiveImage } from '../components/ResponsiveImage'
import { RichText } from '../components/RichText'
import { DanceCoachWidget } from '../components/dance/DanceCoachWidget'
import { apiFetch, ApiError } from '../lib/api'
import { useArtForms } from '../lib/artForms'
import { useAuth } from '../lib/auth'
import { useApi, usePageTitle } from '../lib/hooks'
import { useLearning } from '../lib/learning'
import { useLanguage } from '../lib/language'
import { KEYS, readJSON, writeJSON } from '../lib/storage'
import { jsonInit } from '../lib/upload'
import type { ChatMessage, ChatReply, CoachPreferences } from '../types'

interface Conversation {
  id: string
  title: string
  messages: ChatMessage[]
  art?: string
  saved?: boolean
  legacy?: boolean
  lessonId?: string | null
  review?: { image_url: string; art_form: string } | null
  hasReview?: boolean
  preferences?: CoachPreferences
}
interface ThreadSummary { id: string; title: string }
interface Thread extends ThreadSummary {
  art_form: string | null
  lesson_id: string | null
  has_review: boolean
  review: Conversation['review']
  preferences: CoachPreferences
  turns?: { id: string; question: string; reply: ChatReply }[]
}
interface CoachContext { art_form: string; lesson_id: string | null; analysis_id: string | null; previous_analysis_id: string | null; practice?: boolean }
interface SpeechRecognitionLike {
  lang: string
  interimResults: boolean
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null
  onerror: ((e: { error: string }) => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
  abort: () => void
}
type SpeechCtor = new () => SpeechRecognitionLike
const MAX_LEN = 500
const STARTERS = ['How do I draw Warli human figures?', 'What materials does Madhubani use?', 'Make a seven-day Gond plan']
const REVIEW_STARTERS = ['Explain my artwork feedback', 'What does the palette show?', 'Why is the result uncertain?', 'What should I practise next?']
const CONTEXT_STARTERS = ['What should I practise next?', 'Explain this lesson', 'Show me a credited reference']
const ENDPOINT = '/api/coach/threads'
const DEFAULT_PREFS: CoachPreferences = { language: 'auto', level: 'exploring', goal: '', minutes: null }
const freshId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) => n.toString(16).padStart(2, '0')).join('')
const newConv = (art: string, lessonId: string | null): Conversation => ({ id: freshId(), title: 'New chat', messages: [], art, lessonId })
const replyMessage = (id: string, r: ChatReply): ChatMessage => ({
  id: id + 'r', sender: 'assistant', text: r.response, suggestions: r.suggestions, references: r.references,
  artForm: r.art_form, lesson: r.lesson, sources: r.sources, provider: r.provider,
  contextNotice: r.context_notice, details: r,
})
const threadConversation = (thread: Thread, messages?: ChatMessage[]): Conversation => ({
  id: thread.id, title: thread.title, saved: true, art: thread.art_form ?? '', lessonId: thread.lesson_id,
  hasReview: thread.has_review, review: thread.review, preferences: thread.preferences,
  messages: messages ?? thread.turns?.flatMap(({ id, question, reply }): ChatMessage[] =>
    [{ id, sender: 'user', text: question }, replyMessage(id, reply)]) ?? [],
})

export default function ChatPage() {
  usePageTitle('AI Cultural Coach · Visual Arts & Bharatanatyam')
  const { user, loading } = useAuth()
  const [params, setParams] = useSearchParams()
  const location = useLocation()
  const entry = location.state as Partial<CoachContext> | null
  const [domain, setDomain] = useState<'visual_arts' | 'dance'>(
    params.get('domain') === 'dance' || entry?.art_form === 'bharatanatyam' ? 'dance' : 'visual_arts',
  )
  const context = { art_form: entry?.art_form ?? params.get('art_form') ?? '',
    lesson_id: entry?.lesson_id ?? params.get('lesson'), analysis_id: entry?.analysis_id ?? params.get('analysis'),
    previous_analysis_id: entry?.previous_analysis_id ?? params.get('previous'), practice: entry?.practice }
  const identity = user?.id ?? 0
  if (loading) return <div className="container-page py-8"><Skeleton className="h-80" /></div>
  return (
    <>
      <div className="border-b border-parchment-300 bg-parchment-50">
        <div className="container-page flex flex-wrap items-center justify-between gap-3 py-3">
          <p className="text-xs font-bold uppercase tracking-wider text-muted">Shared Multi-Domain AI Coach</p>
          <div className="flex gap-2" role="tablist" aria-label="AI Coach domain">
            <button
              type="button"
              role="tab"
              aria-selected={domain === 'visual_arts'}
              onClick={() => {
                setDomain('visual_arts')
                const p = new URLSearchParams(params)
                p.delete('domain')
                setParams(p, { replace: true })
              }}
              className={`min-h-[38px] rounded-control px-3.5 text-xs font-semibold transition-colors ${
                domain === 'visual_arts'
                  ? 'bg-forest text-white'
                  : 'border border-parchment-400 bg-white text-ink hover:bg-parchment-200'
              }`}
            >
              Visual Arts Coach
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={domain === 'dance'}
              onClick={() => {
                setDomain('dance')
                const p = new URLSearchParams(params)
                p.set('domain', 'dance')
                setParams(p, { replace: true })
              }}
              className={`min-h-[38px] rounded-control px-3.5 text-xs font-semibold transition-colors ${
                domain === 'dance'
                  ? 'bg-burgundy text-white'
                  : 'border border-parchment-400 bg-white text-ink hover:bg-burgundy-50'
              }`}
            >
              Bharatanatyam Dance Coach
            </button>
          </div>
        </div>
      </div>
      {domain === 'dance' ? (
        <div className="container-page py-8 space-y-5">
          <header className="border-b border-ochre pb-4">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-burgundy">Classical Dance · Bharatanatyam</p>
            <h1 className="mt-1 font-serif text-3xl font-semibold text-burgundy-dark sm:text-4xl">Bharatanatyam AI Dance Coach</h1>
            <p className="mt-1 max-w-2xl text-sm text-muted">
              Ask about any of the 50 supported mudras, compare similar gestures, get a 5-minute practice routine, or
              troubleshoot photo framing and model uncertainty.
            </p>
          </header>
          <DanceCoachWidget
            persistHistory
            gestureSlug={params.get('gesture') ?? undefined}
            lessonId={params.get('lesson') ?? undefined}
          />
        </div>
      ) : (
        <Coach key={`${identity}:${location.key}`} account={identity} entryKey={location.key}
          storageKey={user ? `${KEYS.chats}:${user.id}` : KEYS.chats} context={context} />
      )}
    </>
  )
}

function Coach({ storageKey, context, account, entryKey }: {
  storageKey: string; context: CoachContext; account: number; entryKey: string
}) {
  const contextual = Boolean(context.art_form || context.lesson_id || context.analysis_id || context.previous_analysis_id)
  const activeKey = `${storageKey}:active${contextual ? ':' + entryKey : ''}`
  const [legacy, setLegacy] = useState(() => readJSON<Conversation[]>(storageKey, []).filter((c) => c.messages.length > 0))
  const [threads, setThreads] = useState<ThreadSummary[]>([])
  const [active, setActive] = useState(() => newConv(context.art_form, context.lesson_id))
  const [attachReview, setAttachReview] = useState(Boolean(context.analysis_id))
  const [text, setText] = useState('')
  const [pending, setPending] = useState(false)
  const [initial, setInitial] = useState(true)
  const [notice, setNotice] = useState('')
  const { language } = useLanguage()
  const [voiceLang, setVoiceLang] = useState(`${language}-IN`)
  const [listening, setListening] = useState(false)
  const [speaking, setSpeaking] = useState('')
  const [preferences, setPreferences] = useState(DEFAULT_PREFS)
  const { progress, update: updateProgress, saving: savingProgress, problem: progressProblem } = useLearning()
  const { forms } = useArtForms()
  const { data: status } = useApi<{ external: string }>('/api/coach/status')
  const privateContext = active.hasReview || (!active.saved && attachReview)
  const canUseExternal = status?.external === 'available' && !privateContext
  const recognition = useRef<SpeechRecognitionLike | null>(null)
  const transcript = useRef<HTMLDivElement>(null)
  const request = useRef<AbortController | null>(null)
  const mounted = useRef(false)
  const spokenRef = useRef(false)
  const ready = !pending && !initial

  useEffect(() => {
    mounted.current = true
    const ctrl = new AbortController()
    apiFetch<ThreadSummary[]>(ENDPOINT, { signal: ctrl.signal }).then(async (saved) => {
      if (ctrl.signal.aborted) return
      setThreads(saved)
      const last = readJSON<string | null>(activeKey, contextual ? null : saved[0]?.id ?? null)
      if (last && saved.some((thread) => thread.id === last)) {
        const restored = await apiFetch<Thread>(`${ENDPOINT}/${last}`, { signal: ctrl.signal })
        if (!ctrl.signal.aborted) {
          setActive(threadConversation(restored))
          setPreferences(restored.preferences)
        }
      }
    }).catch(() => {
      if (!ctrl.signal.aborted) setNotice('Conversation history could not load. Reload to try again.')
    }).finally(() => {
      if (!ctrl.signal.aborted) setInitial(false)
    })
    return () => {
      mounted.current = false
      ctrl.abort()
      request.current?.abort()
      if (recognition.current) {
        recognition.current.onend = recognition.current.onerror = recognition.current.onresult = null
        recognition.current.abort()
        recognition.current = null
      }
      if (spokenRef.current) window.speechSynthesis?.cancel()
    }
  }, [activeKey, contextual])
  useEffect(() => {
    const log = transcript.current
    const latest = log?.querySelector('[data-latest="true"]')
    if (log && latest) log.scrollTop += latest.getBoundingClientRect().top - log.getBoundingClientRect().top - 14
    else if (log) log.scrollTop = 0
  }, [active.id, active.messages.length, pending])

  const remember = (thread: Conversation) => {
    setThreads((prev) => [{ id: thread.id, title: thread.title }, ...prev.filter((item) => item.id !== thread.id)])
    writeJSON(activeKey, thread.id)
  }

  const create = async (draft: Conversation, signal: AbortSignal, withReview = attachReview) => {
    const response = await apiFetch<Thread>(ENDPOINT, { ...jsonInit('POST', {
      id: draft.id, account_id: account, art_form: draft.art || null, lesson_id: draft.lessonId || null,
      analysis_id: withReview ? context.analysis_id : null,
      previous_analysis_id: withReview ? context.previous_analysis_id : null,
    }), signal })
    const saved = threadConversation(response, draft.messages)
    setActive(saved)
    remember(saved)
    return saved
  }

  const perform = async (work: (signal: AbortSignal) => Promise<void>, onError?: (e: unknown) => void) => {
    if (request.current || initial) return
    const ctrl = new AbortController()
    request.current = ctrl
    setPending(true)
    setNotice('')
    try {
      await work(ctrl.signal)
    } catch (e) {
      if (!ctrl.signal.aborted) {
        if (onError) onError(e)
        else setNotice(e instanceof ApiError ? e.message : 'The conversation could not be updated. Try again.')
      }
    } finally {
      if (request.current === ctrl) request.current = null
      if (mounted.current) setPending(false)
    }
  }

  const fresh = () => {
    setActive(newConv('', null))
    setAttachReview(false)
    setPreferences(DEFAULT_PREFS)
    setText('')
    setNotice('')
    writeJSON(activeKey, null)
  }

  const open = (id: string) => void perform(async (signal) => {
    const restored = await apiFetch<Thread>(`${ENDPOINT}/${id}`, { signal })
    setActive(threadConversation(restored))
    setPreferences(restored.preferences)
    setText('')
    writeJSON(activeKey, id)
  })

  const edit = (change: { title?: string; art_form?: string | null; detach_review?: boolean; preferences?: CoachPreferences }) =>
    void perform(async (signal) => {
      const stored = active.saved ? active : await create(active, signal, attachReview && !change.detach_review)
      const updated = await apiFetch<Thread>(`${ENDPOINT}/${stored.id}`, { ...jsonInit('PATCH', { ...change, account_id: account }), signal })
      const conv = threadConversation(updated, stored.messages)
      setActive(conv)
      setPreferences(updated.preferences)
      remember(conv)
    })

  const remove = () => {
    if (!window.confirm('Delete this conversation and its messages?')) return
    if (active.legacy) {
      const remaining = legacy.filter((c) => c.id !== active.id)
      writeJSON(storageKey, remaining)
      setLegacy(remaining)
      fresh()
      return
    }
    void perform(async (signal) => {
      await apiFetch(`${ENDPOINT}/${active.id}`, { method: 'DELETE', signal })
      setThreads((prev) => prev.filter((thread) => thread.id !== active.id))
      fresh()
    })
  }

  const send = (raw: string, retryId?: string) => {
    const message = raw.trim().slice(0, MAX_LEN)
    if (!message || request.current || initial || active.legacy) return
    const id = retryId ?? freshId()
    const userMsg: ChatMessage = { id, sender: 'user', text: message }
    const history = retryId ? active.messages.filter((m) => m.id !== id + 'e') : [...active.messages, userMsg]
    const draft = { ...active, messages: history }
    setActive(draft)
    setText('')
    void perform(async (signal) => {
      const saved = draft.saved ? draft : await create(draft, signal)
      const done = Object.keys(progress).filter((key) => progress[key].completed || progress[key].practised)
      const result = await apiFetch<ChatReply>('/api/chat', { ...jsonInit('POST', {
        message, thread_id: saved.id, request_id: id, account_id: account,
        guest_done: account ? [] : done.slice(0, 30),
      }), signal }, 60000)
      const updated = { ...saved, title: saved.title === 'New chat' ?
        (saved.hasReview ? `${result.art_form ? result.art_form[0].toUpperCase() + result.art_form.slice(1) : 'Artwork'} review` : message.slice(0, 60)) : saved.title,
        art: result.art_form || saved.art, lessonId: result.art_form && saved.art && result.art_form !== saved.art ? null : saved.lessonId,
        messages: [...history.slice(-47), replyMessage(id, result)] }
      setActive(updated)
      remember(updated)
    }, (e) => {
      const error = e instanceof ApiError ? e.message : 'The coach could not answer. Try again.'
      setActive((current) => ({ ...current, messages: [...history, { id: id + 'e', sender: 'assistant', text: error, error: true }] }))
    })
  }

  const startVoice = () => {
    if (recognition.current) {
      recognition.current.stop()
      setListening(false)
      return
    }
    const browser = window as unknown as { SpeechRecognition?: SpeechCtor; webkitSpeechRecognition?: SpeechCtor }
    const Speech = browser.SpeechRecognition ?? browser.webkitSpeechRecognition
    if (!Speech) return setNotice('Voice input is not supported in this browser. You can type your question instead.')
    setNotice('')
    try {
      const rec = new Speech()
      rec.lang = voiceLang
      rec.interimResults = false
      rec.onresult = (event) => {
        const words = event.results[0]?.[0]?.transcript?.trim()
        if (!words) return setNotice('No speech was recognised. Try again or type your question.')
        setText((value) => `${value} ${words}`.trim().slice(0, MAX_LEN))
      }
      rec.onerror = ({ error }) => {
        setListening(false)
        setNotice(error === 'not-allowed' ? 'Microphone access was denied. You can type your question.' :
          'Speech recognition could not finish. Try again or type your question.')
      }
      rec.onend = () => { recognition.current = null; setListening(false) }
      rec.start()
      recognition.current = rec
      setListening(true)
    } catch {
      recognition.current = null
      setListening(false)
      setNotice('The browser could not start voice input.')
    }
  }

  const say = (m: ChatMessage) => {
    const speech = window.speechSynthesis
    if (!speech) return setNotice('Audio playback is unavailable in this browser.')
    const stop = speaking === m.id
    speech.cancel()
    setSpeaking('')
    spokenRef.current = false
    if (stop) return
    const spoken = m.details?.language === 'hi' ? m.text.split('\n\n')[0] : m.text
    const utterance = new SpeechSynthesisUtterance(spoken.replaceAll('**', ''))
    utterance.lang = m.details?.language === 'hi' ? 'hi-IN' : 'en-IN'
    utterance.onend = utterance.onerror = () => {
      if (mounted.current) setSpeaking((id) => id === m.id ? '' : id)
    }
    spokenRef.current = true
    setSpeaking(m.id)
    speech.speak(utterance)
  }

  const hi = preferences.language === 'hi' || (preferences.language === 'auto' && language === 'hi')
  const label = (en: string, hindi: string) => hi ? hindi : en
  const suggestions = privateContext ? (context.previous_analysis_id ? ['Compare my previous practice', ...REVIEW_STARTERS] : REVIEW_STARTERS) :
    active.lessonId ? (context.practice ? ['Explain this exercise', 'How do I self-assess this lesson?', 'What should I practise next?'] :
      CONTEXT_STARTERS) : active.art ?
      [`Explain a basic ${active.art} technique`, 'What should I practise next?', 'Make a seven-day learning plan'] :
      context.art_form ? CONTEXT_STARTERS : STARTERS

  return <div className="container-page py-6 sm:py-12">
    <header className="mb-4 border-b border-ochre pb-4 sm:mb-6 sm:pb-5">
      <p className="eyebrow"><BookOpen size={15} aria-hidden="true" /> {label('Art Coach', 'कला मार्गदर्शक')}</p>
      <h1 className="mt-2 text-3xl font-semibold text-forest sm:text-5xl">Chat with the Parampara coach</h1>
      <p className="mt-3 max-w-2xl text-muted">{label(
        'Ask about a tradition, work through a lesson or choose your next practice exercise.',
        'किसी परंपरा या पाठ के बारे में पूछें, या अपना अगला अभ्यास चुनें।')}</p>
    </header>
    <div className="grid items-start gap-5 md:grid-cols-[220px_minmax(0,1fr)]">
      <aside aria-label={label('Conversations', 'बातचीत')} className="min-w-0 space-y-3 md:sticky md:top-24">
        <Button variant="dark" className="w-full" disabled={!ready} onClick={fresh}>
          <Plus size={16} aria-hidden="true" /> {label('New Chat', 'नई बातचीत')}
        </Button>
        <h2 className="text-sm font-semibold text-forest">{label('Conversations', 'बातचीत')}</h2>
        <div className="flex gap-2 overflow-x-auto pb-1 md:block md:max-h-[52vh] md:overflow-y-auto">
          {threads.map((thread) => <button key={thread.id} type="button" aria-current={thread.id === active.id}
            disabled={!ready} onClick={() => open(thread.id)}
            className={`min-h-11 min-w-32 max-w-[210px] shrink-0 truncate rounded-control px-3 text-left text-sm md:w-full ${thread.id === active.id ? 'bg-forest/10 font-semibold' : 'hover:bg-parchment-300/60'}`}>
            {thread.title}
          </button>)}
          {legacy.map((c) => <button key={c.id} type="button" aria-current={c.id === active.id} disabled={!ready}
            onClick={() => { setActive({ ...c, legacy: true }); setNotice(''); setText('') }}
            className="min-h-11 max-w-[210px] shrink-0 truncate rounded-control px-3 text-left text-sm md:w-full">{c.title} · Archive</button>)}
        </div>
        <p className="text-xs text-muted">{account ? 'Saved to your account' : 'Guest chats expire after 30 days'}</p>
      </aside>
      <section aria-label="Conversation" className="min-w-0 rounded-card border border-parchment-300 bg-parchment-50 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-3 border-b border-parchment-300 p-4 sm:p-5">
          <div className="flex min-w-0 flex-wrap items-end gap-3">
            <label className="grid min-w-0 gap-1 text-sm font-semibold">{label('Art form', 'कला रूप')}
              <select value={active.art ?? ''} onChange={(e) => {
                const art = e.target.value
                if (active.saved) edit({ art_form: art || null })
                else setActive((value) => ({ ...value, art, lessonId: null }))
              }} disabled={!ready || active.legacy} className="min-h-11 max-w-full rounded-control border border-parchment-400 bg-white px-2">
                <option value="">{label('Choose an art form', 'कला रूप चुनें')}</option>{forms.map((f) => <option key={f.slug} value={f.slug}>{f.name}</option>)}
              </select>
            </label>
            <span className="mb-2 text-xs text-muted">{canUseExternal ? 'AI Coach · grounded in public teaching notes' : label('Local coach', 'स्थानीय मार्गदर्शक')}</span>
          </div>
          {(active.saved || active.legacy) && <div className="flex flex-wrap gap-1">
            {active.saved && <Button variant="ghost" disabled={!ready} onClick={() => {
              const title = window.prompt('Conversation title', active.title)?.trim()
              if (title) edit({ title: title.slice(0, 80) })
            }}>{label('Rename', 'नाम बदलें')}</Button>}
            <Button variant="ghost" disabled={!ready} onClick={remove}>{label('Delete', 'मिटाएँ')}</Button>
          </div>}
          {active.lessonId && <Link to={`/learn/${active.lessonId}`} className="editorial-link basis-full text-sm">
            {label('Open the attached lesson', 'जुड़ा हुआ पाठ खोलें')}
          </Link>}
          {privateContext && <div className="flex w-full items-center gap-3 rounded-control border border-parchment-300 p-2">
            {active.review && <img className="h-14 w-20 rounded-control bg-parchment-200 object-contain" src={active.review.image_url}
              alt="Your private review" referrerPolicy="no-referrer" />}
            <p className="flex-1 text-sm text-muted">{active.saved && !active.review ? 'This review has expired or is unavailable.' : 'Private artwork review · local coach'}</p>
            <Button variant="ghost" disabled={!ready} onClick={() => {
              if (active.saved) edit({ detach_review: true })
              else setAttachReview(false)
            }}>Detach review</Button>
          </div>}
          {!active.legacy && <details className="basis-full text-sm">
            <summary className="min-h-10 cursor-pointer py-2 font-semibold text-forest">{label('Learning preferences', 'सीखने की प्राथमिकताएँ')}</summary>
            <form className="grid gap-3 sm:grid-cols-2" onSubmit={(e) => { e.preventDefault(); edit({ preferences }) }}>
              <label className="grid gap-1">{label('Response language', 'उत्तर की भाषा')}
                <select value={preferences.language} onChange={(e) => setPreferences({ ...preferences, language: e.target.value as CoachPreferences['language'] })}
                  className="min-h-11 rounded-control border border-parchment-400 bg-white px-2">
                  <option value="auto">Auto (English / हिन्दी)</option><option value="en">English</option><option value="hi">हिन्दी</option>
                </select>
              </label>
              <label className="grid gap-1">{label('Experience', 'अनुभव')}
                <select value={preferences.level} onChange={(e) => setPreferences({ ...preferences, level: e.target.value as CoachPreferences['level'] })}
                  className="min-h-11 rounded-control border border-parchment-400 bg-white px-2">
                  <option value="exploring">Exploring a new tradition</option><option value="beginner">Beginner</option>
                  <option value="familiar">Familiar with basics</option><option value="intermediate">Intermediate practice</option>
                </select>
              </label>
              <label className="grid gap-1">{label('Learning goal', 'सीखने का लक्ष्य')}
                <input maxLength={180} value={preferences.goal} onChange={(e) => setPreferences({ ...preferences, goal: e.target.value })}
                  className="min-h-11 rounded-control border border-parchment-400 bg-white px-2" />
              </label>
              <label className="grid gap-1">{label('Minutes available', 'उपलब्ध मिनट')}
                <input type="number" min={5} max={180} value={preferences.minutes ?? ''}
                  onChange={(e) => setPreferences({ ...preferences, minutes: e.target.value ? Number(e.target.value) : null })}
                  className="min-h-11 w-full rounded-control border border-parchment-400 bg-white px-2" />
              </label>
              <Button type="submit" variant="outline" disabled={!ready}>{label('Save preferences', 'प्राथमिकताएँ सहेजें')}</Button>
            </form>
          </details>}
        </div>
        <div ref={transcript} className="min-h-[240px] max-h-[56vh] flex-1 space-y-5 overflow-y-auto p-4 sm:p-5" role="log" aria-live="polite" aria-label="Messages">
          {initial && <p role="status" className="text-sm text-muted">Opening the conversation…</p>}
          {!initial && active.messages.length === 0 && <div className="max-w-xl py-3">
            <h2 className="mb-3 text-xl font-semibold text-forest">{label('What would you like to work on?', 'आप किस पर काम करना चाहते हैं?')}</h2>
            <div className="flex flex-wrap gap-2">{suggestions.map((s) => <Chip key={s} disabled={!ready} onClick={() => send(s)}>{s}</Chip>)}</div>
          </div>}
          {active.messages.map((m) => {
            const question = m.error && active.messages.find((item) => `${item.id}e` === m.id)
            return <div key={m.id} data-latest={m.id === active.messages.at(-1)?.id} className={m.sender === 'user' ? 'flex justify-end' : 'flex justify-start'}>
              <div className={`max-w-[97%] break-words rounded-card px-4 py-3 sm:max-w-[92%] ${m.sender === 'user' ? 'bg-forest text-white' : m.error ? 'border border-terracotta/40 bg-terracotta-50' : 'bg-parchment-200'}`} dir="auto">
                {m.sender === 'assistant' && !m.error ? <RichText text={m.text} /> : <p role={m.error ? 'alert' : undefined}>{m.text}</p>}
                {m.contextNotice && <p className="mt-2 text-sm text-muted">{m.contextNotice}</p>}
                {m.provider && m.provider !== 'local' && <p className="mt-2 text-xs text-muted">{m.provider === 'external' ? 'AI Coach · based on curated notes' : 'AI unavailable. Answer from local notes.'}</p>}
                {m.references?.map((slug) => <figure key={slug} className="mt-3 w-44 max-w-full text-xs text-muted">
                  <ResponsiveImage slug={slug} ratio="4 / 3" sizes="176px" imgClassName="!object-contain" /><figcaption className="mt-1"><ArtCredit slug={slug} /></figcaption>
                </figure>)}
                {m.details?.reference_artworks?.map((item) => <figure key={item.id} className="mt-3 w-56 max-w-full text-xs text-muted">
                  <img loading="lazy" alt={item.title} src={item.image_url} className="max-h-36 object-contain" />
                  <figcaption className="mt-1">
                    <a className="underline" href={item.source_url} rel="noreferrer">{item.attribution}</a>
                    {' · '}<a className="underline" href={item.licence_url} rel="noreferrer">{item.licence}</a>
                  </figcaption>
                </figure>)}
                {m.details?.observations_used?.map((item) => <div key={item.id} className="mt-3 rounded-control border border-parchment-400 p-3 text-sm">
                  <p className="font-semibold text-forest">{item.label} · {item.status.replaceAll('_', ' ')}</p>
                  <p>{item.value}</p>
                  {!!item.limitations.length && <p className="mt-1 text-muted">{item.limitations.join(' ')}</p>}
                </div>)}
                {m.details?.uncertainty?.filter((note) => !m.details?.observations_used.some((item) => item.limitations.includes(note)))
                  .map((note) => <p key={note} className="mt-3 border-l-2 border-ochre pl-2 text-sm text-muted">{note}</p>)}
                {m.details?.practice_exercises?.map((practice) => <details key={`${practice.id}-${practice.session ?? 0}`}
                  open={!practice.session || practice.session === 1} className="mt-3 rounded-control border border-parchment-400 bg-parchment-50 px-3 py-1">
                  <summary className="min-h-11 cursor-pointer py-2 font-semibold text-forest">
                    {practice.session ? `Day ${practice.session} · ` : ''}{practice.title}
                  </summary>
                  <div className="space-y-2 pb-3 text-sm">
                    <p className="font-semibold">{practice.activity}</p>
                    <p>{practice.objective}</p>
                    <p className="text-muted">{practice.materials.join(' · ')}{practice.minutes ? ` · ${practice.minutes} min lesson` : ''}</p>
                    <p>{practice.self_check}</p>
                    <p>{practice.review}</p>
                    <div className="flex flex-wrap items-center gap-2">
                      <Link to={`/learn/${practice.lesson_id}#practice`} className="editorial-link" aria-label={`Open practice: ${practice.title}`}>Open practice</Link>
                      {practice.minutes && <Button variant="ghost" disabled={savingProgress || !!progress[practice.lesson_id]?.practised}
                        onClick={() => void updateProgress(practice.lesson_id, { practised: true })}>
                        {progress[practice.lesson_id]?.practised ? 'Marked practised' : 'Mark practised'}
                      </Button>}
                    </div>
                  </div>
                </details>)}
                {!!progressProblem && !!m.details?.practice_exercises?.length && <p role="alert" className="text-sm text-terracotta-dark">{progressProblem}</p>}
                {m.lesson && !m.details?.practice_exercises?.length &&
                  <Link to={`/learn/${m.lesson.id}`} className="editorial-link mt-2 inline-block">{m.lesson.title}</Link>}
                {!!m.sources?.length && <details className="text-xs text-muted"><summary className="min-h-9 cursor-pointer pt-2 font-semibold">{label('Reading sources', 'स्रोत')}</summary><ul className="space-y-1">{m.sources.map((source) => <li key={source.url}><a href={source.url} className="underline" rel="noreferrer">{source.title}</a></li>)}</ul></details>}
                {m.sender === 'assistant' && !m.error && <div className="mt-2 flex flex-wrap gap-2">
                  <Button variant="ghost" className="px-2" onClick={() => {
                    if (!navigator.clipboard) return setNotice('Clipboard access is unavailable.')
                    void navigator.clipboard.writeText(m.text).then(() => setNotice('Response copied.'), () => setNotice('Clipboard access is unavailable.'))
                  }}><Clipboard size={15} aria-hidden="true" /> Copy</Button>
                  {account > 0 && active.saved && !active.legacy && m.details && <Link
                    to={`/research?thread=${encodeURIComponent(active.id)}&turn=${encodeURIComponent(m.id.slice(0, -1))}&art=${encodeURIComponent(m.artForm ?? '')}`}
                    className="editorial-link inline-flex min-h-11 items-center px-2">Share reply for review</Link>}
                  {'speechSynthesis' in window && <Button variant="ghost" className="px-2" onClick={() => say(m)}><Volume2 size={16} aria-hidden="true" />{speaking === m.id ? 'Stop reading' : 'Read aloud'}</Button>}
                </div>}
                {question && <Button variant="outline" className="mt-2" disabled={!ready} onClick={() => send(question.text, question.id)}>Retry locally</Button>}
                {!active.legacy && m.id === active.messages.at(-1)?.id && !!m.suggestions?.length && <div className="mt-2 flex flex-wrap gap-2">{m.suggestions.map((s) => <Chip key={s} disabled={!ready} onClick={() => send(s)}>{s}</Chip>)}</div>}
              </div>
            </div>
          })}
          {pending && <p className="text-sm text-muted" role="status">The coach is working…</p>}
        </div>
        {active.legacy && <p className="border-t border-parchment-300 p-4 text-sm text-muted">This earlier conversation is stored in this browser. Start a new chat to continue.</p>}
        {!active.legacy && <form onSubmit={(e) => { e.preventDefault(); send(text) }} className="border-t border-parchment-300 p-3">
          {!!notice && <p role="status" className="mb-2 text-sm text-terracotta-dark">{notice}</p>}
          <details className="pb-2 text-xs">
            <summary className="min-h-8 cursor-pointer py-1 font-semibold">{label('Voice settings', 'आवाज़ की सेटिंग')}</summary>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <label className="text-xs">Voice recognition <select value={voiceLang} onChange={(e) => setVoiceLang(e.target.value)} disabled={listening} className="min-h-9 bg-transparent px-1 font-semibold"><option value="en-IN">English</option><option value="hi-IN">Hindi</option><option value="bn-IN">Bengali</option><option value="or-IN">Odia</option><option value="mr-IN">Marathi</option></select></label>
            <p className="text-xs text-muted">Voice input may use your browser vendor&rsquo;s online service. Review the transcript before sending.</p>
            </div>
          </details>
          {listening && <p role="status" className="mb-2 text-sm text-forest">Listening…</p>}
          <div className="flex items-center gap-2" lang={hi ? 'hi' : 'en'}>
            <label htmlFor="chat-input" className="sr-only">{label('Type your message', 'अपना संदेश लिखें')}</label>
            <input id="chat-input" value={text} onChange={(e) => setText(e.target.value.slice(0, MAX_LEN))} dir="auto" maxLength={MAX_LEN} placeholder={label('Type your message', 'अपना संदेश लिखें')} className="min-h-12 min-w-0 flex-1 rounded-control border border-parchment-400 bg-white px-3" />
            <button type="button" onClick={startVoice} disabled={!ready} aria-label={listening ? 'Stop listening' : label('Voice input', 'बोलकर लिखें')} aria-pressed={listening} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-control border border-parchment-400"><Mic size={19} aria-hidden="true" /></button>
            <button type="submit" disabled={!text.trim() || !ready} aria-label={label('Send message', 'संदेश भेजें')} className="flex h-12 w-12 shrink-0 items-center justify-center rounded-control bg-terracotta text-white disabled:opacity-50"><Send size={19} aria-hidden="true" /></button>
          </div>
        </form>}
      </section>
    </div>
  </div>
}
