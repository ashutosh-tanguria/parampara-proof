import { useState } from 'react'
import { Button } from '../../components/ui/basic'
import { apiFetch } from '../../lib/api'
import { useApi } from '../../lib/hooks'
import { jsonInit } from '../../lib/upload'
import { KnowledgeText, Queue } from './Practitioner'
import { api, Check, Choice, Field, field, label, Loading, Notice, Pager, post, Section, Text, useAction, value, values,
  type Artwork, type Document, type Profile, type QueueItem, type Revision, type Study, type Workspace } from './shared'

interface Applicant { code: string; status: string; profile: Profile; traditions: string[] }
interface Participant { code: string; stage: string; arm: string | null; consented: boolean; experience: string }
interface Analytics {
  synthetic: boolean
  learners: number
  approved_practitioners: number
  coach: Record<string, number>
  coach_errors: Record<string, number>
  coach_usefulness: Record<string, number>
  awaiting_moderation: number
  features: Record<string, { n: number; agreement: number | null; kappa: number | null; disagreements: number; statuses: Record<string, number>; ai_binary: Record<string, number> }>
  limitation: string
  feature_window_capped: boolean
  coach_window_capped: boolean
}
interface StudyAnalytics {
  progress: Record<string, number>
  pending_reviews: number
  groups: Record<string, { n: number; criteria: Record<string, Record<string, { n: number; median: number | null; missing: number }>> }>
  missing_assessments: Record<string, number>
  questionnaire: Record<string, Record<string, number>>
  limitation: string
}
interface ExportItem { id: string; at: string; purpose: string; images: number; annotations: number; checksum: string; revoked_at: string | null }
interface AuditEvent { id: number; at: string; kind: string; subject: string; details: Record<string, unknown> }

function Applications({ reloadStaff }: { reloadStaff: () => void }) {
  const [page, setPage] = useState(1)
  const records = useApi<Applicant[]>(api + '/staff/practitioners?page=' + page)
  const action = useAction(() => { records.reload(); reloadStaff() })
  return <Section title="Practitioner applications">
    {!records.data ? <Loading error={records.error} reload={records.reload} /> :
      records.data.length ? <div className="divide-y divide-ochre">
        {records.data.map((a) => <details key={a.code} className="py-2">
          <summary className="min-h-11 cursor-pointer font-semibold">{a.profile.name ?? 'Withdrawn applicant'} · {label(a.status)}</summary>
          <p className="mb-2 break-all font-mono text-xs">{a.code}</p>
          <p className="whitespace-pre-wrap break-words text-sm">{a.profile.experience}</p>
          <p className="my-2 whitespace-pre-wrap break-words text-sm">{a.profile.biography}</p>
          {!!a.profile.languages?.length && <p className="text-sm">Languages {a.profile.languages.join(', ')} · {a.profile.availability}</p>}
          {a.profile.portfolio && <a href={a.profile.portfolio} target="_blank" rel="noreferrer" className="text-sm underline">Applicant portfolio</a>}
          {!['rejected', 'withdrawn'].includes(a.status) && <form className="mt-4 grid max-w-xl gap-3" onSubmit={(event) => {
            event.preventDefault()
            const data = new FormData(event.currentTarget)
            void action.run(() => post('/staff/practitioners/' + a.code, {
              status: value(data, 'status'), traditions: values(data, 'traditions'), notes: value(data, 'notes'),
            }), 'Verification decision recorded.')
          }}>
            <Choice name="status" title="Verification decision" values={a.status === 'approved' ? ['approved', 'suspended'] :
              a.status === 'pending' ? ['under_review', 'approved', 'rejected'] : ['approved', 'rejected']} />
            <fieldset><legend className="font-semibold">Approved specializations</legend>
              {a.profile.traditions?.map((art) => <label key={art} className="flex min-h-11 items-center gap-2 text-sm">
                <input name="traditions" type="checkbox" value={art} defaultChecked={a.traditions.includes(art)} className="size-4 accent-forest" />{label(art)}</label>)}
            </fieldset>
            <Text title="Internal verification evidence and notes" name="notes" max={1800} multiline required />
            <div><Button type="submit" disabled={action.busy}>Record verification</Button></div>
          </form>}
        </details>)}
      </div> : <p className="text-muted">No practitioner applications received.</p>}
    {records.data && <Pager page={page} count={records.data.length} change={setPage} />}
    <Notice state={action} />
  </Section>
}

function Disagreement({ id }: { id: string }) {
  const path = '/staff/reviews/' + id + '/agreement'
  const query = useApi<{ reviews: number; ratings: Record<string, Record<string, number>>; history: { feature: string; disposition: string; notes: string; at: string }[] }>(api + path)
  const action = useAction(query.reload)
  if (!query.data) return <Loading error={query.error} reload={query.reload} />
  const data = query.data
  const differences = Object.entries(data.ratings).filter(([, ratings]) => Object.keys(ratings).length > 1)
  return <div className="mt-5 rounded-control border border-ochre p-4">
    <h3 className="font-semibold">Independent annotation agreement</h3>
    <p className="mb-2 text-sm text-muted">{data.reviews} submitted reviews</p>
    {differences.length ? <>
      {differences.map(([key, ratings]) => <p key={key} className="text-sm">{label(key)} · {Object.entries(ratings).map(([state, count]) => label(state) + ' ' + count).join(', ')}</p>)}
      <form className="mt-4 grid max-w-xl gap-3" onSubmit={(event) => {
        event.preventDefault()
        const form = new FormData(event.currentTarget)
        void action.run(() => post(path, { feature: value(form, 'feature'), disposition: value(form, 'disposition'), notes: value(form, 'notes') }), 'Disposition recorded.')
      }}>
        <Choice title="Feature with different observations" name="feature" values={differences.map(([key]) => key)} />
        <Choice title="Disposition" name="disposition" values={['unresolved', 'additional_review_requested', 'variation_retained', 'adjudicated']} />
        <Text title="Independent rationale" name="notes" max={1800} required multiline />
        <div><Button type="submit" disabled={action.busy}>Record disposition</Button></div>
      </form>
    </> : <p className="text-sm text-muted">No differing observations have been recorded here.</p>}
    {data.history.map((item, i) => <p key={i} className="mt-2 break-words text-sm"><strong>{label(item.feature)} · {label(item.disposition)}.</strong> {item.notes}</p>)}
    <Notice state={action} />
  </div>
}

function ReviewDesk({ staffRevision }: { staffRevision: number }) {
  const [revision, setRevision] = useState(0)
  const [review, setReview] = useState('')
  const [proposal, setProposal] = useState('')
  const queue = useApi<QueueItem[]>(api + '/queue?view=coordinator&refresh=' + revision)
  const people = useApi<Applicant[]>(api + '/staff/practitioners?refresh=' + staffRevision)
  const detail = useApi<{ document: Document; proposal: Revision }>(proposal ? api + '/staff/knowledge/' + proposal : null)
  const action = useAction(() => { setRevision((n) => n + 1); setProposal('') })
  const item = queue.data?.find((r) => r.id === review)
  const assignable = queue.data?.filter((r) => r.status === 'requested' || r.kind === 'artwork' &&
    ['assigned', 'in_progress', 'completed', 'revision_requested'].includes(r.status)) ?? []
  const knowledge = queue.data?.filter((r) => r.kind === 'knowledge' && r.status === 'submitted') ?? []
  return <>
    <Section title="Review scheduling">
      <Queue view="coordinator" refresh={revision} />
      <form className="mt-4 grid max-w-xl gap-3" onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        void action.run(() => post('/staff/reviews/' + value(data, 'review_code') + '/assign', {
          practitioner: value(data, 'practitioner'), priority: Number(value(data, 'priority')),
        }), 'Reviewer assigned.')
      }}>
        <Field title="Recent review"><select className={field} value={review} onChange={(e) => setReview(e.target.value)}>
          <option value="">Choose a recent review</option>
          {assignable.map((r) => <option key={r.id} value={r.id}>{label(r.art)} · {label(r.kind)} · {label(r.status)} · {r.id.slice(-7)}</option>)}
        </select></Field>
        <div key={review}><Text name="review_code" title="Review code" value={review} required /></div>
        <Field title="Approved specialist"><select className={field} name="practitioner" required>
          <option value="">Choose a practitioner</option>
          {people.data?.filter((a) => a.status === 'approved' && (!item || a.traditions.includes(item.art)) && item?.reviewer !== a.code)
            .map((a) => <option key={a.code} value={a.code}>{a.profile.name} · {a.traditions.map(label).join(', ')}</option>)}
        </select></Field>
        <Choice title="Priority" name="priority" values={{ '0': 'Routine', '1': 'Soon', '2': 'Urgent' }} value="0" />
        <div><Button type="submit" disabled={action.busy}>Assign specialist</Button></div>
      </form>
      {item?.kind === 'artwork' && <Disagreement key={item.id} id={item.id} />}
    </Section>
    <Section title="Knowledge moderation">
      <Field title="Submitted proposal"><select value={proposal} onChange={(e) => setProposal(e.target.value)} className={field}>
        <option value="">Choose a submitted knowledge review</option>
        {knowledge.map((r) => <option key={r.id} value={r.id}>{label(r.art)} · {r.target}</option>)}
      </select></Field>
      {proposal && (!detail.data ? <Loading error={detail.error} reload={detail.reload} /> : <div className="mt-4">
        <KnowledgeText doc={detail.data.document} />
        <p className="my-2 text-sm font-semibold">{label(detail.data.proposal.response.knowledge_status ?? '')}</p>
        <p className="mb-3 whitespace-pre-wrap break-words">{detail.data.proposal.response.correction}</p>
        {detail.data.proposal.response.reference && <a className="text-sm underline" href={detail.data.proposal.response.reference} rel="noreferrer" target="_blank">Suggested reference</a>}
        <form className="mt-3 grid max-w-xl gap-3" onSubmit={(event) => {
          event.preventDefault()
          const data = new FormData(event.currentTarget)
          const submit = (event.nativeEvent as SubmitEvent).submitter as HTMLButtonElement
          void action.run(() => post('/staff/knowledge/' + proposal + '/moderate', { approve: submit.value === 'publish', notes: value(data, 'notes') }),
            submit.value === 'publish' ? 'Knowledge version published.' : 'Proposal returned.')
        }}>
          <Text title="Moderation rationale" name="notes" max={1800} multiline required />
          <div className="flex flex-wrap gap-2"><Button type="submit" value="publish" disabled={action.busy}>Publish reviewed version</Button>
            <Button type="submit" value="return" variant="outline" disabled={action.busy}>Return proposal</Button></div>
        </form>
      </div>)}
      <Notice state={action} />
    </Section>
  </>
}

function Metrics({ values }: { values: Record<string, number> }) {
  return <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
    {Object.entries(values).map(([key, n]) => <div key={key} className="rounded-control border border-ochre bg-white/60 p-3">
      <dt className="text-sm text-muted">{label(key)}</dt><dd className="font-display text-3xl font-semibold text-forest">{n}</dd>
    </div>)}
  </dl>
}

function AnalyticsDashboard() {
  const query = useApi<Analytics>(api + '/staff/analytics')
  if (!query.data) return <Section title="Evidence dashboard"><Loading error={query.error} reload={query.reload} /></Section>
  const d = query.data
  return <Section title="Evidence dashboard">
    <Metrics values={{ learners: d.learners, approved_practitioners: d.approved_practitioners, coach_reviews: d.coach.reviewed,
      awaiting_moderation: d.awaiting_moderation }} />
    {!d.learners && <p className="mt-4 text-muted">{d.synthetic ? 'No synthetic participants enrolled.' : 'No real participants enrolled.'}</p>}
    <h3 className="mb-3 mt-5 font-semibold">Art Coach reviews</h3><Metrics values={d.coach} />
    <p className="mt-2 text-sm text-muted">{Object.entries(d.coach_errors).map(([key, count]) => label(key) + ' ' + count).join(' · ') || 'No assessed error categories.'}</p>
    {!!Object.keys(d.coach_usefulness).length && <p className="text-sm">Educational usefulness · {Object.entries(d.coach_usefulness).map(([key, count]) => label(key) + ' ' + count).join(' · ')}</p>}
    <h3 className="mb-2 mt-5 font-semibold">Feature agreement</h3>
    {!Object.keys(d.features).length ? <p className="text-muted">Insufficient evidence. No eligible feature observations.</p> :
      <div className="overflow-auto"><table className="min-w-full text-left text-sm">
        <thead><tr>{['Feature', 'Labels', 'Two-reviewer pairs', 'Agreement', 'Kappa', 'Disagreements', 'AI comparison'].map((key) => <th className="p-2" key={key} scope="col">{key}</th>)}</tr></thead>
        <tbody>{Object.entries(d.features).map(([key, item]) => <tr key={key} className="border-t border-ochre">
          <th scope="row" className="p-2">{label(key.replace('/', ' · '))}</th>
          <td className="p-2">{Object.entries(item.statuses).map(([k, n]) => label(k) + ' ' + n).join(', ')}</td>
          <td className="p-2">{item.n}</td><td className="p-2">{item.agreement === null ? '—' : Math.round(item.agreement * 100) + '%'}</td>
          <td className="p-2">{item.kappa?.toFixed(2) ?? '—'}</td><td className="p-2">{item.disagreements}</td>
          <td className="p-2">{Object.entries(item.ai_binary).map(([k, n]) => label(k) + ' ' + n).join(', ') || 'Insufficient evidence'}</td>
        </tr>)}</tbody>
      </table></div>}
    <p className="mt-3 text-sm text-muted">{d.limitation} {(d.feature_window_capped || d.coach_window_capped) && 'The reporting window was capped.'}</p>
  </Section>
}

function StudyDetail({ study, refresh }: { study: Study; refresh: () => void }) {
  const [page, setPage] = useState(1)
  const path = '/staff/studies/' + study.id
  const participants = useApi<Participant[]>(api + path + '/participants?page=' + page)
  const analytics = useApi<StudyAnalytics>(api + path + '/analytics')
  const action = useAction(() => { participants.reload(); analytics.reload(); refresh() })
  const d = analytics.data
  return <div className="space-y-4">
    <h3 className="font-display text-xl font-semibold">{study.title}</h3>
    <p>{study.objective} · Protocol {study.protocol_version} · {label(study.status)}</p>
    {study.status !== 'closed' && <Button variant="outline" disabled={action.busy} onClick={() => {
      const status = study.status === 'draft' ? 'open' : 'closed'
      if (window.confirm(status === 'open' ? 'Open recruitment with this frozen protocol?' : 'Close this study to further enrollment?')) {
        void action.run(() => apiFetch(api + path + '/status?status=' + status, jsonInit('PATCH', {})), 'Study ' + status + '.')
      }
    }}>{study.status === 'draft' ? 'Open enrollment' : 'Close study'}</Button>}
    {!d ? <Loading error={analytics.error} reload={analytics.reload} /> : <>
      <Metrics values={d.progress} />
      <p className="text-sm">{d.pending_reviews} pending reviews · Missing artwork records {d.missing_assessments.baseline} baseline / {d.missing_assessments.followup} follow-up.</p>
      <ul className="space-y-2" aria-label="Pilot progress">{['baseline', 'followup', 'completed'].map((key) => <li key={key} className="flex max-w-xl items-center gap-3 text-sm">
        <span className="w-24 shrink-0">{label(key)}</span><progress className="w-full accent-forest" aria-label={label(key)} value={d.progress[key]} max={Math.max(d.progress.enrolled, 1)} />
      </li>)}</ul>
      <div className="overflow-auto"><table className="min-w-full text-left text-sm">
        <thead><tr>{['Group and criterion', 'Valid baseline', 'Valid follow-up', 'Paired change'].map((k) => <th scope="col" key={k} className="p-2">{k}</th>)}</tr></thead>
        <tbody>{Object.entries(d.groups).flatMap(([arm, group]) => Object.entries(group.criteria).map(([key, result]) =>
          <tr key={arm + key} className="border-t border-ochre"><th scope="row" className="p-2">{label(arm)} · {label(key)} (n={group.n})</th>
            {['baseline', 'followup', 'change'].map((phase) => <td key={phase} className="p-2">n={result[phase].n} · median {result[phase].median ?? '—'} · missing {result[phase].missing}</td>)}</tr>))}
        </tbody>
      </table></div>
      <p className="text-sm text-muted">{d.limitation}</p>
      {!!Object.keys(d.questionnaire).length && <details><summary className="min-h-11 cursor-pointer">Optional questionnaire counts</summary>
        {Object.entries(d.questionnaire).map(([key, counts]) => <p className="text-sm" key={key}>{label(key)} · {Object.entries(counts).map(([k, n]) => label(k) + ' ' + n).join(', ')}</p>)}</details>}
    </>}
    <h4 className="font-semibold">Participant assignments</h4>
    {!participants.data ? <Loading error={participants.error} reload={participants.reload} /> :
      participants.data.length ? <ul className="divide-y divide-ochre">{participants.data.map((person) => <li key={person.code} className="py-3">
        <p className="break-all font-mono text-xs">{person.code}</p>
        <p className="mb-2 text-sm">{label(person.stage)} · {person.consented ? 'Active consent' : 'Consent inactive'} {person.arm && ' · ' + label(person.arm)}</p>
        {!person.arm && person.consented && <form className="flex flex-wrap items-end gap-3" onSubmit={(event) => {
          event.preventDefault()
          const data = new FormData(event.currentTarget)
          void action.run(() => post(path + '/participants/' + person.code + '/assignment', { arm: value(data, 'arm') || null }), 'Participant assigned.')
        }}>
          {study.assignment === 'manual' && <Choice name="arm" title="Study group" values={['tutorial_only', 'ai_assisted']} />}
          <Button type="submit" disabled={action.busy}>Assign participant</Button>
        </form>}
      </li>)}</ul> : <p className="text-muted">No participants enrolled in this pilot.</p>}
    {participants.data && <Pager page={page} count={participants.data.length} change={setPage} />}
    <Notice state={action} />
  </div>
}

function StudyDesk({ ws }: { ws: Workspace }) {
  const query = useApi<Study[]>(api + '/staff/studies')
  const lessons = useApi<{ lessons: { id: string; title: string }[] }>('/api/lessons')
  const [selected, setSelected] = useState('')
  const action = useAction(query.reload)
  const study = query.data?.find((s) => s.id === selected)
  return <Section title="Educational pilot management">
    <details className="mb-5 rounded-control border border-ochre p-4"><summary className="min-h-11 cursor-pointer font-semibold">Create a study protocol</summary>
      <form className="grid max-w-2xl gap-3" onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        const rubric = Object.fromEntries(value(data, 'rubric').split('\n').filter(Boolean).map((line) => {
          const i = line.indexOf('=')
          return [line.slice(0, i).trim(), line.slice(i + 1).trim()]
        }))
        const survey = Object.fromEntries(value(data, 'survey').split('\n').filter(Boolean).map((line) => {
          const i = line.indexOf('=')
          return [line.slice(0, i).trim(), line.slice(i + 1).trim()]
        }))
        void action.run(async () => {
          const created = await post<{ id: string }>('/staff/studies', { title: value(data, 'title'), lesson: value(data, 'lesson'),
            protocol_version: value(data, 'protocol'), objective: value(data, 'objective'), primary: value(data, 'primary'),
            rubric, assignment: value(data, 'assignment'), stratify: data.has('stratify'), synthetic: ws.demo,
            ...(Object.keys(survey).length ? { survey } : {}) })
          setSelected(created.id)
        }, 'Study protocol created.')
      }}>
        <Text title="Study title" name="title" required />
        <Choice title="Existing lesson" name="lesson" values={Object.fromEntries((lessons.data?.lessons ?? []).map((l) => [l.id, l.title]))} />
        <Text title="Protocol version" name="protocol" value="1.0" required />
        <Text title="Exercise objective" name="objective" required />
        <Text title="Primary criterion key" name="primary" value="technique" required />
        <Text title="Rubric, one criterion per line as key=description" name="rubric" max={3000} multiline required />
        <Text title="Survey overrides, one per line as key=question (optional)" name="survey" max={2500} multiline />
        <Choice title="Allocation method" name="assignment" values={['randomized', 'manual']} value="randomized" />
        <Check name="stratify">Use self-reported experience in the randomized allocation seed.</Check>
        <div><Button type="submit" disabled={action.busy}>Create study</Button></div>
      </form>
    </details>
    <Notice state={action} />
    {!query.data ? <Loading error={query.error} reload={query.reload} /> : <Field title="Study">
      <select value={selected} onChange={(e) => setSelected(e.target.value)} className={field}><option value="">Choose a study</option>
        {query.data.map((s) => <option key={s.id} value={s.id}>{s.title} · {label(s.status)}</option>)}</select>
    </Field>}
    {study && <div className="mt-4"><StudyDetail key={study.id} study={study} refresh={query.reload} /></div>}
  </Section>
}

function DatasetDesk() {
  const [purpose, setPurpose] = useState('dataset')
  const [page, setPage] = useState(1)
  const [historyPage, setHistoryPage] = useState(1)
  const [affected, setAffected] = useState('')
  const candidates = useApi<Artwork[]>(api + '/staff/exports/eligible?purpose=' + purpose + '&page=' + page)
  const history = useApi<ExportItem[]>(api + '/staff/exports?page=' + historyPage)
  const withdrawal = useApi<{ affected_artworks: string[] }>(affected ? api + '/staff/exports/' + affected + '/withdrawals' : null)
  const status = useAction(history.reload)
  return <Section title="Consent-aware dataset export">
    <p className="mb-3 max-w-3xl text-sm text-muted">Review each image for identifying details before export. Only rights-attested artwork with current permission and submitted annotations can enter an archive.</p>
    <Field title="Export purpose"><select className={field} value={purpose} onChange={(e) => { setPurpose(e.target.value); setPage(1) }}>
      <option value="dataset">Educational research dataset</option><option value="model_development">Future model development</option>
    </select></Field>
    <form key={purpose + page} className="mt-4 grid gap-3" onSubmit={(event) => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      void status.run(async () => {
        const result = await fetch(api + '/staff/exports', jsonInit('POST', {
          purpose, artworks: values(data, 'artworks'), privacy_checked: data.has('privacy'),
        }))
        if (!result.ok) {
          const detail = await result.json() as { error?: { message: string } }
          throw new Error(detail.error?.message ?? 'The archive could not be generated.')
        }
        const url = URL.createObjectURL(await result.blob())
        const link = document.createElement('a')
        link.href = url
        link.download = result.headers.get('content-disposition')?.match(/filename="([^"]+)"/)?.[1] ?? 'parampara-research.zip'
        link.click()
        window.setTimeout(() => URL.revokeObjectURL(url), 1000)
      }, 'Dataset archive downloaded.')
    }}>
      {!candidates.data ? <Loading error={candidates.error} reload={candidates.reload} /> :
        candidates.data.length ? <div className="grid gap-4 sm:grid-cols-3">
          {candidates.data.map((a) => <div key={a.id} className="rounded-control border border-ochre p-3">
            <a href={api + '/staff/exports/eligible/' + a.id + '/image'} target="_blank" rel="noreferrer">
              <img loading="lazy" src={api + '/staff/exports/eligible/' + a.id + '/image'} alt={label(a.art) + ' artwork preview'} className="max-h-40 rounded-control object-contain" />
            </a>
            <Check name="artworks" value={a.id}>{label(a.art)} · {a.lesson} · {label(a.domain)}</Check>
          </div>)}
        </div> : <p className="text-sm text-muted">No artwork on this page meets the selected export requirements. You can download the schema template.</p>}
      {candidates.data && <Pager page={page} count={candidates.data.length} change={setPage} />}
      {!!candidates.data?.length && <Check name="privacy">I inspected the selected images for any identifying details.</Check>}
      <div><Button type="submit" disabled={status.busy}>{candidates.data?.length ? 'Download archive' : 'Download schema template'}</Button></div>
    </form>
    <Notice state={status} />
    <h3 className="mb-2 mt-5 font-semibold">Export history</h3>
    {!history.data ? <Loading error={history.error} reload={history.reload} /> :
      history.data.length ? <ul className="divide-y divide-ochre">{history.data.map((item) => <li key={item.id} className="py-3 text-sm">
        <p className="break-all font-semibold">{item.id}</p><p>{label(item.purpose)} · {item.images} images · {item.annotations} annotations</p>
        <p className="break-all font-mono text-xs">SHA-256 {item.checksum}</p>
        {item.revoked_at && <Button variant="ghost" onClick={() => setAffected(item.id)}>Show affected images</Button>}
        {item.id === affected && (withdrawal.data ? <p className="break-all">Affected {withdrawal.data.affected_artworks.join(', ')}</p> :
          <Loading error={withdrawal.error} reload={withdrawal.reload} />)}
      </li>)}</ul> : <p className="text-sm text-muted">No archives have been generated.</p>}
    {history.data && <Pager page={historyPage} count={history.data.length} change={setHistoryPage} />}
  </Section>
}

function Audit() {
  const [page, setPage] = useState(1)
  const query = useApi<AuditEvent[]>(api + '/staff/audit?page=' + page)
  return <Section title="Internal audit history">
    {!query.data ? <Loading error={query.error} reload={query.reload} /> : <>
      {query.data.length ? <ul className="divide-y divide-ochre">{query.data.map((item) => <li key={item.id}><details className="py-2">
        <summary className="min-h-11 cursor-pointer text-sm">{label(item.kind)} · {item.at}</summary>
        <p className="break-all text-xs">{item.subject}</p><pre className="whitespace-pre-wrap break-all text-xs">{JSON.stringify(item.details, null, 2)}</pre>
      </details></li>)}</ul> : <p className="text-sm text-muted">No audit events recorded.</p>}
      <Pager page={page} count={query.data.length} change={setPage} />
    </>}
  </Section>
}

export default function Coordinator({ ws }: { ws: Workspace }) {
  const [tab, setTab] = useState('dashboard')
  const [revision, setRevision] = useState(0)
  return <>
    <nav aria-label="Coordinator sections" className="mb-3 flex flex-wrap gap-2">
      {['dashboard', 'studies', 'practitioners', 'reviews', 'exports', 'audit'].map((key) =>
        <Button key={key} variant={tab === key ? 'dark' : 'outline'} aria-pressed={tab === key} onClick={() => setTab(key)}>{label(key)}</Button>)}
    </nav>
    {tab === 'dashboard' && <>
      {ws.semantic_index === 'stale' && <p role="status" className="mb-3 text-sm text-muted">
        Semantic search is stale after a knowledge publication. The Coach is using the refreshed keyword index.
      </p>}
      <AnalyticsDashboard />
    </>}
    {tab === 'studies' && <StudyDesk ws={ws} />}
    {tab === 'practitioners' && <Applications reloadStaff={() => setRevision((n) => n + 1)} />}
    {tab === 'reviews' && <ReviewDesk staffRevision={revision} />}
    {tab === 'exports' && <DatasetDesk />}
    {tab === 'audit' && <Audit />}
  </>
}
