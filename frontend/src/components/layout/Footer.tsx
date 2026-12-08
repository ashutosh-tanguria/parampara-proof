import { Link } from 'react-router-dom'
import { Logo } from './Navbar'

export function Footer() {
  return (
    <footer className="no-print mt-16 bg-forest pb-[calc(5rem+env(safe-area-inset-bottom))] pt-12 text-white/90 md:pb-12">
      <div className="container-page grid gap-8 md:grid-cols-3">
        <div>
          <Logo light />
          <p className="mt-3 max-w-xs text-sm leading-6 text-white/80">
            An open cultural learning platform for traditional Indian visual arts and Bharatanatyam classical dance.
            AI tools provide study similarity signals, never authenticity or artistic grades.
          </p>
        </div>
        <nav aria-label="Footer" className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-sm">
          <Link className="py-1.5 hover:underline" to="/art-forms">Visual Arts</Link>
          <Link className="py-1.5 hover:underline" to="/dance/bharatanatyam">Bharatanatyam</Link>
          <Link className="py-1.5 hover:underline" to="/analyse">Analyse Artwork</Link>
          <Link className="py-1.5 hover:underline" to="/dance/bharatanatyam/studio">Mudra Studio</Link>
          <Link className="py-1.5 hover:underline" to="/learn">Art Lessons</Link>
          <Link className="py-1.5 hover:underline" to="/dance/bharatanatyam/mudras">Mudra Encyclopedia</Link>
          <Link className="py-1.5 hover:underline" to="/courses">Courses</Link>
          <Link className="py-1.5 hover:underline" to="/artisans">Practitioners</Link>
          <Link className="py-1.5 hover:underline" to="/workshops">Workshops</Link>
          <Link className="py-1.5 hover:underline" to="/marketplace">Marketplace</Link>
          <Link className="py-1.5 hover:underline" to="/about">About & AI Models</Link>
          <Link className="py-1.5 hover:underline" to="/credits">Credits</Link>
        </nav>
        <div className="text-sm leading-6 text-white/80">
          <p>
            Artwork, Bharatanatyam dataset provenance, licences, and teaching sources are listed in{' '}
            <Link to="/credits" className="underline">Credits</Link>. Decorative AI illustrations are explicitly labelled.
          </p>
          <p className="mt-2">
            Built by Team Nirmaan 51 (Ashutosh Tanguria, Prithika Banerjee and Shreesh Tripathi), IIT Kharagpur.
          </p>
        </div>
      </div>
    </footer>
  )
}
