import { imageManifest, type ImageSlug } from '../assets/imageManifest'

export function ArtCredit({ slug }: { slug?: string | null }) {
  const meta = slug ? imageManifest[slug as ImageSlug] : undefined
  if (!meta) return null
  if (!meta.sourceUrl) return <span>{meta.credit}</span>
  return <span><a className="underline" href={meta.sourceUrl}>{meta.credit}</a> · <a className="underline" href={meta.licenseUrl}>{meta.license}</a></span>
}

export const REFERENCE_SLUG: Record<string, string> = {
  warli: 'warli-reference', madhubani: 'madhubani-reference', gond: 'gond', pattachitra: 'pattachitra',
}
