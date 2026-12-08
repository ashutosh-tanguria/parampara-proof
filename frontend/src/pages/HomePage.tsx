import { ArrowDownRight, ArrowRight, BookOpen, Camera, Compass, Hand, MessagesSquare, Palette, ScanSearch, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ResponsiveImage } from '../components/ResponsiveImage'
import { LinkButton } from '../components/ui/basic'
import { usePageTitle } from '../lib/hooks'

const featuredVisualArts = [
  { slug: 'madhubani', title: 'Madhubani', region: 'Mithila, Bihar', description: 'Double lines, rhythmic borders and stories in colour.' },
  { slug: 'warli', title: 'Warli', region: 'Western India', description: 'Circles, triangles and scenes of everyday life.' },
  { slug: 'gond', title: 'Gond', region: 'Central India', description: 'Plants and animals brought to life through pattern.' },
  { slug: 'pattachitra', title: 'Pattachitra', region: 'Odisha', description: 'Careful linework, ornate borders and narrative panels.' },
]

const journeySteps = [
  { icon: Compass, label: '01 · Discover', title: 'Explore living heritage', text: 'Move across regional visual arts and Bharatanatyam classical dance with verified cultural context.' },
  { icon: BookOpen, label: '02 · Learn', title: 'Follow structured lessons', text: 'Study techniques, mudra construction steps, and curated readings from museum and classical archives.' },
  { icon: Hand, label: '03 · Practise', title: 'Create & perform interactively', text: 'Draw in the Art Studio or capture hand and full-body photos in Mudra Studio with hand localization.' },
  { icon: ScanSearch, label: '04 · Receive Feedback', title: 'AI-assisted study signals', text: 'Inspect style similarity or 50-class mudra predictions paired with honest uncertainty and grounded AI coaching.' },
  { icon: Users, label: '05 · Connect', title: 'Learn from practitioners', text: 'Discover courses, workshops, mentorship, and verified artisans and classical dance instructors.' },
]

export default function HomePage() {
  usePageTitle('')

  return (
    <>
      {/* Editorial Multi-Domain Hero */}
      <section className="container-page py-10 md:py-14 lg:py-16">
        <div className="max-w-4xl">
          <p className="eyebrow">
            <span className="eyebrow-mark" aria-hidden="true" />
            Parampara Proof · Indian Cultural Learning Ecosystem
          </p>
          <h1 className="mt-4 font-serif text-[clamp(2.5rem,5vw,4.75rem)] font-semibold leading-[1.04] tracking-[-0.04em] text-forest">
            Learn, Practise and Preserve{' '}
            <span className="text-terracotta-text">India’s Cultural Heritage.</span>
          </h1>
          <p className="mt-4 max-w-2xl text-base leading-7 text-muted lg:text-[1.075rem]">
            One studio for traditional Indian visual arts and Bharatanatyam classical dance. Study living traditions,
            practise interactively with dedicated computer vision models and grounded AI coaching, and connect directly
            with cultural practitioners.
          </p>
        </div>

        {/* Two Prominent Editorial Domain Pathways */}
        <div className="mt-9 grid gap-6 lg:grid-cols-2">
          {/* Pathway 1: Visual Arts */}
          <article className="group flex flex-col overflow-hidden rounded-card border border-ochre bg-parchment-50 shadow-warm transition-shadow hover:shadow-warm-lg">
            <div className="relative overflow-hidden border-b border-parchment-300">
              <ResponsiveImage
                slug="studio-hero"
                priority
                ratio="16 / 10"
                sizes="(min-width: 1024px) 620px, 94vw"
              />
              <span className="absolute left-4 top-4 rounded-control bg-forest/95 px-3 py-1 text-[0.7rem] font-bold uppercase tracking-[0.14em] text-white">
                Domain 01 · Traditional Visual Arts
              </span>
            </div>
            <div className="flex flex-1 flex-col justify-between p-6 lg:p-7">
              <div>
                <h2 className="font-serif text-3xl font-semibold text-forest">Visual Arts</h2>
                <p className="mt-2 text-sm leading-6 text-muted">
                  Madhubani, Warli, Gond, Pattachitra, Kalamkari, and Pottery. Explore regional histories, draw and
                  colour in the Interactive Art Studio, and inspect painting style similarity with CLIP-assisted feedback.
                </p>
                <div className="mt-4 flex flex-wrap gap-2 text-xs font-medium text-forest">
                  <span className="rounded bg-forest/10 px-2.5 py-1">6 Traditions</span>
                  <span className="rounded bg-forest/10 px-2.5 py-1">Interactive Art Studio</span>
                  <span className="rounded bg-forest/10 px-2.5 py-1">Artwork Analysis</span>
                </div>
              </div>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <LinkButton to="/art-forms">
                  <Palette className="h-4 w-4" aria-hidden="true" /> Explore Visual Arts <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </LinkButton>
                <Link to="/analyse" className="editorial-link text-sm">
                  Analyse Artwork
                </Link>
              </div>
            </div>
          </article>

          {/* Pathway 2: Classical Dance */}
          <article className="group flex flex-col overflow-hidden rounded-card border border-burgundy/30 bg-parchment-50 shadow-warm transition-shadow hover:shadow-warm-lg">
            <div className="relative overflow-hidden border-b border-burgundy/15">
              <img
                src="/dance/bharatanatyam-hero.webp"
                alt="Sunlit South Indian temple courtyard with brass oil lamp and burgundy Kanjeevaram silk"
                width={1280}
                height={720}
                className="aspect-[16/10] w-full object-cover transition-transform duration-500 group-hover:scale-[1.02]"
              />
              <span className="absolute left-4 top-4 rounded-control bg-burgundy/95 px-3 py-1 text-[0.7rem] font-bold uppercase tracking-[0.14em] text-white">
                Domain 02 · Classical Dance
              </span>
            </div>
            <div className="flex flex-1 flex-col justify-between p-6 lg:p-7">
              <div>
                <h2 className="font-serif text-3xl font-semibold text-burgundy-dark">Classical Dance</h2>
                <p className="mt-2 text-sm leading-6 text-muted">
                  Bharatanatyam hand gestures (hastas & mudras) and cultural expression. Study 50 single-hand and
                  double-hand mudras, practise with camera or full-body hand localization, and learn with the Dance Coach.
                </p>
                <div className="mt-4 flex flex-wrap gap-2 text-xs font-medium text-burgundy-dark">
                  <span className="rounded bg-burgundy-50 px-2.5 py-1">50 Supported Mudras</span>
                  <span className="rounded bg-burgundy-50 px-2.5 py-1">Mudra Studio & Camera</span>
                  <span className="rounded bg-burgundy-50 px-2.5 py-1">6-Module Curriculum</span>
                </div>
              </div>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <Link
                  to="/dance/bharatanatyam"
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-control bg-burgundy px-5 text-sm font-semibold text-white transition-colors hover:bg-burgundy-dark"
                >
                  Explore Dance <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </Link>
                <Link
                  to="/dance/bharatanatyam/studio"
                  className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-bold text-burgundy underline-offset-4 hover:underline"
                >
                  <Camera className="h-4 w-4" aria-hidden="true" /> Open Mudra Studio
                </Link>
              </div>
            </div>
          </article>
        </div>
      </section>

      {/* 5-Stage Learning Journey */}
      <section className="border-y border-parchment-300 bg-parchment-200/80 py-12 lg:py-16" aria-labelledby="journey-heading">
        <div className="container-page">
          <div className="home-section-heading">
            <div>
              <p className="eyebrow">How Parampara Proof works</p>
              <h2 id="journey-heading">Discover, learn, practise, and connect</h2>
            </div>
          </div>
          <ol className="grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
            {journeySteps.map(({ icon: Icon, label, title, text }) => (
              <li key={label} className="rounded-card border border-parchment-400 bg-parchment-50 p-4">
                <div className="flex items-center justify-between text-terracotta-text">
                  <span className="text-[0.68rem] font-bold uppercase tracking-wider">{label}</span>
                  <Icon className="h-4 w-4" aria-hidden="true" />
                </div>
                <h3 className="mt-2 font-serif text-lg font-semibold text-forest">{title}</h3>
                <p className="mt-1.5 text-xs leading-5 text-muted">{text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Visual Arts Featured Collection */}
      <section className="container-page py-12 lg:py-16" aria-labelledby="featured">
        <div className="home-section-heading">
          <div>
            <p className="eyebrow">Traditional Visual Arts</p>
            <h2 id="featured">Explore the painting traditions</h2>
          </div>
          <Link className="editorial-link" to="/art-forms">
            View all six visual art forms <ArrowDownRight size={16} aria-hidden="true" />
          </Link>
        </div>
        <div className="home-collection">
          {featuredVisualArts.map((entry) => (
            <Link className={`home-art-tile home-art-${entry.slug}`} to={`/art-forms/${entry.slug}`} key={entry.slug}>
              <ResponsiveImage
                slug={entry.slug}
                ratio="7 / 5"
                sizes={
                  ['gond', 'pattachitra'].includes(entry.slug)
                    ? '(min-width: 1024px) 160px, (min-width: 640px) 24vw, 50vw'
                    : '(min-width: 1024px) 290px, (min-width: 640px) 46vw, 92vw'
                }
              />
              <div>
                <p className="eyebrow">{entry.region}</p>
                <h3>{entry.title}</h3>
                <p>{entry.description}</p>
              </div>
              <ArrowDownRight size={18} aria-hidden="true" />
            </Link>
          ))}
        </div>
      </section>

      {/* Bharatanatyam Spotlight Banner */}
      <section className="border-y border-burgundy/15 bg-burgundy-50/70 py-12 lg:py-16" aria-labelledby="dance-spotlight">
        <div className="container-page grid items-center gap-8 md:grid-cols-2">
          <div className="overflow-hidden rounded-card border border-ochre shadow-warm">
            <img
              src="/dance/bharatanatyam-ghungroo.webp"
              alt="Bharatanatyam brass ghungroo bells on deep burgundy silk"
              width={960}
              height={720}
              className="aspect-[16/10] w-full object-cover"
            />
          </div>
          <div className="space-y-4">
            <p className="text-[0.7rem] font-bold uppercase tracking-[0.16em] text-burgundy">
              Bharatanatyam · Asamyuta & Samyuta Hastas
            </p>
            <h2 id="dance-spotlight" className="font-serif text-3xl font-semibold text-burgundy-dark sm:text-4xl">
              Practise 50 classical hand gestures with honest AI guidance
            </h2>
            <p className="text-sm leading-7 text-muted">
              Whether you upload a close-up hand photograph, a full-body rehearsal photo, or capture live from your
              camera, Mudra Studio localizes your hand region, preserves exact letterbox preprocessing, and pairs V2
              ensemble predictions with grounded Abhinaya Darpana coaching.
            </p>
            <div className="flex flex-wrap gap-3 pt-1">
              <Link
                to="/dance/bharatanatyam/mudras"
                className="inline-flex min-h-[44px] items-center gap-2 rounded-control bg-burgundy px-5 text-sm font-semibold text-white hover:bg-burgundy-dark"
              >
                Explore 50-Mudra Encyclopedia <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                to="/dance/bharatanatyam/learn"
                className="inline-flex min-h-[44px] items-center gap-1.5 text-sm font-bold text-burgundy underline-offset-4 hover:underline"
              >
                Start Beginner Curriculum
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Shared Ecosystem: Practitioners, Courses & AI Coach */}
      <section className="container-page py-12 lg:py-16" aria-labelledby="people">
        <div className="home-section-heading">
          <div>
            <p className="eyebrow">Cultural preservation & opportunity</p>
            <h2 id="people">Traditions live through people</h2>
          </div>
        </div>
        <div className="home-steps">
          <article>
            <BookOpen size={22} aria-hidden="true" />
            <h3>Courses & Workshops</h3>
            <p>Browse instructor-authored visual art and Bharatanatyam courses, assignments, and sandbox workshops.</p>
            <Link className="editorial-link mt-2" to="/courses">
              Explore Courses <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </article>
          <article>
            <Users size={22} aria-hidden="true" />
            <h3>Verified Practitioners</h3>
            <p>Connect with traditional art craftspeople and classical dance instructors across India’s cultural lineages.</p>
            <Link className="editorial-link mt-2" to="/artisans">
              Practitioner Directory <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </article>
          <article>
            <MessagesSquare size={22} aria-hidden="true" />
            <h3>Multi-Domain AI Coach</h3>
            <p>Ask grounded questions across visual arts and Bharatanatyam with source citations and practice routines.</p>
            <Link className="editorial-link mt-2" to="/chat">
              Open AI Coach <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </article>
        </div>

        <div className="home-invitation mt-12">
          <div>
            <p className="eyebrow">Transparent & Responsible AI</p>
            <h2>Separate models, honest boundaries.</h2>
            <p>
              Paintings and hand gestures require dedicated neural architectures. Inspect our full two-domain model
              cards, evaluation scopes, and privacy guarantees at any time.
            </p>
            <Link className="editorial-link mt-2" to="/about">
              Inspect Model Information & Responsible AI <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>
          <LinkButton to="/portfolio">Open My Learning <ArrowRight size={17} aria-hidden="true" /></LinkButton>
        </div>
      </section>
    </>
  )
}
