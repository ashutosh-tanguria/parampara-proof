import { Link, useParams, useSearchParams } from 'react-router-dom'
import { RequireLogin } from '../components/ui/extras'
import { useAuth } from '../lib/auth'
import { useApi, usePageTitle } from '../lib/hooks'
import Coordinator from './research/Coordinator'
import Learner from './research/Learner'
import { Practitioner, ReviewWorkspace } from './research/Practitioner'
import { api, Loading, type Workspace } from './research/shared'

function Research() {
  const data = useApi<Workspace>(api + '/workspace')
  const [params] = useSearchParams()
  const { id } = useParams()
  const tab = params.get('view') ?? 'learner'
  const ws = data.data
  return <div className="container-page max-w-6xl py-8 sm:py-12">
    <header className="mb-6">
      <p className="eyebrow">Parampara Proof</p>
      <h1 className="mt-2 font-display text-4xl font-semibold text-forest sm:text-5xl">Research &amp; practitioner review</h1>
      {ws?.demo && <p role="status" className="mt-3 w-fit rounded-control border border-terracotta-dark px-3 py-2 text-sm font-semibold text-terracotta-dark">
        Synthetic demonstration environment
      </p>}
    </header>
    {!ws ? <Loading error={data.error} reload={data.reload} /> : <>
      <nav aria-label="Research workspaces" className="mb-5 flex flex-wrap gap-2">
        {([['learner', 'Learner workspace'], ['practitioner', 'Practitioner portal'], ...(ws.coordinator ? [['coordinator', 'Coordinator workspace']] : [])]).map(([key, title]) =>
          <Link className={`inline-flex min-h-11 items-center rounded-control border border-forest px-4 py-2 text-sm font-semibold ${!id && tab === key ? 'bg-forest text-white' : 'text-forest hover:bg-parchment-200'}`}
            key={key} to={'/research?view=' + key} aria-current={!id && tab === key ? 'page' : undefined}>{title}</Link>)}
      </nav>
      {id ? <ReviewWorkspace key={id} id={id} ws={ws} /> : tab === 'coordinator' && ws.coordinator ? <Coordinator ws={ws} /> :
        tab === 'practitioner' ? <Practitioner ws={ws} reload={data.reload} /> : <Learner ws={ws} reload={data.reload} />}
    </>}
  </div>
}

export default function ResearchPage() {
  usePageTitle('Research & practitioner review')
  const { user } = useAuth()
  return <RequireLogin what="open the private research workspace">{user && <Research key={user.id} />}</RequireLogin>
}
