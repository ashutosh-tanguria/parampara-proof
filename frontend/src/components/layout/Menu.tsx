import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { cn } from '../../lib/cn'

export function Menu({ label, button, children, align = 'right' }: { label: string; button: ReactNode; children: ReactNode; align?: 'left' | 'right' }) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const last = useRef(false)
  const id = useId()
  const items = () => Array.from(panel.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? [])

  useEffect(() => {
    if (!open) return
    const firstItem = panel.current?.querySelector<HTMLElement>('[role="menuitem"]')
    const allItems = panel.current?.querySelectorAll<HTMLElement>('[role="menuitem"]')
    if (last.current && allItems?.length) allItems[allItems.length - 1].focus()
    else firstItem?.focus()
    const dismiss = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', dismiss)
    return () => document.removeEventListener('pointerdown', dismiss)
  }, [open])

  const keys = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      e.preventDefault(); setOpen(false); trigger.current?.focus()
      return
    }
    const options = items()
    if (!options.length || !['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return
    e.preventDefault()
    const index = options.findIndex((item) => item === document.activeElement)
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? options.length - 1 : (index + (e.key === 'ArrowUp' ? -1 : 1) + options.length) % options.length
    options[next].focus()
  }

  return <div ref={root} className="relative" onBlur={(event) => {
    if (event.relatedTarget && !root.current?.contains(event.relatedTarget as Node)) setOpen(false)
  }}>
    <button ref={trigger} type="button" aria-haspopup="menu" aria-expanded={open} aria-controls={open ? id : undefined} aria-label={label}
      onClick={() => { last.current = false; setOpen((current) => !current) }}
      onKeyDown={(event) => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); last.current = event.key === 'ArrowUp'; setOpen(true) }
      }} className="relative flex min-h-11 min-w-11 items-center justify-center gap-2 rounded-control px-2 text-sm font-medium hover:bg-parchment-300/60">
      {button}
    </button>
    {open && <div ref={panel} role="menu" aria-label={label} id={id} onKeyDown={keys} onClick={(event) => {
      if ((event.target as HTMLElement).closest('[role="menuitem"]')) { setOpen(false); trigger.current?.focus() }
    }} className={cn('fixed inset-x-3 top-16 z-50 mt-1 max-h-[70vh] overflow-y-auto rounded-card border border-parchment-300 bg-parchment-50 p-1 shadow-warm-lg sm:absolute sm:top-full sm:w-64',
      align === 'right' ? 'sm:left-auto sm:right-0' : 'sm:left-0 sm:right-auto')}>
      {children}
    </div>}
  </div>
}

export const menuItem = 'flex min-h-[44px] w-full items-center justify-between gap-2 rounded-control px-3 text-left text-sm font-medium hover:bg-parchment-300/60'
