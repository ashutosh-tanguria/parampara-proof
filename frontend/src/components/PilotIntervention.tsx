import type { ReactNode } from 'react'
import { useAuth } from '../lib/auth'
import { useApi } from '../lib/hooks'
import { EmptyState, LinkButton, Skeleton } from './ui/basic'

export function usePilotIntervention() {
  const { user, loading } = useAuth()
  const status = useApi<{ tutorial_only: boolean }>(user ? '/api/research/intervention?account=' + user.id : null)
  return { busy: loading || status.loading, tutorial: !!status.data?.tutorial_only }
}

export function PilotIntervention({ children }: { children: ReactNode }) {
  const { busy, tutorial } = usePilotIntervention()
  if (busy) return <div className="container-page py-8"><Skeleton className="h-32" /></div>
  if (tutorial) return <div className="container-page py-8"><EmptyState as="h1"
    title="Tutorial-only pilot activity" text="Open your research workspace to continue the assigned lesson and guided practice."
    action={<LinkButton to="/research">Open my research workspace</LinkButton>} /></div>
  return <>{children}</>
}
