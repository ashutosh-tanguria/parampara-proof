import { ArrowDownRight, ArrowRight, BookOpen, ScanSearch, MessagesSquare } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ResponsiveImage } from '../components/ResponsiveImage'
import { LinkButton } from '../components/ui/basic'
import { usePageTitle } from '../lib/hooks'

const featured = [
  { slug: 'madhubani', title: 'Madhubani', region: 'Mithila, Bihar', description: 'Double lines, rhythmic borders and stories in colour.' },
  { slug: 'warli', title: 'Warli', region: 'Western India', description: 'Circles, triangles and scenes of everyday life.' },
  { slug: 'gond', title: 'Gond', region: 'Central India', description: 'Plants and animals brought to life through pattern.' },
  { slug: 'pattachitra', title: 'Pattachitra', region: 'Odisha', description: 'Careful linework, ornate borders and narrative panels.' },
]

const steps = [
  { icon: BookOpen, title: 'Learn a technique', text: 'Study a reference and follow a written lesson with an illustrated practice exercise.', to: '/learn' },
  { icon: ScanSearch, title: 'Look at your work', text: 'Upload your study to see style similarity and the visual cues the model can check.', to: '/analyse' },
  { icon: MessagesSquare, title: 'Practise again', text: 'Ask the Art Coach about a technique, then take one specific change into your next drawing.', to: '/chat' },
]

export default function HomePage() {
  usePageTitle('')

  return (
    <>
      <section className="container-page home-hero">
        <div className="home-hero-copy">
          <p className="eyebrow"><span className="eyebrow-mark" aria-hidden="true" /> A studio for Indian folk art</p>
          <h1>Learn the art.<br /><span>Carry it forward.</span></h1>
          <p className="home-intro">Explore living art traditions from across India. Learn a technique, make a study, and get AI-assisted feedback on what to practise next.</p>
          <div className="home-actions">
            <LinkButton to="/analyse">Analyse Your Artwork <ArrowRight size={17} aria-hidden="true" /></LinkButton>
            <LinkButton to="/art-forms" variant="outline">Explore Art Forms</LinkButton>
          </div>
        </div>
        <figure className="home-hero-figure">
          <ResponsiveImage slug="studio-hero" priority sizes="(min-width: 1280px) 620px, (min-width: 768px) 49vw, 94vw" />
          <figcaption><span>Mithila-inspired lotus study</span><span>AI-generated illustration</span></figcaption>
        </figure>
      </section>

      <section className="home-explore" aria-labelledby="featured">
        <div className="container-page">
          <div className="home-section-heading">
            <div><p className="eyebrow">The collection</p><h2 id="featured">Explore the traditions</h2></div>
            <Link className="editorial-link" to="/art-forms">View all six art forms <ArrowDownRight size={16} aria-hidden="true" /></Link>
          </div>
          <div className="home-collection">
            {featured.map((entry) => (
              <Link className={`home-art-tile home-art-${entry.slug}`} to={`/art-forms/${entry.slug}`} key={entry.slug}>
                <ResponsiveImage slug={entry.slug} ratio="7 / 5" sizes={['gond', 'pattachitra'].includes(entry.slug)
                  ? '(min-width: 1024px) 160px, (min-width: 640px) 24vw, 50vw'
                  : '(min-width: 1024px) 290px, (min-width: 640px) 46vw, 92vw'} />
                <div><p className="eyebrow">{entry.region}</p><h3>{entry.title}</h3><p>{entry.description}</p></div>
                <ArrowDownRight size={18} aria-hidden="true" />
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section className="container-page home-workshop" aria-labelledby="workshop">
        <div className="home-section-heading"><div><p className="eyebrow">The practice studio</p><h2 id="workshop">From looking to making</h2></div></div>
        <ol className="home-steps">
          {steps.map(({ icon: Icon, title, text, to }) => (
            <li key={title}><Icon size={23} aria-hidden="true" /><h3><Link to={to}>{title}</Link></h3><p>{text}</p></li>
          ))}
        </ol>
        <div className="home-review">
          <ResponsiveImage slug="warli-dance" ratio="8 / 5" sizes="(min-width: 768px) 50vw, 94vw" />
          <div>
            <p className="eyebrow">Example feedback · Warli study</p>
            <h3>Start with one useful observation.</h3>
            <p><strong>Geometric figures</strong> · A weak signal means the checker found a weaker visual match for this feature.</p>
            <p><strong>Try next</strong> · Draw one standing figure and one walking figure. Compare how the angle of the limbs changes the pose.</p>
            <Link className="editorial-link" to="/learn/l-3">Open the Warli figures lesson <ArrowRight size={16} aria-hidden="true" /></Link>
          </div>
        </div>
      </section>

      <section className="home-explore" aria-labelledby="people"><div className="container-page">
        <div className="home-section-heading"><div><p className="eyebrow">People and practices</p><h2 id="people">Art lives through people</h2></div></div>
        <div className="home-steps">
          <article><h3>Read the regional stories</h3><p>From Mithila to Odisha, see how materials, regional histories and makers shape each tradition.</p><Link className="editorial-link" to="/art-forms">Explore the collection <ArrowRight size={16} aria-hidden="true" /></Link></article>
          <article><h3>Discover craftspeople</h3><p>Browse the teaching and enquiry experience. Seeded profiles and listings carry demo labels.</p><Link className="editorial-link" to="/teachers">Browse craftspeople <ArrowRight size={16} aria-hidden="true" /></Link></article>
          <article><h3>See practice in progress</h3><p>The community gallery includes labelled examples and artwork that learners choose to share.</p><Link className="editorial-link" to="/community">Visit the gallery <ArrowRight size={16} aria-hidden="true" /></Link></article>
        </div>
      </div></section>

      <section className="container-page home-workshop">
        <div className="home-invitation">
          <div><p className="eyebrow">A note on the checker</p><h2>Make something of your own.</h2><p>The model compares work with a small set of reference styles. Its observations are a starting point for looking closely and learning from artists.</p><Link className="editorial-link" to="/about">How the checker works <ArrowRight size={16} aria-hidden="true" /></Link></div>
          <LinkButton to="/learn">Find a first lesson <ArrowRight size={17} aria-hidden="true" /></LinkButton>
        </div>
      </section>
    </>
  )
}
