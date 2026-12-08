import { useState } from 'react'
import { Link } from 'react-router-dom'
import type { ListingItem } from '../typesCraft'
import { PatternBlock } from './ResponsiveImage'
import { Badge } from './ui/basic'
import { DemoBadge, TeacherLine } from './ui/extras'

export const BANNER_TEXT = 'Demo marketplace. Browse sample listings and try an enquiry. Prices are indicative.'

export function MarketplaceBanner() {
  return (
    <p role="note" className="mb-6 rounded-card border border-ochre bg-ochre-50 p-3 text-sm font-medium text-[#5C3A00]">
      {BANNER_TEXT}
    </p>
  )
}

export function inr(n: number) {
  return `₹${n.toLocaleString('en-IN')}`
}

/** A picture served from /media with a pattern fallback if it is missing. */
export function MediaImage({ src, alt, className }: { src?: string; alt: string; className?: string }) {
  const [failedSource, setFailedSource] = useState<string>()
  if (!src || failedSource === src) return <div className={className}><PatternBlock label="No image" /></div>
  return <img src={src} alt={alt} loading="lazy" width={800} height={600} onError={() => setFailedSource(src)} className={`${className ?? ''} object-cover`} />
}

export function ListingCard({ l }: { l: ListingItem }) {
  return (
    <div className="relative flex h-full flex-col overflow-hidden rounded-card border border-parchment-300 bg-parchment-50 shadow-warm">
      <MediaImage src={l.images[0]} alt={l.title} className="aspect-[4/3] w-full overflow-hidden bg-parchment-200" />
      <div className="flex flex-1 flex-col gap-2 p-4">
        <div className="flex flex-wrap gap-2">
          <DemoBadge show={l.is_demo} />
          <Badge tone="neutral" className="capitalize">{l.art_form}</Badge>
        </div>
        <h3 className="text-lg font-semibold"><Link to={`/marketplace/${l.id}`} className="after:absolute after:inset-0 hover:underline" dir="auto">{l.title}</Link></h3>
        <p className="text-sm"><span className="text-muted">Indicative price </span><strong>{inr(l.price_inr)}</strong></p>
        <div className="relative z-10 w-fit"><TeacherLine t={l.craftsperson} /></div>
      </div>
    </div>
  )
}
