import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Arts, DomainOptions, ProductData, ProductPage } from '../components/ProductUI'
import { useApi } from '../lib/hooks'
import { field, languages, panel } from '../lib/product'

type Artisan = {
  user_id: number
  language: keyof typeof languages
  specialties: string[]
  display_name: string
  region: string
  practitioner_category?: string
}

export default function ArtisanDirectoryPage() {
  const [params] = useSearchParams()
  const [domain, setDomain] = useState(params.get('domain') ?? '')
  const [art, setArt] = useState('')
  const qs = new URLSearchParams()
  if (domain) qs.set('domain', domain)
  if (art) qs.set('art', art)
  const directory = useApi<{ artisans: Artisan[] }>(`/api/studio/artisans${qs.toString() ? '?' + qs.toString() : ''}`)
  return (
    <ProductPage title="Practitioners & Instructors">
      <p className="text-sm text-muted">
        Platform-approved traditional art practitioners and classical dance instructors. Profiles require platform
        review before publication.
      </p>
      <div className="flex flex-wrap items-end gap-4">
        <label>
          Domain
          <select className={field} value={domain} onChange={(event) => setDomain(event.target.value)}>
            <DomainOptions />
          </select>
        </label>
        <label>
          Tradition
          <select className={field} value={art} onChange={(event) => setArt(event.target.value)}>
            <option value="">All traditions</option>
            <Arts />
          </select>
        </label>
        <Link className="inline-flex min-h-11 items-center underline" to="/teachers">Browse teaching videos</Link>
        <Link className="inline-flex min-h-11 items-center underline" to="/workshops">Find a workshop</Link>
        <Link className="inline-flex min-h-11 items-center underline" to="/dance/bharatanatyam/courses">Dance courses</Link>
      </div>
      <ProductData result={directory}>
        {({ artisans }) =>
          artisans.length ? (
            <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {artisans.map((artisan) => (
                <li className={panel} key={artisan.user_id}>
                  <p className="text-xs font-bold uppercase tracking-wider text-burgundy">
                    {artisan.practitioner_category ||
                      (artisan.specialties.includes('bharatanatyam')
                        ? 'Classical Dance Instructor'
                        : 'Traditional Art Practitioner')}
                  </p>
                  <h2 className="mt-1 text-xl font-semibold">
                    <Link className="underline" to={`/craftspeople/${artisan.user_id}`}>
                      {artisan.display_name}
                    </Link>
                  </h2>
                  <p className="mt-1 text-muted">{[artisan.region, languages[artisan.language]].filter(Boolean).join(' · ')}</p>
                  <p className="mt-2 capitalize">{artisan.specialties.join(', ')}</p>
                </li>
              ))}
            </ul>
          ) : (
            <p>No published, platform-approved practitioner profiles match this search.</p>
          )
        }
      </ProductData>
    </ProductPage>
  )
}
