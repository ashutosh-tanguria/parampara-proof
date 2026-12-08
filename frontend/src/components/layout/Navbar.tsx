import { Link, NavLink, useNavigate } from 'react-router-dom'
import { Grid2x2, LogIn, Search, User } from 'lucide-react'
import { cn } from '../../lib/cn'
import { languages, useLanguage } from '../../lib/language'
import { useAuth } from '../../lib/auth'
import { Menu, menuItem } from './Menu'

export function Logo({ light }: { light?: boolean }) {
  return (
    <Link to="/" className="flex min-h-[44px] items-center gap-2" aria-label="Parampara Proof home">
      <img src="/favicon.svg" alt="" width={32} height={32} className="h-8 w-8" />
      <span className={cn('whitespace-nowrap font-serif text-lg font-semibold', light ? 'text-white' : 'text-ink')}>Parampara Proof</span>
    </Link>
  )
}

const links = [
  { to: '/art-forms', label: 'Visual Arts' },
  { to: '/dance/bharatanatyam', label: 'Dance' },
  { to: '/courses', label: 'Courses' },
  { to: '/artisans', label: 'Practitioners' },
  { to: '/chat', label: 'AI Coach' },
  { to: '/portfolio', label: 'My Learning' },
] as const

function Badge({ n }: { n: number }) {
  return n > 0 ? (
    <span aria-label={`${n} unread messages`} className="absolute -right-0.5 -top-0.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-terracotta px-1 text-[11px] font-bold text-white">
      {n > 9 ? '9+' : n}
    </span>
  ) : null
}

export function Navbar() {
  const { user, unread, logout } = useAuth()
  const nav = useNavigate()
  const { language, t, toggle } = useLanguage()

  return (
    <header className="no-print sticky top-0 z-40 border-b border-parchment-300 bg-parchment-100/95 backdrop-blur">
      <div className="container-page flex h-16 items-center justify-between gap-1 sm:gap-2">
        <Logo />
        <nav aria-label="Main" lang={language} className="hidden items-center gap-0.5 md:flex lg:gap-1">
          {links.map((l) => (
            <NavLink
              key={l.to}
              to={l.to}
              className={({ isActive }) =>
                cn(
                  'flex min-h-[44px] items-center whitespace-nowrap rounded-control px-1.5 text-[13px] font-medium transition-colors lg:px-3 lg:text-sm',
                  isActive ? 'bg-forest/10 font-semibold text-forest' : 'text-ink/80 hover:bg-parchment-300/60',
                )
              }
            >
              {t(l.label)}
            </NavLink>
          ))}
        </nav>
        <div className="flex items-center gap-0.5">
          <Link to="/art-forms?search=1" aria-label="Search art forms" className="hidden h-11 w-11 items-center justify-center rounded-full hover:bg-parchment-300/60 lg:flex">
            <Search className="h-5 w-5" aria-hidden="true" />
          </Link>
          <Menu label={unread ? `${t('Menu')}, ${unread} unread messages` : t('Menu')} button={<><Grid2x2 className="h-5 w-5" aria-hidden="true" /><span lang={language} className="hidden lg:inline">{t('Menu')}</span><Badge n={unread} /></>}>
            <Link to="/dance/bharatanatyam/studio" role="menuitem" className={menuItem}>Mudra Studio</Link>
            <Link to="/dance/bharatanatyam/mudras" role="menuitem" className={menuItem}>Mudra Encyclopedia (50)</Link>
            <Link to="/dance/bharatanatyam/practice" role="menuitem" className={menuItem}>Dance Practice Challenges</Link>
            <Link to="/analyse" role="menuitem" className={menuItem}>Analyse Painting</Link>
            <Link to="/learn" role="menuitem" className={menuItem}>Visual Arts Lessons</Link>
            <Link to="/interactive-studio" role="menuitem" className={menuItem} lang={language}>{t('Interactive Art Studio')}</Link>
            <Link to="/courses" role="menuitem" className={menuItem} lang={language}>{t('Courses')}</Link>
            <Link to="/teachers" role="menuitem" className={menuItem} lang={language}>{t('Artisans')}</Link>
            <Link to="/artisans" role="menuitem" className={menuItem}>Approved practitioner directory</Link>
            <Link to="/workshops" role="menuitem" className={menuItem} lang={language}>{t('Workshops')}</Link>
            <Link to="/marketplace" role="menuitem" className={menuItem} lang={language}>{t('Marketplace')}</Link>
            <Link to="/messages" role="menuitem" className={menuItem}>
              {t('Messages')} {unread > 0 && <span className="rounded-full bg-terracotta px-2 py-0.5 text-xs font-bold text-white">{unread}</span>}
            </Link>
            <Link to="/community" role="menuitem" className={menuItem} lang={language}>{t('Community')}</Link>
            <Link to="/portfolio" role="menuitem" className={menuItem}>My Learning</Link>
            <Link to="/about" role="menuitem" className={menuItem}>About & AI Models</Link>
            <Link to="/credits" role="menuitem" className={menuItem} lang={language}>{t('Credits')}</Link>
            <Link to="/language" role="menuitem" className={menuItem}>{t('Interface language')} · {languages[language]}</Link>
            <button type="button" role="menuitem" className={menuItem} onClick={toggle}>{language === 'en' ? 'हिन्दी इंटरफ़ेस' : 'English interface'}</button>
          </Menu>
          {user ? (
            <Menu label={`Account: ${user.display_name}`} button={<><User className="h-5 w-5" aria-hidden="true" /><span className="hidden max-w-[110px] truncate lg:inline">{user.display_name}</span></>}>
              <p className="px-3 py-2 text-xs text-muted">
                Signed in as <strong>{user.display_name}</strong> ({user.role === 'craftsperson' ? 'Craftsperson' : 'Learner'})
              </p>
              <Link to="/account" role="menuitem" className={menuItem}>My profile</Link>
              <Link to="/notifications" role="menuitem" className={menuItem}>Notifications</Link>
              <Link to="/orders" role="menuitem" className={menuItem}>{t('Orders')}</Link>
              <Link to="/records" role="menuitem" className={menuItem}>My records</Link>
              {user.role === 'craftsperson' && <Link to="/artisan-studio" role="menuitem" className={menuItem}>{t('Artisan studio')}</Link>}
              <button
                type="button"
                role="menuitem"
                className={menuItem}
                onClick={async () => {
                  await logout()
                  nav('/')
                }}
              >
                Log out
              </button>
            </Menu>
          ) : (
            <Link to="/login" className="ml-1 flex min-h-[44px] items-center gap-2 rounded-control bg-forest px-3 text-sm font-semibold text-white hover:bg-forest-900">
              <LogIn className="h-4 w-4" aria-hidden="true" /> <span lang={language} className="hidden lg:inline">{t('Log in')}</span>
              <span className="sr-only lg:hidden">Log in or sign up</span>
            </Link>
          )}
        </div>
      </div>
    </header>
  )
}
