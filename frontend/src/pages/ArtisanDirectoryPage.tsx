import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Arts, ProductData, ProductPage } from '../components/ProductUI'
import { useApi } from '../lib/hooks'
import { useLanguage } from '../lib/language'
import { field, languages, panel } from '../lib/product'

type Artisan = { user_id: number; language: keyof typeof languages; specialties: string[]; display_name: string; region: string }

export default function ArtisanDirectoryPage() {
  const { t } = useLanguage()
  const [art, setArt] = useState('')
  const directory = useApi<{ artisans: Artisan[] }>(`/api/studio/artisans${art ? '?art=' + art : ''}`)
  return <ProductPage title={t('Artisans')}>
    <div className="flex flex-wrap items-end gap-4">
      <label>Tradition<select className={field} value={art} onChange={(event) => setArt(event.target.value)}>
        <option value="">All traditions</option><Arts />
      </select></label>
      <Link className="inline-flex min-h-11 items-center underline" to="/teachers">Browse teaching videos</Link>
      <Link className="inline-flex min-h-11 items-center underline" to="/workshops">Find a workshop</Link>
    </div>
    <ProductData result={directory}>{({ artisans }) => artisans.length ? <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {artisans.map((artisan) => <li className={panel} key={artisan.user_id}>
        <h2 className="text-xl font-semibold"><Link className="underline" to={`/craftspeople/${artisan.user_id}`}>{artisan.display_name}</Link></h2>
        <p className="mt-1 text-muted">{[artisan.region, languages[artisan.language]].filter(Boolean).join(' · ')}</p>
        <p className="mt-2 capitalize">{artisan.specialties.join(', ')}</p>
      </li>)}
    </ul> : <p>No published, platform-approved artisan profiles match this search.</p>}</ProductData>
  </ProductPage>
}
