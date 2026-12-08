import type { ReactNode } from 'react'
import { ErrorState, LinkButton, Skeleton } from './ui/basic'
import type { ApiState } from '../lib/hooks'
import { useAuth } from '../lib/auth'
import { artLabel, arts, languages } from '../lib/product'

export function ProductPage({ title, children }: { title: string; children: ReactNode }) {
  return <div className="container-page space-y-6 py-9">
    <h1 className="border-b border-ochre pb-4 text-4xl font-semibold text-forest sm:text-5xl">{title}</h1>
    {children}
  </div>
}
export function ProductAccount({ children }: { children: ReactNode }) {
  const { loading, user } = useAuth()
  if (loading) return <Skeleton className="h-20" />
  if (!user) return <LinkButton to="/login">Log in to continue</LinkButton>
  return children
}
export function ProductData<T>({ result, children }: { result: ApiState<T>; children: (data: T) => ReactNode }) {
  if (result.error) return <ErrorState message={result.error.message} onRetry={result.reload} />
  if (result.data) return children(result.data)
  return <Skeleton className="h-24" />
}
export const Languages = () => Object.entries(languages).map(([code, name]) => <option key={code} value={code}>{name}</option>)
export const Arts = () => arts.map((art) => <option key={art} value={art}>{artLabel(art)}</option>)
export const DomainOptions = () => (
  <>
    <option value="">All domains</option>
    <option value="visual_arts">Traditional Visual Arts</option>
    <option value="dance">Classical Dance (Bharatanatyam)</option>
  </>
)
