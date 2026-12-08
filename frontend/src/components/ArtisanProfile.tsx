import { Link } from 'react-router-dom'
import { useApi } from '../lib/hooks'
import { languages, panel } from '../lib/product'
import { ReportContent } from './ReportContent'

type Profile = { status: string; language: keyof typeof languages; specialties: string[]; background: string; teaching: string; portfolio_url: string }

export function ArtisanProfile({ id }: { id: number }) {
  const { data } = useApi<Profile>(`/api/studio/artisans/${id}`)
  return <section className={panel + ' mt-4'}>
    {data ? <>
      <h2 className="font-semibold">Platform-approved artisan profile</h2>
      <p className="capitalize">{data.specialties.join(', ')} · {languages[data.language]}</p>
      <p className="mt-2 whitespace-pre-line break-words">{data.background}</p>
      {data.teaching && <p className="mt-2 whitespace-pre-line break-words">{data.teaching}</p>}
      {data.portfolio_url && <a href={data.portfolio_url} rel="noreferrer" className="inline-flex min-h-11 items-center underline">Open artisan portfolio</a>}
      <Link className="ml-3 inline-flex min-h-11 items-center underline" to={`/workshops?artisan=${id}`}>View teaching sessions</Link>
    </> : <p>Platform review is unavailable for this profile.</p>}
    <ReportContent resource="artisan" id={id} />
  </section>
}
