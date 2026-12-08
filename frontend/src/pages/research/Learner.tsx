import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Button, LinkButton } from '../../components/ui/basic'
import { apiFetch } from '../../lib/api'
import { useApi } from '../../lib/hooks'
import { api, artForms, Check, Choice, Field, field, hasConsent, label, Loading, Notice, post, Section, Text, useAction, value,
  type Study, type Workspace } from './shared'
import { Queue } from './Practitioner'

interface Assessment { dimensions: [number, number] | null; artwork: string | null; phase: string; self_assessment: string; difficulties: string }
const scales = ['strongly_disagree', 'disagree', 'neutral', 'agree', 'strongly_agree', 'not_applicable']

export function ConsentSummary() {
  return <p className="max-w-3xl text-sm leading-relaxed text-forest">Research is voluntary. Use lessons, private analysis and the Art Coach without joining a study.
    Each permission applies to the item you select and expires within 180 days. Withdraw from this page to end future access.
    Existing downloaded datasets and irreversibly anonymized results cannot be reliably recalled. Current research notices are available in English.</p>
}

function Permissions({ ws, scope, purposes, reload }: { ws: Workspace; scope: string; purposes: string[]; reload: () => void }) {
  const action = useAction(reload)
  return <div className="space-y-2">
    {purposes.map((p) => {
      const granted = hasConsent(ws, p, scope)
      return <div key={p} className="flex flex-wrap items-center justify-between gap-2 py-1">
        <p className="max-w-xl text-sm"><strong>{label(p)}</strong>. {ws.purposes[p]}</p>
        <Button variant="outline" disabled={action.busy} onClick={() => void action.run(
          () => post('/consents', { purpose: p, scope, version: ws.consent_version, granted: !granted }),
          granted ? 'Permission withdrawn.' : 'Permission granted.')}>{granted ? 'Withdraw' : 'Grant'} {label(p).toLowerCase()} consent</Button>
      </div>
    })}
    <Notice state={action} />
  </div>
}

function AssessmentForm({ study, phase, ws, reload }: { study: Study; phase: string; ws: Workspace; reload: () => void }) {
  const action = useAction(reload)
  const [uploaded, setUploaded] = useState('')
  const surveyEnabled = phase === 'followup' && hasConsent(ws, 'usability', study.id)
  return <form className="grid gap-4" onSubmit={(event) => {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    void action.run(async () => {
      let id = uploaded
      if (!id) {
        const upload = new FormData()
        upload.set('image', data.get('image') as File)
        upload.set('rights', String(data.has('rights')))
        id = (await apiFetch<{ id: string }>(api + '/studies/' + study.id + '/artwork', { method: 'POST', body: upload })).id
        setUploaded(id)
      }
      const survey = Object.fromEntries(Object.keys(study.survey).filter((key) => surveyEnabled && value(data, key)).map((key) => [key, value(data, key)]))
      await post('/studies/' + study.id + '/assessments/' + phase, {
        artwork: id, self_assessment: value(data, 'self_assessment'), difficulties: value(data, 'difficulties'),
        survey, comments: surveyEnabled ? value(data, 'comments') : '',
      })
    }, label(phase) + ' assessment recorded.')
  }}>
    <h3 className="font-semibold">{label(phase)} assessment</h3>
    {uploaded ? <p>Artwork uploaded. Submit your responses to finish.</p> : <Field title="Practice artwork (JPEG, PNG or WebP)">
      <input name="image" type="file" accept="image/jpeg,image/png,image/webp" className={field} required />
    </Field>}
    <Check name="rights">I created this artwork, have the rights to authorize a research export and have removed identifying details. Export still requires separate permissions.</Check>
    <Text title="How did you approach the exercise?" name="self_assessment" max={1800} required multiline />
    <Text title="Difficulties (optional)" name="difficulties" max={1800} multiline />
    {surveyEnabled && <fieldset className="grid gap-3"><legend className="font-semibold">Optional experience questionnaire</legend>
      {Object.entries(study.survey).map(([key, question]) => <Choice key={key} title={question} name={key} values={scales} required={false} />)}
      <Text title="Additional comments (optional)" name="comments" max={1800} multiline />
    </fieldset>}
    <div><Button type="submit" disabled={action.busy}>Submit {phase} assessment</Button><Notice state={action} /></div>
  </form>
}

function Pilot({ study, ws, reload }: { study: Study; ws: Workspace; reload: () => void }) {
  const assessments = useApi<Assessment[]>(study.stage ? api + '/studies/' + study.id + '/assessments' : null)
  const action = useAction(() => { reload(); assessments.reload() })
  const path = '/studies/' + study.id
  const assessmentData = assessments.data ?? []
  return <article className="rounded-control border border-ochre bg-white/50 p-5">
    <h3 className="font-display text-xl font-semibold text-forest">{study.title}</h3>
    <p className="my-2 text-sm">{study.objective}</p>
    <p className="mb-2 text-sm">{label(study.art)} · {study.lesson_title}</p>
    <p className="mb-4 text-sm text-muted">Protocol {study.protocol_version} · {study.stage ? label(study.stage) : 'Open to eligible adults'}
      {study.arm && ' · ' + label(study.arm)}</p>
    {!study.stage && <form className="grid max-w-xl gap-2" onSubmit={(event) => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      void action.run(() => post(path + '/enroll', { adult: data.has('adult'), experience: value(data, 'experience'), consent: data.has('consent') }), 'Pilot consent recorded.')
    }}>
      <Choice title="Previous practice experience" name="experience" values={['none', 'some', 'regular']} />
      <Check name="adult" required>I confirm that I am at least 18 years old.</Check>
      <Check name="consent" required>I choose to join this pilot. {ws.purposes.pilot}</Check>
      <div><Button type="submit" disabled={action.busy}>Join pilot</Button></div>
    </form>}
    {study.stage === 'consented' && <p>A coordinator will assign your study group.</p>}
    {study.stage && !['withdrawn', 'completed'].includes(study.stage) && <div className="my-4">
      <Permissions ws={ws} scope={study.id} purposes={['usability']} reload={reload} />
    </div>}
    {study.stage === 'baseline_pending' && <AssessmentForm key="baseline" study={study} phase="baseline" ws={ws} reload={() => { reload(); assessments.reload() }} />}
    {study.stage === 'baseline_complete' && <div className="space-y-3">
      <p>Open the assigned lesson. Finish the lesson and mark the guided exercise practised after submitting your baseline.</p>
      <div className="flex flex-wrap gap-2"><LinkButton to={'/learn/' + study.lesson}>Open assigned lesson</LinkButton>
        <Button variant="outline" disabled={action.busy} onClick={() => void action.run(() => post(path + '/activity'), 'Learning activity recorded.')}>Record learning activity</Button></div>
    </div>}
    {study.stage === 'followup_pending' && <AssessmentForm key="followup" study={study} phase="followup" ws={ws} reload={() => { reload(); assessments.reload() }} />}
    {assessmentData.length > 0 && <div className="mt-5">
      <h4 className="mb-3 font-semibold">Practice comparison</h4>
      <div className="grid gap-4 sm:grid-cols-2">{[...assessmentData].sort((a, b) => a.phase.localeCompare(b.phase)).map((item) => <div key={item.phase} className="min-w-0">
        <p className="font-semibold">{label(item.phase)}</p>
        {item.artwork ? <img className="mt-2 max-h-64 rounded-control" loading="lazy" src={api + '/artworks/' + item.artwork + '/image'} alt={label(item.phase) + ' practice submission'} /> : <p>Artwork unavailable.</p>}
        {item.dimensions && <p className="mt-1 text-xs text-muted">{item.dimensions[0]} × {item.dimensions[1]} pixels</p>}
        <p className="mt-2 whitespace-pre-wrap break-words text-sm">{item.self_assessment}</p>
        {item.difficulties && <p className="text-sm text-muted">{item.difficulties}</p>}
      </div>)}</div>
      <ul className="mt-3 list-inside list-disc text-sm">{Object.values(study.rubric).map((criterion) => <li key={criterion}>{criterion}</li>)}</ul>
    </div>}
    {['followup_complete', 'review_pending'].includes(study.stage ?? '') && <div className="mt-4 flex flex-wrap gap-2">
      {study.stage === 'followup_complete' && <Button variant="outline" disabled={action.busy} onClick={() => void action.run(() => post(path + '/reviews'),
        'Independent assessment requests recorded.')}>Request both independent reviews</Button>}
      <Button disabled={action.busy} onClick={() => void action.run(() => post(path + '/finish'), 'Participation completed.')}>Finish participation</Button>
      <p className="w-full text-sm text-muted">Grant artwork review permission on each submission below before requesting independent reviews.</p>
    </div>}
    {study.stage && study.stage !== 'withdrawn' && <div className="mt-5">
      <Button variant="outline" disabled={action.busy} onClick={() => {
        if (window.confirm('Withdraw pilot consent and remove your pilot submissions and feedback?')) {
          void action.run(() => post('/consents', { purpose: 'pilot', scope: study.id, granted: false }), 'Pilot participation withdrawn.')
        }
      }}>Withdraw from pilot</Button>
    </div>}
    <Notice state={action} />
  </article>
}

export default function Learner({ ws, reload }: { ws: Workspace; reload: () => void }) {
  const [params] = useSearchParams()
  const studies = useApi<Study[]>(api + '/studies')
  const action = useAction(() => { reload(); studies.reload() })
  const analysis = params.get('analysis')
  const prefilledCoach = params.get('turn') && params.get('thread')
  return <>
    <Section title="Your research permissions">
      <ConsentSummary />
      <p className="mt-3 text-sm text-muted">Policy {ws.policy} · Consent version {ws.consent_version}
        {ws.participant && <span className="block break-all">Participant code {ws.participant}</span>}</p>
    </Section>
    {analysis && <Section title="Request practitioner feedback">
      <form className="grid max-w-xl gap-3" onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        void action.run(() => post('/artworks', { analysis_id: analysis, lesson: value(data, 'lesson'), objective: value(data, 'objective'),
          rights: data.has('rights'), agreed: data.has('agreed'), original_group: value(data, 'original_group') || null }), 'Private research copy saved. Choose sharing permissions on the artwork below.')
      }}>
        <Text title="Lesson ID" name="lesson" value={params.get('lesson') ?? ''} required />
        <Text title="What did you practise?" name="objective" required />
        {!!ws.artworks.length && <Choice title="Same artwork as an earlier photograph (optional)" name="original_group" required={false}
          values={Object.fromEntries(ws.artworks.map((a) => [a.id, a.objective]))} />}
        <Check name="rights">I own the rights to this artwork and have removed identifying details. Export still requires separate permissions.</Check>
        <Check name="agreed" required>Keep a private copy in the research workspace for up to 180 days. I can remove it here or delete the original analysis.</Check>
        <div><Button type="submit" disabled={action.busy}>Save private research copy</Button></div>
      </form>
    </Section>}
    {prefilledCoach && <Section title="Share a saved Art Coach reply">
      <form className="grid max-w-xl gap-3" onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        void action.run(() => post('/reviews/coach', { thread: params.get('thread'), turn: params.get('turn'), art: value(data, 'art'), agreed: data.has('agreed') }),
          'Saved reply submitted for review.')
      }}>
        <Choice title="Art tradition" name="art" values={artForms} value={params.get('art') ?? ''} />
        <Check name="agreed" required>{ws.purposes.coach_review}</Check>
        <div><Button type="submit" disabled={action.busy}>Share selected reply</Button></div>
      </form>
    </Section>}
    <Notice state={action} />
    <Section title="Educational pilots">
      {!studies.data ? <Loading error={studies.error} reload={studies.reload} /> :
        studies.data.length ? <div className="space-y-4">{studies.data.map((study) => <Pilot key={study.id} study={study} ws={ws} reload={() => { reload(); studies.reload() }} />)}</div> :
          <p className="text-muted">No pilot is currently open to you.</p>}
    </Section>
    <Section title="Private research artwork">
      {!ws.artworks.length && <p className="text-muted">When viewing a private analysis, choose “Request practitioner feedback” to keep a research copy.</p>}
      {ws.artworks.map((art) => <article key={art.id} className="mb-5 rounded-control border border-ochre p-4">
        <div className="grid gap-3 sm:grid-cols-[10rem_1fr]">
          <img src={api + '/artworks/' + art.id + '/image'} loading="lazy" alt={label(art.art) + ' practice artwork'} className="max-h-40 rounded-control object-contain" />
          <div><h3 className="font-semibold">{art.objective}</h3><Link className="text-sm underline" to={'/learn/' + art.lesson}>Open related lesson</Link>
            <p className="mt-1 text-sm text-muted">{label(art.domain)} · {art.rights ? 'Rights attested' : 'Private practice use'}</p></div>
        </div>
        <Permissions ws={ws} scope={art.id} purposes={['artwork_review', 'dataset', 'model_development', 'public_display']} reload={reload} />
        <div className="flex flex-wrap gap-2">
          <Button disabled={action.busy || !hasConsent(ws, 'artwork_review', art.id)} onClick={() => void action.run(
            () => post('/reviews/artwork', { artwork: art.id }), 'Practitioner feedback requested.')}>Request artwork review</Button>
          <Button variant="outline" disabled={action.busy} onClick={() => {
            if (window.confirm('Remove this private research copy and its reviews?')) void action.run(
              () => apiFetch(api + '/artworks/' + art.id, { method: 'DELETE' }), 'Research copy removed.')
          }}>Remove research copy</Button>
        </div>
      </article>)}
    </Section>
    <Section title="Your reviews">
      <Queue key={ws.consents.map((c) => c.scope).join(',') + action.success} view="learner" />
      {ws.consents.filter((c) => c.purpose === 'coach_review' && !c.withdrawn_at).map((c) => <Permissions
        key={c.scope} ws={ws} scope={c.scope} purposes={['coach_review']} reload={reload} />)}
    </Section>
  </>
}
