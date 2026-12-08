import { Link } from 'react-router-dom'
import { LinkButton } from '../components/ui/basic'
import { usePageTitle } from '../lib/hooks'

export default function AboutPage() {
  usePageTitle('About and responsible AI')
  return (
    <div className="container-page py-10 sm:py-14">
      <header className="max-w-4xl border-b border-ochre pb-6">
        <p className="eyebrow">Team Nirmaan 51 · IIT Kharagpur</p>
        <h1 className="mt-2 text-4xl font-semibold text-forest sm:text-6xl">About Parampara Proof</h1>
        <p className="mt-4 max-w-2xl text-lg leading-7 text-muted">A practice studio for learners, teachers and anyone curious about traditional Indian art. The studio brings regional context, written lessons, artwork feedback and a local coach into one learning journey.</p>
      </header>
      <div className="mt-8 grid gap-8 lg:grid-cols-[1.15fr_1fr]">
        <article className="space-y-7">
          <section>
            <h2 className="text-2xl font-semibold text-forest">How the checker works</h2>
            <ol className="mt-3 list-decimal space-y-2 pl-5 leading-7">
              <li>CLIP ViT-B/32 represents a photograph of a painting as a vector.</li>
              <li>A logistic regression classifier estimates similarity to Madhubani, Warli, Gond and Pattachitra. The model was trained on a small, cleaned set of 132 images.</li>
              <li>Four of twenty feature checks met the team’s historical reliability criteria. Other features stay available as self-review prompts.</li>
              <li>The results page pairs the signals with written practice ideas. The local coach draws on curated technique notes and the learner’s selected context.</li>
            </ol>
          </section>
          <section>
            <h2 className="text-2xl font-semibold text-forest">Reading uncertain results</h2>
            <p className="mt-3 leading-7">The team historically reported about 79% cross-validation accuracy and 78% holdout accuracy. The Madhubani F1 score was about 0.49. These evaluations reflect the original small dataset. Beginner work, mixed styles, contemporary interpretations and uneven photographs can be harder to match.</p>
            <p className="mt-3 leading-7">Use the estimates as practice prompts. Authorship, authenticity, skill and cultural context need the judgement of people with relevant knowledge. Kalamkari and pottery receive written guidance.</p>
          </section>
          <section>
            <h2 className="text-2xl font-semibold text-forest">Supporting living traditions</h2>
            <p className="mt-3 leading-7">Artists and communities carry these traditions forward through teaching and everyday practice. The artisan directory, teaching profiles, enquiries and marketplace show how those features could work. Seeded content is labelled as demo data. The team’s written lessons and diagrams are introductory and await practitioner review.</p>
          </section>
        </article>
        <aside className="self-start space-y-6 border border-parchment-400 bg-parchment-50 p-5 sm:p-6">
          <section><h2 className="text-xl font-semibold text-forest">Privacy and retention</h2><p className="mt-2 text-sm leading-6">Artwork reviews belong to the browser session or signed-in account. Uploaded images expire after 24 hours by default. Sharing in Community makes the title and chosen image public. The report and private notes stay with the learner.</p>
            <p className="mt-2 text-sm leading-6">The coach runs locally by default. If an external provider is configured, learners choose whether to send a general question. Artwork review context stays local. Browser speech recognition may use an online service.</p></section>
          <section><h2 className="text-xl font-semibold text-forest">Sources and team</h2><p className="mt-2 text-sm leading-6">Explore credited artwork, institutional readings and original practice diagrams. Built by Ashutosh Tanguria, Prithika Banerjee and Shreesh Tripathi at IIT Kharagpur.</p><Link to="/credits" className="editorial-link">Image and source credits</Link></section>
          <LinkButton to="/learn">Explore the lessons</LinkButton>
        </aside>
      </div>
    </div>
  )
}
