import { NavLink } from 'react-router-dom'
import { cn } from '../../lib/cn'

const danceLinks = [
  { to: '/dance/bharatanatyam', label: 'Bharatanatyam', end: true },
  { to: '/dance/bharatanatyam/hasta-studio', label: 'Hasta Studio', end: false },
  { to: '/dance/bharatanatyam/learn', label: 'Learn', end: false },
  { to: '/dance/bharatanatyam/mudras', label: 'Mudra Encyclopedia', end: false },
  { to: '/dance/bharatanatyam/studio', label: 'Mudra Studio', end: false },
  { to: '/dance/bharatanatyam/practice', label: 'Practice Challenges', end: false },
  { to: '/dance/bharatanatyam/courses', label: 'Dance Courses', end: false },
  { to: '/dance/bharatanatyam/progress', label: 'Progress', end: false },
] as const

export function DanceSubnav() {
  return (
    <div className="border-b border-burgundy/15 bg-burgundy-50/80">
      <div className="container-page flex items-center gap-1 overflow-x-auto py-2" role="navigation" aria-label="Bharatanatyam navigation">
        {danceLinks.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              cn(
                'inline-flex min-h-[40px] shrink-0 items-center whitespace-nowrap rounded-control px-3 py-1.5 text-sm font-medium transition-colors',
                isActive
                  ? 'bg-burgundy text-white shadow-sm'
                  : 'text-burgundy-dark/80 hover:bg-burgundy/10 hover:text-burgundy-dark',
              )
            }
          >
            {item.label}
          </NavLink>
        ))}
      </div>
    </div>
  )
}
