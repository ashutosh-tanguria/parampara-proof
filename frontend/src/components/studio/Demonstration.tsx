import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { Button, Chip } from '../ui/basic'
import { ground, HEIGHT, line, WIDTH, type Project } from './art'

export function ProjectDiagram({ project, through, label }: { project: Project; through?: number; label: string }) {
  return <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={label} className="block w-full" style={{ background: ground(project.art_form) }}>
    {project.steps.slice(0, through === undefined ? project.steps.length : through + 1).map((step) =>
      <path key={step.id} d={step.path} fill={step.fill ?? 'none'} fillOpacity={.52}
        stroke={line(project.art_form)} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />)}
  </svg>
}

export function Demonstration({ project, index }: { project: Project; index: number }) {
  const step = project.steps[index]
  const root = useRef<HTMLElement>(null)
  const activePath = useRef<SVGPathElement>(null)
  const fillPath = useRef<SVGPathElement>(null)
  const progress = useRef(1)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState(1)
  const [zoom, setZoom] = useState(1)
  const [guides, setGuides] = useState(false)
  const [before, setBefore] = useState(false)
  const [notice, setNotice] = useState('')
  const [offset, setOffset] = useState({ x: 0, y: 0 })
  const drag = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    if (!playing) return
    let previous = performance.now()
    let frame: number
    function tick(now: number) {
      progress.current = Math.min(1, progress.current + (now - previous) * speed / 1800)
      previous = now
      activePath.current?.setAttribute('stroke-dashoffset', String(1 - progress.current))
      fillPath.current?.setAttribute('opacity', String(.58 * progress.current ** 4))
      if (progress.current < 1) frame = requestAnimationFrame(tick)
      else setPlaying(false)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [playing, speed])

  function replay() {
    setBefore(false)
    progress.current = 0
    activePath.current?.setAttribute('stroke-dashoffset', '1')
    fillPath.current?.setAttribute('opacity', '0')
    setPlaying(true)
  }

  function move(event: PointerEvent<SVGSVGElement>) {
    if (!drag.current || zoom === 1) return
    const bounds = event.currentTarget.getBoundingClientRect()
    const dx = (event.clientX - drag.current.x) * WIDTH / bounds.width
    const dy = (event.clientY - drag.current.y) * HEIGHT / bounds.height
    const maxX = WIDTH * (zoom - 1) / 2
    const maxY = HEIGHT * (zoom - 1) / 2
    drag.current = { x: event.clientX, y: event.clientY }
    setOffset((prev) => ({
      x: Math.max(-maxX, Math.min(maxX, prev.x + dx)),
      y: Math.max(-maxY, Math.min(maxY, prev.y + dy)),
    }))
  }

  return <section ref={root} aria-label="Step demonstration" className="overflow-auto rounded-card border border-parchment-400 bg-parchment-50 p-3 sm:p-4">
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label={`${step.title}: ${step.instruction}`}
      className={`block max-h-[65vh] w-full rounded-control ${zoom > 1 ? 'cursor-grab touch-none' : ''}`}
      style={{ background: ground(project.art_form) }}
      onPointerDown={(event) => {
        if (zoom <= 1) return
        drag.current = { x: event.clientX, y: event.clientY }
        event.currentTarget.setPointerCapture(event.pointerId)
      }} onPointerMove={move} onLostPointerCapture={() => { drag.current = null }}
      onPointerUp={() => { drag.current = null }} onPointerCancel={() => { drag.current = null }}>
      <g transform={`translate(${WIDTH / 2 + offset.x} ${HEIGHT / 2 + offset.y}) scale(${zoom}) translate(${-WIDTH / 2} ${-HEIGHT / 2})`}>
        {guides && <path d="M20 130h360M200 22v216M40 32h320v196H40Z" stroke={line(project.art_form)}
          strokeWidth="1" strokeDasharray="5 6" opacity=".45" fill="none" />}
        {project.steps.slice(0, index).map((previous) => <path key={previous.id} d={previous.path} fill={previous.fill ?? 'none'}
          fillOpacity={.5} stroke={line(project.art_form)} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />)}
        <g visibility={before ? 'hidden' : 'visible'}>
          {step.fill && <path ref={fillPath} d={step.path} fill={step.fill} opacity=".58" />}
          <path ref={activePath} d={step.path} fill="none" stroke={project.art_form === 'warli' ? '#ffe0a1' : '#a94d30'}
            strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" pathLength="1" strokeDasharray="1 1" strokeDashoffset="0" />
        </g>
      </g>
    </svg>
    <div className="mt-3 flex flex-wrap items-center gap-2">
      <Button onClick={replay}>Replay demonstration</Button>
      <Button variant="outline" disabled={before || (!playing && progress.current >= 1)} onClick={() => setPlaying(!playing)}>
        {playing ? 'Pause' : 'Resume'}
      </Button>
      <label className="flex min-h-11 items-center gap-2 text-sm">Speed
        <select className="rounded-control border border-parchment-400 bg-white p-2" value={speed} onChange={(e) => setSpeed(Number(e.target.value))}>
          <option value=".5">½×</option><option value="1">1×</option><option value="2">2×</option>
        </select>
      </label>
      <Chip active={guides} onClick={() => setGuides(!guides)}>Grid guides</Chip>
      <Chip active={before} onClick={() => { setBefore(!before); setPlaying(false) }}>Before this step</Chip>
      <Button variant="outline" onClick={() => { setZoom(zoom === 1 ? 1.6 : 1); setOffset({ x: 0, y: 0 }) }}>{zoom === 1 ? 'Zoom in' : 'Reset zoom'}</Button>
      <Button variant="ghost" onClick={() => {
        if (document.fullscreenElement) void document.exitFullscreen()
        else if (!root.current?.requestFullscreen) setNotice('Fullscreen is unavailable on this browser.')
        else void root.current.requestFullscreen().catch(() => setNotice('Fullscreen is unavailable on this browser.'))
      }}>Fullscreen</Button>
    </div>
    <p className="mt-2 text-sm text-muted" role="status">{notice || (before ? 'Previous steps shown.' : 'New marks are highlighted.')}</p>
  </section>
}
