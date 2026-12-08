import { NavLink } from 'react-router-dom'
import { Compass, Hand, MessageCircle, Palette, User } from 'lucide-react'
import { useLanguage } from '../../lib/language'
import { cn } from '../../lib/cn'

const items = [
  { to: '/art-forms', label: 'Visual Arts', icon: Palette, centre: false },
  { to: '/dance/bharatanatyam', label: 'Dance', icon: Compass, centre: false },
  { to: '/dance/bharatanatyam/studio', label: 'Mudra Studio', icon: Hand, centre: true },
  { to: '/chat', label: 'AI Coach', icon: MessageCircle, centre: false },
  { to: '/portfolio', label: 'Learning', icon: User, centre: false },
] as const

export function MobileBottomNav() {
  const { language, t } = useLanguage()
  return (
    <nav aria-label="Primary" lang={language} className="no-print fixed inset-x-0 bottom-0 z-40 border-t border-parchment-300 bg-parchment-50/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
      <ul className="mx-auto grid max-w-lg grid-cols-5 items-end">
        {items.map(({ to, label, icon: Icon, centre }) => (
          <li key={to}>
            <NavLink to={to} className={({ isActive }) => cn('flex min-h-[56px] flex-col items-center justify-center gap-0.5 text-[11px] font-medium', isActive ? 'text-terracotta-text' : 'text-muted')}>
              {({ isActive }) => (
                <>
                  {centre ? (
                    <span className={cn('-mt-3 flex h-11 w-11 items-center justify-center rounded-full shadow-warm-lg', isActive ? 'bg-terracotta-hover' : 'bg-terracotta', 'text-white')}>
                      <Icon className="h-6 w-6" aria-hidden="true" />
                    </span>
                  ) : (
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  )}
                  <span>{t(label)}</span>
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  )
}
