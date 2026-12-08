import { useState, type ReactNode } from 'react'
import type { AdvancedAnalysis, AnalysisReport, Swatch } from '../types'
import { ArtCredit, REFERENCE_SLUG } from './ArtCredit'
import { ResponsiveImage } from './ResponsiveImage'
import { Badge, Card, LinkButton } from './ui/basic'

const STYLE_TITLES: Record<AdvancedAnalysis['state'], string> = {
  style_estimate: 'Style similarity',
  uncertain_style: 'Style is uncertain',
  artwork_unconfirmed: 'Artwork could not be confirmed',
  insufficient_visibility: 'Retake the artwork photo',
  guided_review: 'Guided self-review',
  assessment_unavailable: 'Style analysis is temporarily unavailable',
}

const STATE_GUIDANCE: Partial<Record<AdvancedAnalysis['state'], string>> = {
  uncertain_style: 'The checker compares four styles. Mixed or unfamiliar artwork may return an uncertain match. Use your chosen lesson to review the piece.',
  artwork_unconfirmed: 'Try a clear, close photograph that shows the whole piece.',
  guided_review: 'Use the lesson and your practice objective to review the artwork.',
  assessment_unavailable: 'Your photo observations and the practice lesson are still available.',
}

export function PaletteSwatches({ colours, label, remaining }: { colours: Swatch[]; label: string; remaining?: number }) {
  return <ul aria-label={label} className="flex flex-wrap gap-2">
    {colours.map((swatch) => <li key={swatch.hex} className="min-w-[5rem] rounded-control border border-parchment-300 p-1.5">
      <span className="block h-8 rounded-sm border border-black/10" style={{ backgroundColor: swatch.hex }} aria-hidden="true" />
      <span className="mt-1 block text-xs">{swatch.hex} · {Math.round(swatch.proportion * 100)}%</span>
    </li>)}
    {!!remaining && <li className="self-center pl-1 text-xs text-muted">Other colours · {Math.round(remaining * 100)}%</li>}
  </ul>
}

export function AdvancedResults({ report, analysis, artwork }: { report: AnalysisReport; analysis: AdvancedAnalysis; artwork: ReactNode }) {
  const [referenceId, setReferenceId] = useState('')
  const reference = analysis.references.find((item) => item.id === referenceId) ?? analysis.references[0]
  const curatedReference = REFERENCE_SLUG[report.target_art_form] ?? report.reference_image_slug
  const style = analysis.evidence.find((item) => item.feature_id === 'style_estimate')
  const uncertain = analysis.state === 'uncertain_style'
  const photoGuidance = analysis.quality.guidance
  return <div className="space-y-6">
    <section aria-label="Artwork and reference" className="grid gap-4 lg:grid-cols-2">
      <Card className="min-w-0 p-4">
        <h2 className="mb-3 text-xl font-semibold text-forest">Your artwork</h2>
        {artwork}
        {report.user_note && <p className="mt-3 break-words text-sm" dir="auto">Practice objective · {report.user_note}</p>}
      </Card>
      {reference ? <Card className="min-w-0 p-4">
        <h2 className="mb-3 text-xl font-semibold text-forest">Reference example</h2>
        {analysis.references.length > 1 && <label className="mb-3 block text-sm">Choose an example
          <select className="ml-2 max-w-full rounded-control border p-2" value={reference.id} onChange={(e) => setReferenceId(e.target.value)}>
            {analysis.references.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}
          </select>
        </label>}
        <a href={reference.image_url} aria-label={`View full image of ${reference.title}`}>
          <img src={reference.image_url} alt={reference.title} className="mx-auto max-h-[430px] w-full bg-parchment-200 object-contain" />
        </a>
        <p className="mt-2 text-sm"><a className="underline" href={reference.source_url}>{reference.attribution}</a> · <a className="underline" href={reference.licence_url}>{reference.licence}</a></p>
        <p className="my-3 text-sm text-muted">{reference.note}</p>
        <PaletteSwatches colours={reference.palette} label="Reference photo palette" />
      </Card> : curatedReference && <Card className="min-w-0 p-4">
        <h2 className="mb-3 text-xl font-semibold text-forest">Lesson example</h2>
        <ResponsiveImage slug={curatedReference} ratio="4 / 3" sizes="(min-width: 1024px) 620px, 92vw" imgClassName="!object-contain" />
        <p className="mt-2 text-sm"><ArtCredit slug={curatedReference} /></p>
      </Card>}
    </section>
    <div className="grid items-start gap-4 lg:grid-cols-2">
      <div className="space-y-4">
        <Card className="p-5">
          <Badge tone={uncertain || photoGuidance.length ? 'ochre' : 'neutral'}>{style ? 'Model prediction' : 'Review status'}</Badge>
          <h2 className="my-2 text-xl font-semibold text-forest">{STYLE_TITLES[analysis.state]}</h2>
          {style && !uncertain && <p>{style.observation}</p>}
          {STATE_GUIDANCE[analysis.state] && <p className="text-sm leading-6">{STATE_GUIDANCE[analysis.state]}</p>}
          {analysis.state === 'style_estimate' && <p className="mt-2 text-sm text-muted">{style?.limitations[0]}</p>}
        </Card>
        <Card className="p-5">
          <Badge tone="neutral">Image observation</Badge>
          <h2 className="my-2 text-xl font-semibold text-forest">Photo visibility</h2>
          <p className="text-sm text-muted">{analysis.quality.width} × {analysis.quality.height} pixels</p>
          {photoGuidance.length > 0 && <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">{photoGuidance.map((line) => <li key={line}>{line}</li>)}</ul>}
        </Card>
      </div>
      <div className="space-y-4">
        {analysis.palette.length > 0 && <Card className="p-5">
          <Badge tone="neutral">Image observation</Badge>
          <h2 className="my-2 text-xl font-semibold text-forest">Photo palette</h2>
          <p className="mb-3 text-sm text-muted">Approximate shares of the full image, including lighting, paper and background.</p>
          <PaletteSwatches colours={analysis.palette} remaining={analysis.palette_unlisted_proportion} label="Artwork photo palette" />
        </Card>}
        <Card className="p-5">
          <Badge tone="ochre">Educational guidance</Badge>
          <h2 className="my-2 text-xl font-semibold text-forest">What to practise next</h2>
          <p className="text-sm leading-6">{analysis.guidance.exercise}</p>
          <p className="mt-2 text-sm text-muted">{analysis.guidance.self_check}</p>
          <LinkButton to={`/learn/${analysis.guidance.lesson_id}`} variant="outline" className="mt-3">{analysis.guidance.lesson_title}</LinkButton>
        </Card>
      </div>
    </div>
    <p className="text-sm text-muted"><strong>Unable to assess</strong> · {analysis.evidence.find((item) => item.applicability === 'unable_to_assess')?.observation}</p>
  </div>
}
