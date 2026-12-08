import { useMemo, useState } from 'react'
import { ArtCredit } from '../components/ArtCredit'
import { Chip, Card, ErrorState, SectionHeader, Skeleton } from '../components/ui/basic'
import { useApi, usePageTitle } from '../lib/hooks'
import type { CreditRow } from '../types'

export default function CreditsPage() {
  usePageTitle('Credits')
  const { data, error, loading, reload } = useApi<{ credits: CreditRow[]; note: string }>('/api/credits')
  const [art, setArt] = useState('all')
  const arts = useMemo(() => ['all', ...Array.from(new Set((data?.credits ?? []).map((c) => c.art)))], [data])
  const rows = (data?.credits ?? []).filter((c) => art === 'all' || c.art === art)

  return (
    <div className="container-page max-w-4xl py-8">
      <SectionHeader as="h1" title="Credits" subtitle="Where the images, data and software on this prototype come from." />

      <Card className="mb-6 p-5">
        <h2 className="text-xl font-semibold">Published artwork and illustrations</h2>
        <ul className="mt-3 space-y-2 text-sm">
          <li>Mithila-inspired lotus study · <ArtCredit slug="studio-hero" /></li>
          <li>Madhubani artwork photograph · <ArtCredit slug="madhubani-reference" /></li>
          <li>Warli artwork photograph · <ArtCredit slug="warli-reference" /></li>
          <li>Gond painting · <ArtCredit slug="gond" /></li>
          <li>Odisha Pattachitra artwork photograph · <ArtCredit slug="pattachitra" /></li>
          <li>Bharatanatyam temple veranda hero, ghungroo still life & stone motif banners · Decorative AI-generated editorial artwork (no instructional mudra hands)</li>
        </ul>
        <p className="mt-3 text-sm text-muted">Photographs are resized and recompressed for the web. Lesson diagrams are original teaching visuals. Other labelled illustrations supplied by the team are AI-generated.</p>
      </Card>

      <Card className="mb-6 p-5">
        <h2 className="text-xl font-semibold">Content review</h2>
        <p className="mt-2">Descriptions, tips and exercises are curated by the team and have not yet been reviewed by traditional artists or experts. Please treat them as learning notes, not as authoritative guidance.</p>
      </Card>

      <Card className="mb-6 p-5">
        <h2 className="text-xl font-semibold">Bharatanatyam dataset, models & localization provenance</h2>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-6">
          <li>
            <strong>Bharatanatyam Mudra Dataset:</strong> Original source{' '}
            <a className="text-burgundy underline" href="https://github.com/jisharajr/Bharatanatyam-Mudra-Dataset" target="_blank" rel="noopener noreferrer">
              jisharajr/Bharatanatyam-Mudra-Dataset
            </a>{' '}
            and Hugging Face mirror{' '}
            <a className="text-burgundy underline" href="https://huggingface.co/datasets/Samarth0710/bharatanatyam-mudra-dataset" target="_blank" rel="noopener noreferrer">
              Samarth0710/bharatanatyam-mudra-dataset
            </a>{' '}
            (pinned revision <code>df184043775efa6539360780646fe5b7cd20ed4e</code>; 28,431 publisher-reported images across 50 gesture labels and 15 volunteers).
            <strong> Licence notice:</strong> Original repository identifies CC BY-SA 4.0 while the Hugging Face mirror lists MIT; rights review is required before redistribution or commercial deployment.
          </li>
          <li>
            <strong>V2 Mudra Ensemble:</strong> ConvNeXt-Tiny (<code>convnext_tiny.fb_in22k_ft_in1k</code>) and EfficientNetV2-S (<code>tf_efficientnetv2_s.in21k_ft_in1k</code>) via PyTorch &amp; timm (Apache-2.0).
          </li>
          <li>
            <strong>Hand Localization:</strong> Google MediaPipe Hand Landmarker &amp; Pose Landmarker Lite (Apache-2.0), used strictly for independent hand-region framing and cropping.
          </li>
          <li>
            <strong>Bharatanatyam Educational Sources:</strong> Nandikeshvara’s <em>Abhinaya Darpana</em> (trans. Coomaraswamy &amp; Duggirala, 1917, public domain), CCRT India, and Sangeet Natak Akademi. Instructional notes await practitioner review; licensed hand photography is pending.
          </li>
        </ul>
      </Card>

      <Card className="mb-6 p-5">
        <h2 className="text-xl font-semibold">Visual Arts model and software</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm">
          <li>CLIP ViT-B/32 by OpenAI (MIT licence), loaded through Hugging Face Transformers.</li>
          <li>scikit-learn (BSD) for the logistic regression classifier; PyTorch (BSD).</li>
          <li>FastAPI, React, Vite and Tailwind CSS (MIT); fonts Playfair Display, Plus Jakarta Sans and Noto Sans Devanagari (SIL OFL).</li>
        </ul>
      </Card>

      <h2 className="mb-2 text-xl font-semibold">Wikimedia Commons training images</h2>
      <p className="mb-4 text-muted">
        {data?.note ?? 'The classifier was trained on images from Wikimedia Commons. Each entry lists its author and licence; attribution is required for CC BY and CC BY-SA.'}
      </p>
      <div role="group" aria-label="Filter by art form" className="mb-4 flex flex-wrap gap-2">
        {arts.map((a) => (
          <Chip key={a} active={art === a} onClick={() => setArt(a)} className="capitalize">{a}</Chip>
        ))}
      </div>
      {error ? (
        <ErrorState message={error.message} onRetry={reload} />
      ) : loading ? (
        <Skeleton className="h-64" />
      ) : (
        <div className="overflow-x-auto rounded-card border border-parchment-300">
          <table className="w-full min-w-[560px] text-left text-sm">
            <caption className="sr-only">Image credits</caption>
            <thead className="bg-parchment-200">
              <tr>
                <th scope="col" className="p-3">File</th>
                <th scope="col" className="p-3">Author</th>
                <th scope="col" className="p-3">Licence</th>
                <th scope="col" className="p-3 capitalize">Art form</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.source_url + r.title} className="border-t border-parchment-300">
                  <td className="p-3"><a className="text-terracotta-text underline" href={r.source_url} target="_blank" rel="noopener noreferrer">{r.title}</a></td>
                  <td className="p-3">{r.author || 'Unknown'}</td>
                  <td className="p-3">{r.license}</td>
                  <td className="p-3 capitalize">{r.art}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
