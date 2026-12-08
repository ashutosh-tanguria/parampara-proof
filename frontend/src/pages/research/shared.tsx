import { cloneElement, useId, useState, type ReactElement, type ReactNode } from 'react'
import { apiFetch } from '../../lib/api'
import { jsonInit } from '../../lib/upload'
import { Button, ErrorState, Skeleton } from '../../components/ui/basic'

export const api = '/api/research'
export const artForms = ['warli', 'madhubani', 'gond', 'pattachitra', 'kalamkari', 'pottery']
export const field = 'mt-1 min-h-11 w-full rounded-control border border-parchment-400 bg-white px-3 py-2 text-forest'
export const label = (value: string) => value.replaceAll('_', ' ').replace(/^./, (first) => first.toUpperCase())
export const post = <T,>(path: string, body?: unknown) => apiFetch<T>(api + path, jsonInit('POST', body ?? {}))
export const get = <T,>(path: string) => apiFetch<T>(api + path)

export interface Artwork {
  id: string
  art: string
  lesson: string
  objective: string
  rights: boolean
  domain: string
  expires_at: string
}

export interface Profile {
  name: string
  traditions: string[]
  experience: string
  biography: string
  languages: string[]
  portfolio?: string
  availability: string
}
export interface Feature { definition: string; applicability: string; instruction: string; limitations: string }
export interface Workspace {
  demo: boolean
  coordinator: boolean
  semantic_index: 'available' | 'stale' | 'inactive'
  participant: string | null
  practitioner: null | { status: string; traditions: string[]; profile: Profile }
  artworks: Artwork[]
  consents: { purpose: string; scope: string; withdrawn_at: string | null; expires_at: string }[]
  purposes: Record<string, string>
  consent_version: string
  taxonomy_version: string
  policy: string
  rubric_levels: Record<string, string>
  taxonomy: Record<string, Record<string, Feature>>
  coach_dimensions: string[]
  coach_errors: string[]
}
export interface Study {
  id: string
  title: string
  lesson: string
  lesson_title: string
  art: string
  status: string
  protocol_version: string
  stage: string | null
  arm: string | null
  assignment: string
  objective: string
  primary: string
  rubric: Record<string, string>
  survey: Record<string, string>
}
export interface QueueItem {
  id: string
  kind: 'artwork' | 'coach' | 'knowledge'
  art: string
  status: string
  priority: number
  reviewer?: string
  target?: string
  created_at?: string
}
export interface Annotation {
  feature: string
  status: string
  applicability: string
  confidence: string | null
  notes: string
  regions: Record<'x_min' | 'y_min' | 'x_max' | 'y_max', number>[]
}
export interface ReviewResponse {
  assessability: string
  strengths: string
  improvements: string
  cultural_notes: string
  next_practice: string
  agreement: string
  disagreement: string
  ai_unassessable: string
  rubric: Record<string, string>
  annotations: Annotation[]
  knowledge_status: string | null
  correction: string
  reference: string | null
  coach: Record<string, string>
  errors: string[]
  notes: string
}
export interface Revision { version: number; mode: string; submitted: boolean; response: ReviewResponse }
export interface Document {
  document_id: string
  art_form: string
  title: string
  content: string
  review_status: string
  sources: { id: string; title: string; url: string }[]
}
export interface ReviewDetail extends QueueItem {
  is_learner: boolean
  version: number
  context: string
  objective?: string
  image?: string
  lesson?: string
  rubric?: Record<string, string>
  can_audit?: boolean
  audit_opened?: boolean
  ai_evidence?: Record<string, unknown>
  coach_reply?: { response: string; evidence: { source_title?: string; title?: string; url?: string; source_url?: string; document_id?: string }[] }
  document?: Document
  independent?: Revision
  audit?: Revision
  draft?: Revision
  history?: Revision[]
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return <section className="border-t border-ochre py-6">
    <h2 className="mb-4 font-display text-2xl font-semibold text-forest">{title}</h2>
    {children}
  </section>
}
export function Field({ title, children }: { title: string; children: ReactElement<{ id?: string }> }) {
  const id = useId()
  return <div className="min-w-0">
    <label htmlFor={id} className="block text-sm font-semibold text-forest">{title}</label>
    {cloneElement(children, { id })}
  </div>
}
export function Text({ name, title, value, required = false, max = 180, multiline = false }: {
  name: string; title: string; value?: string; required?: boolean; max?: number; multiline?: boolean
}) {
  const props = { name, required, maxLength: max, defaultValue: value, className: field }
  return <Field title={title}>{multiline ? <textarea {...props} rows={3} /> : <input {...props} />}</Field>
}
export function Choice({ name, title, values, value, required = true }: {
  name: string; title: string; values: string[] | Record<string, string>; value?: string; required?: boolean
}) {
  const options = Array.isArray(values) ? values.map((x) => [x, label(x)]) : Object.entries(values)
  return <Field title={title}><select name={name} defaultValue={value ?? ''} required={required} className={field}>
    <option value="">Choose…</option>
    {options.map(([k, v]) => <option key={k} value={k}>{v}</option>)}
  </select></Field>
}
export function Check({ name, children, required = false, value }: { name: string; children: ReactNode; required?: boolean; value?: string }) {
  return <label className="flex min-h-11 items-start gap-3 py-2 text-sm leading-relaxed">
    <input className="mt-1 size-5 shrink-0 accent-forest" name={name} value={value ?? 'yes'} type="checkbox" required={required} />
    <span>{children}</span>
  </label>
}
export function useAction(onSuccess?: () => void) {
  const [state, setState] = useState({ busy: false, error: '', success: '' })
  const run = async (work: () => Promise<unknown>, success = 'Saved.') => {
    setState({ busy: true, error: '', success: '' })
    try {
      await work()
      setState({ busy: false, error: '', success })
      onSuccess?.()
    } catch (e) {
      setState({ busy: false, error: e instanceof Error ? e.message : 'The request could not be completed.', success: '' })
    }
  }
  return { ...state, run }
}
export function Notice({ state }: { state: Pick<ReturnType<typeof useAction>, 'busy' | 'error' | 'success'> }) {
  return <>{state.error && <p role="alert" className="mt-2 text-sm font-semibold text-terracotta-dark">{state.error}</p>}
    <p role="status" className="mt-2 text-sm text-forest">{state.busy ? 'Saving…' : state.success}</p></>
}
export function Loading({ error, reload }: { error?: Error | null; reload?: () => void }) {
  return error ? <ErrorState message={error.message} onRetry={reload} /> : <div role="status"><span className="sr-only">Loading workspace</span><Skeleton className="mt-4 h-32" /></div>
}
export function Pager({ page, count, change }: { page: number; count: number; change: (n: number) => void }) {
  return <div className="mt-4 flex flex-wrap items-center gap-2">
    <Button variant="outline" disabled={page === 1} onClick={() => change(page - 1)}>Previous page</Button>
    <span className="text-sm">Page {page}</span>
    <Button variant="outline" disabled={count < 30} onClick={() => change(page + 1)}>Next page</Button>
  </div>
}
export const value = (data: FormData, name: string) => String(data.get(name) ?? '').trim()
export const values = (data: FormData, name: string) => data.getAll(name).map(String)
export const hasConsent = (ws: Workspace, purpose: string, scope: string) => ws.consents.some(
  (item) => item.purpose === purpose && item.scope === scope && !item.withdrawn_at && Date.parse(item.expires_at.replace(' ', 'T') + 'Z') > Date.now())
