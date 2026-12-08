import { useState } from 'react'
import { AlertTriangle, Info } from 'lucide-react'
import type { AnalysisReport, FeatureStatus } from '../types'
import { ArtCredit, REFERENCE_SLUG } from './ArtCredit'
import { Badge, Card, LinkButton } from './ui/basic'
import { ResponsiveImage } from './ResponsiveImage'
import { cn } from '../lib/cn'
import { AdvancedResults } from './AdvancedResults'

export const LOW_CONFIDENCE = 0.5

const STATUS_LABEL: Record<FeatureStatus, string> = {
  present: 'Present', weak: 'Weak', unsure: 'Unable to assess', manual_review: 'Review yourself',
}
const STATUS_TONE: Record<FeatureStatus, 'forest' | 'warning' | 'neutral' | 'ochre'> = {
  present: 'forest', weak: 'warning', unsure: 'neutral', manual_review: 'ochre',
}
const STATUS_HELP: Record<FeatureStatus, string> = {
  present: 'The checker found a visual signal consistent with this feature.',
  weak: 'The checker found a weaker visual match for this feature. Use the exercise to review it yourself.',
  unsure: 'The checker cannot reliably assess this feature. Try the self-check below.',
  manual_review: 'Use this characteristic as a prompt to look closely at your study.',
}

function ProbabilityBars({ probabilities, target }: { probabilities: Record<string, number>; target: string }) {
  return <ul aria-label="Model probabilities for the four supported styles" className="space-y-3">
    {Object.entries(probabilities).sort((a, b) => b[1] - a[1]).map(([name, p]) => (
      <li key={name}>
        <div className="mb-1 flex justify-between gap-2 text-sm">
          <span className="font-medium capitalize">{name}{name === target && <span className="ml-2 text-xs text-muted">(your choice)</span>}</span>
          <span>{Math.round(p * 100)}%</span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-parchment-300" aria-hidden="true">
          <div className={cn('h-full rounded-full', name === target ? 'bg-terracotta' : 'bg-forest/70')} style={{ width: `${p * 100}%` }} />
        </div>
      </li>
    ))}
  </ul>
}

function UploadedImage({ src }: { src: string }) {
  const [gone, setGone] = useState(false)
  const [zoom, setZoom] = useState(1)
  if (gone) return <div className="flex min-h-[200px] items-center justify-center bg-parchment-200 p-6 text-center text-sm text-muted">This image is no longer stored. Uploads are deleted after 24 hours.</div>
  return <div>
    <div className="max-h-[460px] overflow-auto bg-parchment-200" tabIndex={zoom > 1 ? 0 : undefined} aria-label={zoom > 1 ? 'Scrollable artwork' : undefined}>
      <img src={src} alt="Your uploaded artwork" onError={() => setGone(true)} className="max-w-none object-contain" style={{ width: `${zoom * 100}%`, maxHeight: zoom === 1 ? 430 : undefined }} />
    </div>
    <label className="no-print mt-1 flex min-h-11 items-center gap-2 text-sm font-semibold">Artwork zoom <input type="range" min="1" max="3" step="0.25" value={zoom} onChange={(e) => setZoom(Number(e.target.value))} /></label>
  </div>
}

export function ResultsView({ report }: { report: AnalysisReport }) {
  const probs = report.probabilities ?? {}
  const top = Math.max(0, ...Object.values(probs))
  const isV4 = report.experimental_model === 'v4'
  const isUncertain = !!report.uncertain_prediction
  const showEstimate = report.automated_supported && report.looks_like_artwork
  const lowConfidence = showEstimate && !isV4 && top < LOW_CONFIDENCE
  const differs = !!report.predicted_art_form && report.predicted_art_form !== report.target_art_form
  const reference = REFERENCE_SLUG[report.target_art_form] ?? report.reference_image_slug
  const present = report.feature_checks.filter((feature) => feature.status === 'present')
  const weak = report.feature_checks.filter((feature) => feature.status === 'weak')

  if (report.advanced_analysis?.schema_version === '1.0') {
    return <AdvancedResults report={report} analysis={report.advanced_analysis}
      artwork={<UploadedImage src={report.image_url} key={report.image_url} />} />
  }

  return (
    <div className="space-y-6">
      <section aria-label="Compare your artwork and the reference" className="grid gap-4 lg:grid-cols-2">
        <Card className="min-w-0 p-4">
          <h2 className="mb-3 text-xl font-semibold text-forest">Your artwork</h2>
          <UploadedImage src={report.image_url} key={report.image_url} />
          <p className="text-sm text-muted">{report.target_name}{report.created_at && ` · ${new Date(report.created_at).toLocaleDateString()}`}</p>
          {report.user_note && <p className="mt-3 break-words text-sm" dir="auto">Practice objective · {report.user_note}</p>}
        </Card>
        {reference && <Card className="min-w-0 p-4">
          <h2 className="mb-3 text-xl font-semibold text-forest">Reference example</h2>
          <ResponsiveImage slug={reference} ratio="4 / 3" sizes="(min-width: 1024px) 620px, 92vw" imgClassName="!object-contain" className="max-h-[430px]" />
          <p className="mt-3 text-sm text-muted"><ArtCredit slug={reference} /></p>
        </Card>}
      </section>
      <div className="grid items-start gap-6 lg:grid-cols-[1fr_1.15fr]">
        <section className="space-y-5">
          <Card className="p-5">
            <p className="eyebrow mb-2">{report.automated_supported ? 'Model observation' : 'Written guidance'}</p>
            <h2 className="mb-3 text-xl font-semibold text-forest">{report.automated_supported ? 'Style similarity' : 'Guided self-review'}</h2>
            {!report.looks_like_artwork ? <div role="alert" className="rounded-control bg-ochre-50 p-4">
              <strong className="flex items-center gap-2"><AlertTriangle size={18} aria-hidden="true" /> This does not look like a painting or drawing</strong>
              <p className="mt-2">{report.overall_assessment}</p>
              <p className="mt-2 text-sm">Flatten the artwork, turn off flash, and fill the frame with the sheet. Photograph an in-progress study once its main shapes are visible.</p>
              <LinkButton to={`/analyse?art_form=${report.target_art_form}`} variant="dark" className="mt-4">Try another image</LinkButton>
            </div> : showEstimate ? (isUncertain ? <div className="space-y-3">
              <p className="font-semibold">Style estimate is uncertain</p>
              <p className="rounded-control bg-ochre-50 p-3 text-sm" role="status">{report.confidence_note || 'The visual signal is ambiguous. Use the reference example and lesson task to review your work directly.'}</p>
              {differs && <p className="text-sm text-muted">Your selection stays {report.target_name}. Mixed styles, lighting, or unfinished work can make automated matching uncertain.</p>}
            </div> : <>
              <p className="font-semibold">Looks most like <span className="capitalize">{report.predicted_art_form}</span></p>
              <p className="my-2 text-sm text-muted">Style similarity for {report.target_name} · {Math.round(report.style_match_score * 100)}%</p>
              <ProbabilityBars probabilities={probs} target={report.target_art_form} />
              {differs && <p className="mt-4 rounded-control bg-ochre-50 p-3 text-sm" role="status">Your selection stays {report.target_name}. The model found this study more similar to <span className="capitalize">{report.predicted_art_form}</span>. Mixed styles, modern interpretations and unfinished work can make these predictions less useful.</p>}
              {lowConfidence && <p className="mt-4 rounded-control bg-ochre-50 p-3 text-sm" role="alert">Low confidence: no style reaches 50%. Use the reference and the practice task to review your work.</p>}
            </>) : <div><Badge tone="ochre">Guidance only</Badge><p className="mt-3">{report.overall_assessment}</p></div>}
            {report.warnings.length > 0 && <ul className="mt-4 list-disc space-y-1 pl-5 text-sm text-terracotta-dark">{report.warnings.map((warning) => <li key={warning}>{warning}</li>)}</ul>}
            {report.automated_supported && <p className="mt-4 flex items-start gap-2 border-t border-parchment-300 pt-3 text-sm text-muted"><Info size={16} className="mt-0.5 shrink-0" aria-hidden="true" />{isV4
              ? 'This is a style-similarity estimate from a small model (uncalibrated across four styles; mixed or unfamiliar artwork can be misclassified).'
              : 'This is a style-similarity estimate from a small model trained on 132 images. The bars show predictions across four styles.'}</p>}
          </Card>
          {report.looks_like_artwork && <Card className="p-5"><h2 className="mb-2 text-xl font-semibold text-forest">Your next practice</h2><p className="leading-7">{report.next_exercise}</p></Card>}
        </section>
        {report.looks_like_artwork && <section className="space-y-5">
          <Card className="p-5">
            <h2 className="mb-1 text-xl font-semibold text-forest">Feature checks</h2>
            <p className="mb-4 text-sm text-muted">Characteristics vary across makers and works. Follow the self-checks when a signal is uncertain.</p>
            <ul className="divide-y divide-parchment-300">{report.feature_checks.map((feature) => {
              const status = feature.status ?? 'unsure'
              return <li className="py-3" key={feature.id}>
                <div className="flex flex-wrap items-center justify-between gap-2"><strong>{feature.title}</strong><Badge tone={STATUS_TONE[status]}>{STATUS_LABEL[status]}</Badge></div>
                <p className="mt-1 text-sm">{STATUS_HELP[status]}</p><p className="mt-1 text-sm text-muted">{feature.description}</p>
                <p className="mt-1 text-sm"><strong>{status === 'weak' ? 'Try next' : 'Check yourself'} · </strong>{feature.tip}</p>
              </li>
            })}</ul>
          </Card>
          {report.automated_supported && <Card className="p-5">
            <h2 className="mb-2 text-xl font-semibold text-forest">Strengths</h2>
            {present.length ? <ul className="list-disc space-y-1 pl-5 text-sm">{present.map((feature) => <li key={feature.id}>Visual signal for {feature.title.toLowerCase()}.</li>)}</ul> : <p className="text-sm text-muted">No feature signal was strong enough to identify a strength.</p>}
            <h2 className="mb-2 mt-5 text-xl font-semibold text-forest">Improvement opportunities</h2>
            {weak.length ? <ul className="list-disc space-y-1 pl-5 text-sm">{weak.map((feature) => <li key={feature.id}><strong>{feature.title} · </strong>{feature.tip}</li>)}</ul> : <p className="text-sm text-muted">Pick one self-check above to guide your next practice.</p>}
          </Card>}
        </section>}
      </div>
    </div>
  )
}
