import { useState, type PointerEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Button, LinkButton } from '../../components/ui/basic'
import { apiFetch } from '../../lib/api'
import { useApi } from '../../lib/hooks'
import { api, artForms, Check, Choice, Field, field, label, Loading, Notice, Pager, post, Section, Text, useAction, value, values,
  type Annotation, type Document, type Feature, type QueueItem, type ReviewDetail, type ReviewResponse, type Workspace } from './shared'

const statuses = ['requested', 'assigned', 'in_progress', 'revision_requested', 'submitted', 'completed', 'withdrawn', 'cancelled']
const featureStates = ['present', 'absent', 'partially_present', 'not_applicable', 'not_visible', 'uncertain', 'not_reviewed']
const coachRatings = ['sound', 'needs_correction', 'not_assessable']
const knowledgeRatings = ['reviewed_accurate', 'reviewed_with_corrections', 'requires_additional_context', 'disputed', 'deprecated']

export function Queue({ view, refresh = 0 }: { view: 'learner' | 'practitioner' | 'coordinator'; refresh?: number }) {
  const [filter, setFilter] = useState('')
  const [page, setPage] = useState(1)
  const query = useApi<QueueItem[]>(api + '/queue?view=' + view + '&page=' + page + '&refresh=' + refresh + filter)
  const list = query.data ?? []
  return <>
    {view !== 'learner' && <form className="mb-5 grid grid-cols-2 items-end gap-3 lg:grid-cols-6" onSubmit={(event) => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      setPage(1)
      setFilter(['art', 'kind', 'status', 'priority', 'since'].map((key) => value(data, key) ? '&' + key + '=' + encodeURIComponent(value(data, key)) : '').join(''))
    }}>
      <Choice name="art" title="Tradition" values={artForms} required={false} />
      <Choice name="kind" title="Review type" values={['artwork', 'coach', 'knowledge']} required={false} />
      <Choice name="status" title="Status" values={statuses} required={false} />
      <Choice name="priority" title="Priority" values={{ '0': 'Routine', '1': 'Soon', '2': 'Urgent' }} required={false} />
      {view === 'coordinator' && <Field title="Since"><input type="date" name="since" className={field} /></Field>}
      <Button variant="outline" type="submit">Filter reviews</Button>
    </form>}
    {!query.data ? <Loading error={query.error} reload={query.reload} /> :
      list.length ? <ul className="divide-y divide-ochre">
        {list.map((item) => <li key={item.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div><p className="font-semibold text-forest">{label(item.art)} · {label(item.kind)} review</p>
            <p className="text-sm text-muted">{label(item.status)}{item.created_at && ' · ' + item.created_at.slice(0, 10)}
              {item.priority > 0 && (item.priority === 2 ? ' · Urgent' : ' · Soon')}</p></div>
          {item.status !== 'withdrawn' && item.status !== 'cancelled' && (
            view === 'coordinator' ? <span className="max-w-full break-all font-mono text-xs">{item.id}</span> :
              <LinkButton to={'/research/reviews/' + item.id} variant="outline">Open review</LinkButton>)}
        </li>)}
      </ul> : <p className="text-sm text-muted">No reviews match this view.</p>}
    {query.data && <Pager page={page} count={list.length} change={setPage} />}
  </>
}

function KnowledgeLibrary() {
  const query = useApi<Document[]>(api + '/knowledge')
  const [selected, setSelected] = useState('')
  const current = query.data?.find((item) => item.document_id === selected)
  const move = useNavigate()
  const action = useAction()
  return <Section title="Cultural knowledge library">
    {!query.data ? <Loading error={query.error} reload={query.reload} /> : <>
      <Field title="Knowledge item">
        <select className={field} value={selected} onChange={(e) => setSelected(e.target.value)}>
          <option value="">Choose a source-backed knowledge item</option>
          {query.data.map((doc) => <option key={doc.document_id} value={doc.document_id}>{label(doc.art_form)} · {doc.title}</option>)}
        </select>
      </Field>
      {current && <div className="mt-4">
        <KnowledgeText doc={current} />
        <Button disabled={action.busy} onClick={() => void action.run(async () => {
          const out = await post<{ id: string }>('/knowledge/' + current.document_id + '/review')
          move('/research/reviews/' + out.id)
        })}>Start knowledge review</Button>
      </div>}
    </>}
    <Notice state={action} />
  </Section>
}

export function KnowledgeText({ doc }: { doc: Document }) {
  return <div className="mb-4 space-y-2">
    <h3 className="font-semibold text-forest">{doc.title}</h3><p className="text-sm text-muted">{label(doc.review_status)}</p>
    <p className="whitespace-pre-wrap break-words leading-relaxed">{doc.content}</p>
    <ul className="space-y-1 text-sm">{doc.sources.map((source) => <li key={source.url}>
      <a href={source.url} rel="noreferrer" target="_blank" className="underline">{source.title}</a>
    </li>)}</ul>
  </div>
}

export function Practitioner({ ws, reload }: { ws: Workspace; reload: () => void }) {
  const action = useAction(reload)
  const status = ws.practitioner?.status
  const profile = ws.practitioner?.profile
  return <>
    <Section title="Practitioner verification">
      <p className="mb-4 text-sm text-muted">{status ? label(status) : 'Applications are reviewed by a research coordinator.'}
        {ws.practitioner?.traditions.length ? ' · ' + ws.practitioner.traditions.map(label).join(', ') : ''}</p>
      {(!status || ['pending', 'rejected', 'withdrawn'].includes(status)) && <form className="grid max-w-2xl gap-3" onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        void action.run(() => post('/practitioners', { name: value(data, 'name'), traditions: values(data, 'traditions'),
          experience: value(data, 'experience'), biography: value(data, 'biography'), languages: value(data, 'languages').split(',').map((x) => x.trim()).filter(Boolean),
          portfolio: value(data, 'portfolio') || null, availability: value(data, 'availability'), agreed: data.has('agreed') }), 'Application submitted for verification.')
      }}>
        <Text title="Professional display name" name="name" value={profile?.name} required />
        <fieldset><legend className="font-semibold">Traditions practised</legend><div className="grid grid-cols-2 sm:grid-cols-3">
          {artForms.map((art) => <label key={art} className="flex min-h-11 items-center gap-2 text-sm">
            <input name="traditions" type="checkbox" value={art} defaultChecked={profile?.traditions?.includes(art)} className="size-5 accent-forest" />{label(art)}</label>)}</div></fieldset>
        <Text title="Artistic or teaching experience" name="experience" value={profile?.experience} required multiline max={1800} />
        <Text title="Short professional biography" name="biography" value={profile?.biography} multiline max={1800} />
        <Text title="Preferred languages, separated by commas" name="languages" value={profile?.languages?.join(', ')} required />
        <Text title="Portfolio website (optional)" name="portfolio" value={profile?.portfolio} max={500} />
        <Text title="Availability for reviews" name="availability" required value={profile?.availability} />
        <Check name="agreed" required>I agree to participate in validation. Coordinators may use this profile to verify my experience and assign reviews.</Check>
        <div><Button type="submit" disabled={action.busy}>Submit practitioner application</Button></div>
      </form>}
      {status && status !== 'withdrawn' && <div className="mt-4"><Button variant="outline" disabled={action.busy} onClick={() => {
        if (window.confirm('Withdraw your practitioner profile and end access to assigned reviews?')) {
          void action.run(() => apiFetch(api + '/practitioners', { method: 'DELETE' }), 'Practitioner profile withdrawn.')
        }
      }}>Withdraw practitioner profile</Button></div>}
      <Notice state={action} />
    </Section>
    {status === 'approved' && <>
      <Section title="Assigned reviews">
        <p className="mb-4 max-w-2xl text-sm text-muted">Start with the exercise and the artwork. Record uncertainty and cultural variation. Once you open an AI audit your independent assessment is locked.</p>
        <Queue view="practitioner" />
      </Section>
      <KnowledgeLibrary />
    </>}
  </>
}

function RegionImage({ src, alt, selected, update }: { src: string; alt: string; selected?: Annotation; update: (region: Annotation['regions'][number]) => void }) {
  const [start, setStart] = useState<{ x: number; y: number }>()
  const [end, setEnd] = useState<{ x: number; y: number }>()
  const point = (event: PointerEvent<HTMLDivElement>) => {
    const box = event.currentTarget.getBoundingClientRect()
    const limit = (value: number) => Math.min(1, Math.max(0, value))
    return { x: limit((event.clientX - box.left) / box.width), y: limit((event.clientY - box.top) / box.height) }
  }
  const rectangle = (a: { x: number; y: number }, b: { x: number; y: number }) =>
    ({ x_min: Math.min(a.x, b.x), y_min: Math.min(a.y, b.y), x_max: Math.max(a.x, b.x), y_max: Math.max(a.y, b.y) })
  const regions = [...(selected?.regions ?? []), ...(start && end ? [rectangle(start, end)] : [])]
  return <div>
    <div className={`relative inline-block max-w-full ${selected ? 'cursor-crosshair touch-none' : ''}`}
      onPointerDown={(event) => {
        if (!selected || event.button !== 0) return
        event.currentTarget.setPointerCapture(event.pointerId)
        setStart(point(event))
        setEnd(point(event))
      }}
      onPointerMove={(event) => { if (start) setEnd(point(event)) }}
      onPointerCancel={() => { setStart(undefined); setEnd(undefined) }}
      onPointerUp={(event) => {
        if (!start) return
        const region = rectangle(start, point(event))
        if (region.x_max - region.x_min > 0.01 && region.y_max - region.y_min > 0.01) update(region)
        setStart(undefined)
        setEnd(undefined)
      }}>
      <img src={src} alt={alt} draggable={false} className="block max-h-[32rem] max-w-full rounded-control" />
      {regions.map((r, index) => <span key={index} aria-hidden="true" className="pointer-events-none absolute border-2 border-white ring-2 ring-terracotta"
        style={{ left: r.x_min * 100 + '%', top: r.y_min * 100 + '%', width: (r.x_max - r.x_min) * 100 + '%', height: (r.y_max - r.y_min) * 100 + '%' }} />)}
    </div>
  </div>
}

function FeatureEditor({ taxonomy, records, setRecords, scene, setScene }: {
  taxonomy: Record<string, Feature>; records: Annotation[]; setRecords: (rows: Annotation[]) => void; scene: string; setScene: (name: string) => void
}) {
  const options = Object.keys(taxonomy)
  const remaining = options.filter((key) => !records.some((a) => a.feature === key))
  const [key, setKey] = useState('')
  const item = records.find((entry) => entry.feature === scene)
  const update = (patch: Partial<Annotation>) => setRecords(records.map((i) => i === item ? { ...i, ...patch } : i))
  if (!options.length) return <p className="text-sm text-muted">Feature annotations are currently available for Warli, Madhubani, Gond and Pattachitra.</p>
  return <fieldset className="grid gap-3 border-t border-ochre pt-3">
    <legend className="font-semibold">Feature annotations</legend>
    <p className="text-sm text-muted">Team-curated taxonomy. Use the text description, or optionally draw a region on the image above.</p>
    <div className="flex flex-wrap items-end gap-2"><Field title="Feature to add">
      <select className={field} value={key} onChange={(e) => setKey(e.target.value)}>
        <option value="">Choose a feature</option>{remaining.map((entry) => <option key={entry} value={entry}>{label(entry)}</option>)}
      </select></Field>
    <Button variant="outline" type="button" disabled={!remaining.includes(key)} onClick={() => {
      setRecords([...records, { feature: key, status: 'uncertain', applicability: 'uncertain', notes: '', regions: [], confidence: null }])
      setScene(key)
      setKey('')
    }}>Add feature</Button></div>
    {records.length > 0 && <Field title="Feature to edit"><select className={field} value={scene} onChange={(e) => setScene(e.target.value)}>
      <option value="">Choose an annotation</option>{records.map((a) => <option key={a.feature} value={a.feature}>{label(a.feature)} · {label(a.status)}</option>)}
    </select></Field>}
    {item && <div key={item.feature} className="space-y-3">
      <p className="text-sm"><strong>{label(item.feature)}.</strong> {taxonomy[item.feature]?.definition} {taxonomy[item.feature]?.applicability}</p>
      <div className="grid gap-3 sm:grid-cols-3">
        <Field title="Observation"><select className={field} value={item.status} onChange={(e) => {
          const status = e.target.value
          update({ status, applicability: status === 'not_applicable' ? 'not_applicable' : ['present', 'absent', 'partially_present'].includes(status) ? 'applicable' : 'uncertain',
            regions: ['present', 'partially_present'].includes(status) ? item.regions : [] })
        }}>{featureStates.map((entry) => <option key={entry} value={entry}>{label(entry)}</option>)}</select></Field>
        <Field title="Applicability"><select className={field} value={item.applicability} onChange={(e) => update({ applicability: e.target.value })}>
          {(item.status === 'not_applicable' ? ['not_applicable'] : ['present', 'absent', 'partially_present'].includes(item.status) ?
            ['applicable', 'optional'] : ['applicable', 'optional', 'uncertain']).map((entry) => <option key={entry} value={entry}>{label(entry)}</option>)}
        </select></Field>
        <Field title="Reviewer confidence"><select className={field} value={item.confidence ?? ''} onChange={(e) => update({ confidence: e.target.value || null })}>
          <option value="">Unspecified</option>{['low', 'medium', 'high'].map((entry) => <option key={entry} value={entry}>{label(entry)}</option>)}</select></Field>
      </div>
      <Field title="Feature description or location"><textarea className={field} value={item.notes} maxLength={1800} rows={2} onChange={(e) => update({ notes: e.target.value })} /></Field>
      <div className="flex flex-wrap gap-2">
        {item.regions.map((_, index) => <Button key={index} type="button" variant="outline" onClick={() => update({ regions: item.regions.filter((_, i) => i !== index) })}>Remove region {index + 1}</Button>)}
        <Button type="button" variant="outline" onClick={() => { setRecords(records.filter((a) => a !== item)); setScene('') }}>Remove feature</Button>
      </div>
    </div>}
  </fieldset>
}

function Feedback({ response, audit = false }: { response: ReviewResponse; audit?: boolean }) {
  const fields = audit ? ['agreement', 'disagreement', 'ai_unassessable'] as const : ['strengths', 'improvements', 'cultural_notes', 'next_practice', 'correction', 'notes'] as const
  return <div className="space-y-2 text-sm">
    <p>{label(response.assessability)}</p>
    {fields.map((key) => response[key] && <p key={key} className="whitespace-pre-wrap break-words"><strong>{label(key)}.</strong> {response[key]}</p>)}
    {Object.entries(response.rubric).map(([key, rating]) => <p key={key}>{label(key)} · {label(rating)}</p>)}
    {response.annotations.map((a) => <p key={a.feature}>{label(a.feature)} · {label(a.status)} {a.notes}</p>)}
    {Object.entries(response.coach).map(([key, rating]) => <p key={key}>{label(key)} · {label(rating)}</p>)}
  </div>
}

function ReviewForm({ ws, item, mode, reload }: { ws: Workspace; item: ReviewDetail; mode: string; reload: () => void }) {
  const action = useAction(reload)
  const saved = item.draft?.response ?? (mode === 'audit' ? item.audit?.response : item.independent?.response)
  const tax = ws.taxonomy[item.art] ?? {}
  const [annotations, setAnnotations] = useState<Annotation[]>(saved?.annotations ?? [])
  const [scene, setScene] = useState('')
  const [assessment, setAssessment] = useState(saved?.assessability ?? 'assessable')
  const independent = item.kind === 'artwork' && mode === 'independent'
  const draw = independent ? annotations.find((a) => a.feature === scene && ['present', 'partially_present'].includes(a.status) && a.regions.length < 5) : undefined
  return <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
    <div className="min-w-0">
      {item.objective && <p className="mb-3">{item.objective}</p>}
      {item.image && <RegionImage src={item.image} alt={label(item.art) + ' artwork submitted for the assigned exercise'} selected={draw}
        update={(region) => setAnnotations(annotations.map((a) => a === draw ? { ...a, regions: [...a.regions, region] } : a))} />}
      {item.lesson && <p><Link to={'/learn/' + item.lesson} className="text-sm underline">Read the related lesson</Link></p>}
      {item.context && item.kind !== 'knowledge' && <p className="mt-3 whitespace-pre-wrap break-words text-sm">{item.context}</p>}
      {item.document && <KnowledgeText doc={item.document} />}
      {item.coach_reply && <><p className="whitespace-pre-wrap break-words">{item.coach_reply.response}</p>
        <ul className="mt-3 text-sm">{item.coach_reply.evidence?.map((source, index) => {
          const title = source.source_title ?? source.title ?? source.document_id
          const url = source.source_url ?? source.url
          return <li key={index}>{url && /^(https:\/\/|\/learn\/|\/art-forms\/)/.test(url) ?
            <a className="underline" href={url} rel="noreferrer" target="_blank">{title}</a> : title}</li>
        })}</ul></>}
      {item.ai_evidence && <Evidence data={item.ai_evidence} />}
      {mode === 'audit' && item.independent && <div className="mt-4"><h3 className="mb-2 font-semibold">Submitted independent assessment</h3><Feedback response={item.independent.response} /></div>}
    </div>
    <div className="min-w-0">
      {item.status === 'revision_requested' ? <p>Waiting for clarification from the learner.</p> :
        independent && item.audit_opened && item.independent ? <div><p className="mb-3 font-semibold">Submitted independent assessment</p><Feedback response={item.independent.response} /></div> :
        <form className="grid gap-4" onSubmit={(event) => {
          event.preventDefault()
          const data = new FormData(event.currentTarget)
          const native = event.nativeEvent as SubmitEvent
          const submit = native.submitter as HTMLButtonElement | null
          const command = submit?.value || 'submit'
          const text = Object.fromEntries(['strengths', 'improvements', 'cultural_notes', 'next_practice', 'agreement', 'disagreement',
            'ai_unassessable', 'correction', 'notes'].map((key) => [key, value(data, key)]))
          const rubric = Object.fromEntries(Object.keys(item.rubric ?? {}).filter((key) => value(data, 'rubric-' + key)).map((key) => [key, value(data, 'rubric-' + key)]))
          const coach = Object.fromEntries(ws.coach_dimensions.filter((key) => value(data, key)).map((key) => [key, value(data, key)]))
          void action.run(() => post('/reviews/' + item.id + '/revisions', { ...text, mode, action: command, expected_version: item.version,
            assessability: assessment, rubric, annotations: independent && assessment === 'assessable' ? annotations : [], coach,
            knowledge_status: value(data, 'knowledge_status') || null, reference: value(data, 'reference') || null, errors: values(data, 'errors'),
            taxonomy_version: ws.taxonomy_version }), command === 'submit' ? 'Review submitted.' : 'Review updated.')
        }}>
          {item.kind === 'artwork' && <>
            <Field title="Assessability"><select className={field} value={assessment} onChange={(e) => setAssessment(e.target.value)}>
              {['assessable', 'unable_to_assess', 'additional_context_required'].map((key) => <option key={key} value={key}>{label(key)}</option>)}</select></Field>
            {independent && <>
              {assessment === 'assessable' && <>
                <fieldset className="grid gap-3"><legend className="font-semibold">Exercise rubric</legend>
                  {Object.entries(item.rubric ?? {}).map(([key, criterion]) => <Choice key={key} name={'rubric-' + key} title={criterion}
                    values={Object.keys(ws.rubric_levels)} value={saved?.rubric[key]} required={false} />)}
                  <details className="text-sm"><summary className="min-h-11 cursor-pointer">Rating descriptions</summary>
                    {Object.entries(ws.rubric_levels).map(([key, definition]) => <p key={key}><strong>{label(key)}.</strong> {definition}</p>)}</details>
                </fieldset>
                <FeatureEditor taxonomy={tax} records={annotations} setRecords={setAnnotations} scene={scene} setScene={setScene} />
              </>}
              <Text title="Strengths" name="strengths" value={saved?.strengths} max={1800} multiline />
              <Text title="Suggestions for improvement" name="improvements" value={saved?.improvements} max={1800} multiline />
            </>}
            {mode === 'audit' && <>
              <Text title="Points of agreement" name="agreement" value={saved?.agreement} max={1800} multiline />
              <Text title="Points of disagreement" name="disagreement" value={saved?.disagreement} max={1800} multiline />
              <Text title="Features the AI could not assess" name="ai_unassessable" value={saved?.ai_unassessable} max={1800} multiline />
            </>}
            <Text title="Cultural notes" name="cultural_notes" value={saved?.cultural_notes} max={1800} multiline />
            <Text title="Recommended next practice" name="next_practice" value={saved?.next_practice} max={1800} multiline />
          </>}
          {item.kind === 'knowledge' && <>
            <Choice name="knowledge_status" title="Cultural review finding" values={knowledgeRatings} value={saved?.knowledge_status ?? ''} required={false} />
            <Text name="correction" title="Proposed replacement wording" value={saved?.correction} max={1800} multiline />
            <Text name="reference" title="Supporting reference URL (optional)" value={saved?.reference ?? ''} max={500} />
          </>}
          {item.kind === 'coach' && <>
            <div className="grid gap-3 sm:grid-cols-2">{ws.coach_dimensions.map((key) => <Choice key={key} name={key} title={label(key)} values={coachRatings} value={saved?.coach[key]} required={false} />)}</div>
            <fieldset><legend className="font-semibold">Observed error categories</legend>
              {ws.coach_errors.map((key) => <label key={key} className="flex min-h-11 items-center gap-2 text-sm"><input className="size-4 accent-forest" name="errors" type="checkbox" value={key} defaultChecked={saved?.errors.includes(key)} />{label(key)}</label>)}</fieldset>
            <Text title="Recommended correction" name="correction" value={saved?.correction} max={1800} multiline />
          </>}
          <Text title="Notes or question for additional context" name="notes" value={saved?.notes} max={1800} multiline />
          <div className="flex flex-wrap gap-2">
            <Button type="submit" value="submit" disabled={action.busy}>{item.independent ? 'Submit revision' : 'Submit review'}</Button>
            <Button type="submit" value="draft" variant="outline" disabled={action.busy}>Save draft</Button>
            {['assigned', 'in_progress'].includes(item.status) && <>
              {item.kind !== 'knowledge' && <Button type="submit" value="request_context" variant="outline" disabled={action.busy}>Request context</Button>}
              <Button type="submit" value="decline" variant="outline" disabled={action.busy}
                onClick={(e) => { if (!window.confirm('Decline this assignment and discard its draft?')) e.preventDefault() }}>Decline assignment</Button>
            </>}
          </div>
        </form>}
      <Notice state={action} />
    </div>
  </div>
}

function Evidence({ data }: { data: Record<string, unknown> }) {
  const entries = Object.entries(data).filter(([, v]) => typeof v === 'string' || Array.isArray(v) && v.every((x) => typeof x === 'string'))
  return <details open className="my-4 rounded-control border border-ochre p-3">
    <summary className="min-h-11 cursor-pointer font-semibold">Original AI evidence</summary>
    {entries.map(([key, result]) => <p key={key} className="my-1 break-words text-sm"><strong>{label(key)}.</strong> {Array.isArray(result) ? result.join(' · ') : String(result)}</p>)}
    {Object.keys(data).length !== entries.length && <details className="mt-2">
      <summary className="min-h-11 cursor-pointer text-sm">Structured visual observations</summary>
      <pre className="max-h-72 overflow-auto whitespace-pre-wrap break-all text-xs">{JSON.stringify(Object.fromEntries(Object.entries(data).filter(([key]) => !entries.some(([k]) => k === key))), null, 2)}</pre>
    </details>}
  </details>
}

export function ReviewWorkspace({ id, ws }: { id: string; ws: Workspace }) {
  const [mode, setMode] = useState('independent')
  const query = useApi<ReviewDetail>(api + '/reviews/' + id + '?mode=' + mode)
  const action = useAction(query.reload)
  const item = query.data
  if (!item) return <Loading error={query.error} reload={query.reload} />
  return <Section title={label(item.art) + ' · ' + label(item.kind) + ' review'}>
    <p className="mb-3 text-sm text-muted">{label(item.status)}{item.independent && ' · Practitioner reviewed'}</p>
    {item.is_learner ? <div className="grid gap-4 sm:grid-cols-2">
      <div>
        {item.image && <img src={item.image} alt="Your submitted practice artwork" className="max-h-80 max-w-full rounded-control" />}
        {item.lesson && <Link to={'/learn/' + item.lesson} className="my-2 inline-block text-sm underline">Open related practice</Link>}
        {item.coach_reply && <p className="whitespace-pre-wrap">{item.coach_reply.response}</p>}
        {item.ai_evidence && <Evidence data={item.ai_evidence} />}
      </div>
      <div>
        {item.independent ? <><h3 className="mb-2 font-semibold">Practitioner feedback</h3><Feedback response={item.independent.response} /></> :
          <p className="text-muted">Your assigned practitioner has yet to submit feedback.</p>}
        {item.audit && <><h3 className="mb-2 mt-4 font-semibold">Practitioner audit of AI feedback</h3><Feedback response={item.audit.response} audit /></>}
        {item.status === 'revision_requested' && <form className="mt-3 grid gap-3" onSubmit={(event) => {
          event.preventDefault()
          const data = new FormData(event.currentTarget)
          void action.run(() => post('/reviews/' + id + '/context', { text: value(data, 'text') }))
        }}><p className="text-sm">{item.context}</p><Text title="Your clarification" name="text" required /><Button type="submit" disabled={action.busy}>Send clarification</Button></form>}
      </div>
    </div> : <>
      {item.can_audit && <div className="mb-4 flex flex-wrap gap-2">
        <Button variant="outline" disabled={mode === 'independent'} onClick={() => setMode('independent')}>Independent assessment</Button>
        <Button variant="outline" disabled={mode === 'audit' || action.busy} onClick={() => void action.run(async () => {
          await post('/reviews/' + id + '/audit')
          setMode('audit')
        }, 'AI audit opened.')}>Open AI-feedback audit</Button>
      </div>}
      <ReviewForm key={item.id + mode + item.version} ws={ws} item={item} mode={mode} reload={query.reload} />
      {!!item.history?.length && <details className="mt-5"><summary className="min-h-11 cursor-pointer font-semibold">Revision history</summary>
        {item.history.map((version) => <details key={version.version} className="ml-3">
          <summary className="min-h-11 cursor-pointer text-sm">Version {version.version} · {label(version.mode)} · {version.submitted ? 'Submitted' : 'Draft'}</summary>
          <Feedback response={version.response} audit={version.mode === 'audit'} />
        </details>)}</details>}
    </>}
    <Notice state={action} />
  </Section>
}
