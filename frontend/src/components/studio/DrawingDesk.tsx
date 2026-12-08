import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button, Chip } from '../ui/basic'
import { readJSON, writeJSON } from '../../lib/storage'
import { downloadArtwork, ground, HEIGHT, PALETTE, WIDTH, type Project } from './art'
import { ProjectDiagram } from './Demonstration'

type Point = { x: number; y: number; pressure: number }
type Tool = 'Pencil' | 'Pen' | 'Brush' | 'Eraser' | 'Line' | 'Rectangle' | 'Ellipse' | 'Pan'
type Mark = { tool: Tool; points: Point[]; colour: string; width: number }
const TOOLS: Tool[] = ['Pencil', 'Pen', 'Brush', 'Eraser', 'Line', 'Rectangle', 'Ellipse', 'Pan']
const LIMIT = 130
const POINT_LIMIT = 260

function penWidth(mark: Mark, point: Point) {
  if (mark.tool === 'Pencil') return mark.width * .6
  if (mark.tool === 'Brush') return mark.width * (1 + point.pressure)
  return mark.width
}

function draw(ctx: CanvasRenderingContext2D, mark: Mark, paper: string) {
  const first = mark.points[0]
  const last = mark.points[mark.points.length - 1]
  ctx.strokeStyle = mark.tool === 'Eraser' ? paper : mark.colour
  ctx.lineWidth = penWidth(mark, last)
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.globalAlpha = mark.tool === 'Pencil' ? .76 : 1
  if (mark.tool === 'Rectangle') {
    ctx.strokeRect(first.x, first.y, last.x - first.x, last.y - first.y)
  } else if (mark.tool === 'Ellipse') {
    ctx.beginPath()
    ctx.ellipse((first.x + last.x) / 2, (first.y + last.y) / 2, Math.abs(last.x - first.x) / 2, Math.abs(last.y - first.y) / 2, 0, 0, Math.PI * 2)
    ctx.stroke()
  } else {
    ctx.beginPath()
    ctx.moveTo(first.x, first.y)
    ctx.lineTo(first.x + .01, first.y)
    mark.points.slice(1).forEach((point) => ctx.lineTo(point.x, point.y))
    ctx.stroke()
  }
  ctx.globalAlpha = 1
}

export function DrawingDesk({ project, storageKey, allowAnalysis }: { project: Project; storageKey: string; allowAnalysis: boolean }) {
  const base = useRef<HTMLCanvasElement>(null)
  const preview = useRef<HTMLCanvasElement>(null)
  const frame = useRef<HTMLDivElement>(null)
  const gesture = useRef<{ id: number; mark: Mark } | null>(null)
  const pan = useRef<{ id: number; x: number; y: number; left: number; top: number } | null>(null)
  const [marks, setMarks] = useState<Mark[]>(() => readJSON(storageKey, []))
  const [future, setFuture] = useState<Mark[]>([])
  const [tool, setTool] = useState<Tool>('Pen')
  const [colour, setColour] = useState<string>(project.art_form === 'warli' ? PALETTE[4][1] : PALETTE[0][1])
  const [width, setWidth] = useState(4)
  const [zoom, setZoom] = useState(1)
  const [grid, setGrid] = useState(false)
  const [guide, setGuide] = useState(false)
  const [opacity, setOpacity] = useState(.22)
  const [clear, setClear] = useState(false)
  const [status, setStatus] = useState(marks.length ? 'Saved drawing restored.' : '')
  const [scale] = useState(() => Math.max(2, Math.min(3, Math.ceil(window.devicePixelRatio))))
  const paper = ground(project.art_form)
  const navigate = useNavigate()

  useEffect(() => {
    const ctx = base.current?.getContext('2d')
    if (!ctx) return
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    ctx.fillStyle = paper
    ctx.fillRect(0, 0, WIDTH, HEIGHT)
    marks.forEach((mark) => draw(ctx, mark, paper))
  }, [marks, paper, scale])

  function stage(mark?: Mark) {
    const ctx = preview.current?.getContext('2d')
    if (!ctx) return
    ctx.setTransform(scale, 0, 0, scale, 0, 0)
    ctx.clearRect(0, 0, WIDTH, HEIGHT)
    if (mark) draw(ctx, mark, paper)
  }

  function commit(next: Mark[]) {
    setMarks(next)
    setStatus(writeJSON(storageKey, next) ? 'Drawing saved on this device.' : 'Device storage is unavailable. Export the drawing before closing.')
  }

  function undo() {
    const last = marks.at(-1)
    if (!last) return
    setFuture([...future, last])
    commit(marks.slice(0, -1))
  }

  function redo() {
    const last = future.at(-1)
    if (!last) return
    setFuture(future.slice(0, -1))
    commit([...marks, last])
  }

  function position(event: PointerEvent<HTMLCanvasElement>): Point {
    const rect = event.currentTarget.getBoundingClientRect()
    return {
      x: Math.round(10 * Math.max(0, Math.min(WIDTH, (event.clientX - rect.left) * WIDTH / rect.width))) / 10,
      y: Math.round(10 * Math.max(0, Math.min(HEIGHT, (event.clientY - rect.top) * HEIGHT / rect.height))) / 10,
      pressure: event.pointerType === 'pen' ? Math.round(event.pressure * 10) / 10 : .5,
    }
  }

  function start(event: PointerEvent<HTMLCanvasElement>) {
    if (event.button !== 0 || !event.isPrimary || gesture.current || pan.current) return
    if (tool !== 'Pan' && marks.length >= LIMIT) {
      setStatus('This drawing is full. Export it before clearing space.')
      return
    }
    event.currentTarget.setPointerCapture(event.pointerId)
    if (tool === 'Pan' && frame.current) {
      pan.current = { id: event.pointerId, x: event.clientX, y: event.clientY, left: frame.current.scrollLeft, top: frame.current.scrollTop }
    } else {
      const mark = { tool, colour, width, points: [position(event)] }
      gesture.current = { id: event.pointerId, mark }
      stage(mark)
    }
  }

  function move(event: PointerEvent<HTMLCanvasElement>) {
    const scroll = pan.current
    if (scroll?.id === event.pointerId && frame.current) {
      frame.current.scrollLeft = scroll.left + scroll.x - event.clientX
      frame.current.scrollTop = scroll.top + scroll.y - event.clientY
    }
    const current = gesture.current
    if (!current || current.id !== event.pointerId) return
    const mark = current.mark
    const next = position(event)
    if (['Line', 'Rectangle', 'Ellipse'].includes(mark.tool)) mark.points[1] = next
    else if (mark.points.length < POINT_LIMIT) {
      const last = mark.points.at(-1)!
      if (Math.hypot(next.x - last.x, next.y - last.y) < .8) return
      mark.points.push(next)
    } else {
      mark.points[POINT_LIMIT - 1] = next
    }
    stage(mark)
  }

  function finish(event: PointerEvent<HTMLCanvasElement>, save: boolean) {
    if (pan.current?.id === event.pointerId) pan.current = null
    const current = gesture.current
    if (!current || current.id !== event.pointerId) return
    if (save) {
      move(event)
      commit([...marks, current.mark])
      setFuture([])
    }
    gesture.current = null
    stage()
  }

  function exportImage(analyse = false) {
    base.current?.toBlob((blob) => {
      if (!blob) { setStatus('The browser could not export this drawing.'); return }
      const file = new File([blob], `${project.id}.png`, { type: 'image/png' })
      if (analyse) navigate(`/analyse?art_form=${project.art_form}`, { state: { practiceImage: file } })
      else downloadArtwork(file, file.name)
    }, 'image/png')
  }

  return <section aria-label="Drawing workspace" className="space-y-3" onKeyDown={(event) => {
    if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'z' || event.target instanceof HTMLInputElement) return
    event.preventDefault()
    if (event.shiftKey) redo()
    else undo()
  }}>
    <p className="text-sm text-muted">Draw with a pointer, or choose Paper and materials for instructions and a written reflection.</p>
    <div className="flex flex-wrap gap-2">
      {TOOLS.map((name) => <Chip key={name} active={tool === name} onClick={() => setTool(name)}>{name}</Chip>)}
    </div>
    <div className="flex flex-wrap gap-4">
      <label className="grid gap-1 text-sm font-semibold">Drawing colour
        <select className="min-h-11 rounded-control border border-parchment-400 bg-white p-2" value={colour} onChange={(event) => setColour(event.target.value)}>
          {PALETTE.map(([name, value]) => <option key={name} value={value}>{name}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-sm font-semibold">Thickness
        <input aria-valuetext={`${width} pixels`} type="range" min="1" max="18" value={width} onChange={(event) => setWidth(Number(event.target.value))} />
      </label>
      <label className="grid gap-1 text-sm font-semibold">Drawing zoom
        <select className="min-h-11 rounded-control border border-parchment-400 bg-white p-2" value={zoom} onChange={(event) => setZoom(Number(event.target.value))}>
          <option value="1">100%</option><option value="1.5">150%</option><option value="2">200%</option>
        </select>
      </label>
    </div>
    <div ref={frame} className="overflow-auto rounded-control border border-parchment-400" style={{ maxHeight: '68vh' }}>
      <div className="relative" style={{ width: `${100 * zoom}%`, aspectRatio: `${WIDTH} / ${HEIGHT}`, background: paper }}>
        <canvas ref={base} width={WIDTH * scale} height={HEIGHT * scale} className="absolute inset-0 h-full w-full" aria-hidden="true" />
        {guide && <div className="pointer-events-none absolute inset-0" style={{ opacity }} aria-hidden="true">
          <ProjectDiagram project={project} label="Reference overlay" />
        </div>}
        {grid && <div aria-hidden="true" className="pointer-events-none absolute inset-0"
          style={{ backgroundImage: 'linear-gradient(#81645444 1px, transparent 1px), linear-gradient(90deg,#81645444 1px,transparent 1px)', backgroundSize: '10% 15%' }} />}
        <canvas ref={preview} width={WIDTH * scale} height={HEIGHT * scale} className={`absolute inset-0 h-full w-full touch-none ${tool === 'Pan' ? 'cursor-grab' : 'cursor-crosshair'}`}
          role="img" aria-label="Your practice drawing" onPointerDown={start} onPointerMove={move}
          onPointerUp={(event) => finish(event, true)} onPointerCancel={(event) => finish(event, false)}
          onLostPointerCapture={(event) => finish(event, false)} />
      </div>
    </div>
    <div className="flex flex-wrap items-center gap-2">
      <Chip active={grid} onClick={() => setGrid(!grid)}>Grid</Chip>
      <Chip active={guide} onClick={() => setGuide(!guide)}>Reference overlay</Chip>
      {guide && <label className="flex min-h-11 items-center gap-2 text-sm">Guide opacity <input type="range" min=".05" max=".7" step=".05" value={opacity} onChange={(event) => setOpacity(Number(event.target.value))} /></label>}
      <Button variant="outline" disabled={!marks.length} onClick={undo}>Undo</Button>
      <Button variant="outline" disabled={!future.length} onClick={redo}>Redo</Button>
      <Button variant="ghost" disabled={!marks.length} onClick={() => setClear(true)}>Clear canvas</Button>
      <Button variant="outline" disabled={!marks.length} onClick={() => exportImage()}>Export PNG</Button>
      {allowAnalysis && ['warli', 'madhubani', 'gond', 'pattachitra'].includes(project.art_form) &&
        <Button disabled={!marks.length} onClick={() => exportImage(true)}>Open completed drawing in Analyse</Button>}
    </div>
    {clear && <div className="flex flex-wrap items-center gap-2 rounded-control border border-terracotta p-2" role="group" aria-label="Confirm canvas clear">
      <span className="px-2">Delete the saved drawing on this device?</span>
      <Button variant="outline" onClick={() => setClear(false)}>Keep drawing</Button>
      <Button onClick={() => { commit([]); setFuture([]); setClear(false) }}>Delete drawing</Button>
    </div>}
    <p role="status" className="text-sm text-muted">{status}</p>
  </section>
}
