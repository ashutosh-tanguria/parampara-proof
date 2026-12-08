import { Link } from 'react-router-dom'
import { LinkButton } from '../components/ui/basic'
import { useApi, usePageTitle } from '../lib/hooks'
import type { MudraModelInfo } from '../lib/mudra'

export default function AboutPage() {
  usePageTitle('About & Two-Domain Model Information')
  const { data: mudraInfo } = useApi<MudraModelInfo>('/api/mudra/model-info')

  const metrics = mudraInfo?.reported_metrics

  return (
    <div className="container-page py-10 sm:py-14 space-y-10">
      <header className="max-w-4xl border-b border-ochre pb-6">
        <p className="eyebrow">Team Nirmaan 51 · IIT Kharagpur</p>
        <h1 className="mt-2 font-serif text-4xl font-semibold text-forest sm:text-6xl">
          About & Model Information
        </h1>
        <p className="mt-4 max-w-3xl text-base leading-7 text-muted sm:text-lg">
          Parampara Proof brings India’s traditional visual arts and Bharatanatyam classical dance into one responsible
          cultural learning platform—combining structured education, practitioner ecosystems, and transparent domain-specific
          computer vision models.
        </p>
      </header>

      {/* Two-Domain Model Cards */}
      <div className="grid gap-8 lg:grid-cols-2">
        {/* Card 1: Visual Arts Model */}
        <section className="rounded-card border border-forest/25 bg-parchment-50 p-6 space-y-4">
          <div className="border-b border-parchment-300 pb-3">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-forest">Domain 01 · Traditional Visual Arts</p>
            <h2 className="mt-1 font-serif text-2xl font-semibold text-forest">
              CLIP ViT-B/32 + Logistic Regression
            </h2>
            <p className="mt-1 text-xs text-muted">4 trained painting styles: Madhubani, Warli, Gond, Pattachitra</p>
          </div>

          <ol className="list-decimal space-y-2 pl-5 text-sm leading-6 text-ink">
            <li>Frozen OpenAI CLIP ViT-B/32 extracts a 512-dimensional image embedding from the artwork photograph.</li>
            <li>A Logistic Regression classifier estimates style similarity across the 4 trained painting traditions (trained on a cleaned set of 132 Wikimedia Commons images).</li>
            <li>Four of twenty feature checks met historical reliability criteria; remaining cues serve as self-review prompts.</li>
            <li>Kalamkari and Pottery provide written guidance and self-review without automated style classification.</li>
          </ol>

          <div className="rounded-control border border-parchment-300 bg-white p-4 text-xs leading-5 text-muted space-y-1.5">
            <p className="font-semibold text-ink">Historical & Experimental Metrics</p>
            <p>
              Historically reported ~79% cross-validation accuracy and ~78% holdout accuracy on the original 132-image
              dataset (Madhubani F1 ≈ 0.49). Beginner studies, mixed styles, and uneven photographs can increase
              uncertainty. Authorship, authenticity, and artistic merit require human judgement.
            </p>
          </div>
        </section>

        {/* Card 2: Bharatanatyam Mudra V2 Model */}
        <section className="rounded-card border border-burgundy/30 bg-burgundy-50/40 p-6 space-y-4">
          <div className="border-b border-burgundy/15 pb-3">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-burgundy">
              Domain 02 · Bharatanatyam Static Mudras
            </p>
            <h2 className="mt-1 font-serif text-2xl font-semibold text-burgundy-dark">
              ConvNeXt-Tiny + EfficientNetV2-S Ensemble (V2)
            </h2>
            <p className="mt-1 text-xs text-muted">
              Status: <strong className="text-burgundy">{mudraInfo?.status ?? 'Experimental candidate; not production approved'}</strong>
            </p>
          </div>

          {/* Positive Headline Metrics with Clear Scope */}
          <div className="grid grid-cols-3 gap-3">
            <div className="rounded-control border border-burgundy/20 bg-white p-3">
              <p className="font-serif text-2xl font-semibold text-burgundy-dark">
                {metrics ? `${(metrics.accepted_accuracy * 100).toFixed(2)}%` : '95.74%'}
              </p>
              <p className="mt-0.5 text-[0.7rem] leading-4 text-muted">Reported accepted-prediction accuracy</p>
            </div>
            <div className="rounded-control border border-burgundy/20 bg-white p-3">
              <p className="font-serif text-2xl font-semibold text-burgundy-dark">
                {metrics ? `${(metrics.top3_accuracy * 100).toFixed(2)}%` : '98.21%'}
              </p>
              <p className="mt-0.5 text-[0.7rem] leading-4 text-muted">Reported top-3 accuracy</p>
            </div>
            <div className="rounded-control border border-burgundy/20 bg-white p-3">
              <p className="font-serif text-2xl font-semibold text-burgundy-dark">
                {mudraInfo?.num_classes ?? 50}
              </p>
              <p className="mt-0.5 text-[0.7rem] leading-4 text-muted">Supported gesture labels</p>
            </div>
          </div>

          {/* Detailed Evaluation Metrics */}
          <div className="rounded-control border border-parchment-300 bg-white p-4 text-xs leading-5 space-y-2">
            <p className="font-semibold text-ink">Reported Archive Test Evaluation (n = {metrics?.n?.toLocaleString() ?? '5,691'} test images)</p>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-muted">
              <div>Overall test accuracy: <strong className="text-ink">{metrics ? `${(metrics.accuracy * 100).toFixed(2)}%` : '94.34%'}</strong></div>
              <div>Balanced accuracy: <strong className="text-ink">{metrics ? `${(metrics.balanced_accuracy * 100).toFixed(2)}%` : '96.70%'}</strong></div>
              <div>Macro F1: <strong className="text-ink">{metrics ? `${(metrics.macro_f1 * 100).toFixed(2)}%` : '95.89%'}</strong></div>
              <div>Coverage: <strong className="text-ink">{metrics ? `${(metrics.coverage * 100).toFixed(2)}%` : '97.01%'}</strong></div>
              <div>Reported ECE: <strong className="text-ink">{metrics ? metrics.ece.toFixed(4) : '0.0149'}</strong></div>
              <div>Dataset total: <strong className="text-ink">28,431 images (15 volunteers)</strong></div>
            </dl>
            <p className="pt-1 text-muted">
              <strong className="text-ink">Overall vs. Accepted Accuracy:</strong> Overall test accuracy (94.34%)
              evaluates all 5,691 test images, whereas accepted-prediction accuracy (95.74%) measures accuracy on the
              97.01% of images above the exported 0.62 confidence threshold.
            </p>
            <p className="text-muted">
              <strong className="text-ink">Evaluation & Provenance Limitations:</strong> The archive used
              volunteer-proxy appearance clusters (not verified participant-independent splits). Exported weight hashes
              differ from calibration/final_test hashes and original training fusion code was not included, so live
              inference runs an explicitly labelled provisional equal-logit ensemble (<code>calibration_verified: false</code>)
              for local demonstration. Original dataset license is CC BY-SA 4.0 while the Hugging Face mirror lists MIT;
              commercial redistribution requires rights review.
            </p>
          </div>
        </section>
      </div>

      {/* Why Separate Architectures + Privacy & Governance */}
      <div className="grid gap-8 lg:grid-cols-[1.2fr_0.8fr]">
        <article className="space-y-6">
          <section>
            <h2 className="font-serif text-2xl font-semibold text-forest">
              Why paintings and hand gestures use independent neural architectures
            </h2>
            <p className="mt-2 text-sm leading-7 text-ink/90">
              Traditional folk paintings are distinguished by global composition, pigment palette, motif density, and
              stylistic brushwork—patterns that frozen CLIP visual-semantic embeddings capture effectively even on small
              datasets. Classical dance mudras, by contrast, depend on fine-grained finger configurations, subtle thumb
              contacts, and two-hand spatial alignment across 50 visually adjacent classes. Dedicated high-resolution
              vision backbones (ConvNeXt-Tiny and EfficientNetV2-S) trained directly on 256×256 aspect-ratio-preserving
              letterboxed hand images, preceded by an independent MediaPipe hand-localization stage for full-body photos,
              deliver far stronger discrimination without compromising the existing painting pipeline.
            </p>
          </section>

          <section>
            <h2 className="font-serif text-2xl font-semibold text-forest">Supporting living cultural practitioners</h2>
            <p className="mt-2 text-sm leading-7 text-ink/90">
              AI tools make introductory practice accessible, but living cultural mastery belongs to human teachers,
              artisans, and communities. Parampara Proof connects learners to verified artisans and classical dance
              instructors through shared courses, assignments, workshops, mentorship, and sandbox commerce. Seeded
              accounts and listings carry explicit demo labels; verified credentials are never fabricated.
            </p>
          </section>
        </article>

        <aside className="self-start space-y-5 rounded-card border border-parchment-400 bg-parchment-50 p-6">
          <section>
            <h2 className="font-serif text-xl font-semibold text-forest">Privacy, Camera & AI Governance</h2>
            <ul className="mt-2 list-disc space-y-1.5 pl-4 text-xs leading-5 text-muted">
              <li>Learner photographs and mudra crops are private by default and EXIF-stripped upon save.</li>
              <li>No facial recognition or person identification is performed on uploaded or camera photos.</li>
              <li>Camera tracks stop immediately when you close the camera or leave Mudra Studio.</li>
              <li>Raw photographs are never transmitted to OpenRouter; only authorized structured context and curated RAG notes cross the external LLM boundary.</li>
              <li>You can delete your own saved practice attempts and cropped images at any time.</li>
            </ul>
          </section>
          <section>
            <h2 className="font-serif text-xl font-semibold text-forest">Team & Credits</h2>
            <p className="mt-1.5 text-xs leading-5 text-muted">
              Built by Team Nirmaan 51 (Ashutosh Tanguria, Prithika Banerjee, Shreesh Tripathi) at IIT Kharagpur.
            </p>
            <Link to="/credits" className="editorial-link mt-2 text-xs">
              View image & dataset credits
            </Link>
          </section>
          <div className="flex flex-wrap gap-2">
            <LinkButton to="/art-forms">Visual Arts</LinkButton>
            <Link
              to="/dance/bharatanatyam"
              className="inline-flex min-h-[44px] items-center rounded-control bg-burgundy px-4 text-sm font-semibold text-white hover:bg-burgundy-dark"
            >
              Bharatanatyam
            </Link>
          </div>
        </aside>
      </div>
    </div>
  )
}
