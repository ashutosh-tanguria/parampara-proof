import { useRef, useState, type PointerEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { Button } from './ui/basic'
import type { Lesson } from '../types'

const WIDTH = 820
const HEIGHT = 540
const COLOURS = ['#29392d', '#963e28', '#ba792f', '#25476b', '#fff4d6']
type Point = { x: number; y: number }
type Stroke = { points: Point[]; colour: string; size: number }

export function PracticeCanvas({ lesson, allowAnalysis }: { lesson: Lesson; allowAnalysis: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const ongoing = useRef<Stroke | null>(null)
  const [strokes, setStrokes] = useState<Stroke[]>([])
  const [redo, setRedo] = useState<Stroke[]>([])
  const [colour, setColour] = useState(lesson.art_form === 'warli' ? COLOURS[4] : COLOURS[0])
  const [size, setSize] = useState(4)
  const [status, setStatus] = useState('')
  const nav = useNavigate()
  const ground = lesson.art_form === 'warli' ? '#863c27' : '#f9f5eb'
  const draw = (s: Stroke) => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx || s.points.length === 0) return
    const first = s.points[0]
    ctx.lineWidth = s.size
    ctx.strokeStyle = s.colour
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.beginPath()
    ctx.moveTo(first.x, first.y)
    ctx.lineTo(first.x + 0.01, first.y)
    s.points.slice(1).forEach((p) => ctx.lineTo(p.x, p.y))
    ctx.stroke()
  }
  const render = (items: Stroke[]) => {
    const ctx = canvas.current?.getContext('2d')
    if (ctx) {
      ctx.fillStyle = ground
      ctx.fillRect(0, 0, WIDTH, HEIGHT)
    }
    items.forEach(draw)
  }
  const point = (event: PointerEvent<HTMLCanvasElement>): Point => {
    const bounds = event.currentTarget.getBoundingClientRect()
    return { x: (event.clientX - bounds.left) * WIDTH / bounds.width, y: (event.clientY - bounds.top) * HEIGHT / bounds.height }
  }
  const start = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!event.isPrimary || event.button !== 0 || ongoing.current) return
    event.currentTarget.setPointerCapture(event.pointerId)
    ongoing.current = { points: [point(event)], colour, size }
    if (!strokes.length) render([])
    draw(ongoing.current)
  }
  const finish = (event: PointerEvent<HTMLCanvasElement>) => {
    if (!event.isPrimary || !ongoing.current) return
    const next = [...strokes, ongoing.current]
    ongoing.current = null
    setStrokes(next)
    setRedo([])
  }
  const exportImage = (analyse: boolean) => {
    canvas.current?.toBlob((blob) => {
      if (!blob) return setStatus('The browser could not export this drawing.')
      const file = new File([blob], `${lesson.art_form}-practice.png`, { type: 'image/png' })
      if (analyse) {
        nav(`/analyse?art_form=${lesson.art_form}&lesson=${lesson.id}`, { state: { practiceImage: file } })
        return
      }
      const link = document.createElement('a')
      link.href = URL.createObjectURL(file)
      link.download = file.name
      link.click()
      window.setTimeout(() => URL.revokeObjectURL(link.href), 1000)
      setStatus('Practice image exported.')
    }, 'image/png')
  }

  return <section className="space-y-3" aria-label="Drawing workspace">
    <p className="text-sm text-muted">Draw with a mouse, pen or touch. You can also use paper and upload a photo.</p>
    <div className="flex flex-wrap gap-3">
      <label className="grid gap-1 text-sm font-semibold">Line colour
        <select value={colour} onChange={(e) => setColour(e.target.value)} className="min-h-11 rounded-control border border-parchment-400 bg-white px-3">
          {['Ink', 'Madder', 'Ochre', 'Indigo', 'Ivory'].map((label, i) => <option value={COLOURS[i]} key={label}>{label}</option>)}
        </select>
      </label>
      <label className="grid gap-1 text-sm font-semibold">Line width
        <select value={size} onChange={(e) => setSize(Number(e.target.value))} className="min-h-11 rounded-control border border-parchment-400 bg-white px-3">
          <option value={2}>Fine</option><option value={4}>Medium</option><option value={9}>Wide</option>
        </select>
      </label>
    </div>
    <canvas width={WIDTH} height={HEIGHT} ref={canvas} role="img" aria-label="Your practice drawing" className="block w-full touch-none rounded-control border border-parchment-400" style={{ background: ground }}
      onPointerDown={start} onPointerMove={(e) => {
        const stroke = ongoing.current
        if (!e.isPrimary || !stroke) return
        const p = point(e)
        draw({ ...stroke, points: [stroke.points[stroke.points.length - 1], p] })
        stroke.points.push(p)
      }} onPointerUp={finish} onPointerCancel={finish} onLostPointerCapture={finish}>
      Draw on paper and upload a photograph for feedback.
    </canvas>
    <div className="flex flex-wrap gap-2">
      <Button disabled={!strokes.length} variant="outline" onClick={() => {
        const next = strokes.slice(0, -1)
        setStrokes(next); setRedo([...redo, strokes[strokes.length - 1]]); render(next)
      }}>Undo</Button>
      <Button disabled={!redo.length} variant="outline" onClick={() => {
        const next = [...strokes, redo[redo.length - 1]]
        setStrokes(next); setRedo(redo.slice(0, -1)); render(next)
      }}>Redo</Button>
      <Button disabled={!strokes.length} variant="ghost" onClick={() => { setStrokes([]); setRedo([]); render([]) }}>Clear</Button>
      <Button disabled={!strokes.length} variant="outline" onClick={() => exportImage(false)}>Download drawing</Button>
      {allowAnalysis && lesson.automated_supported && <Button disabled={!strokes.length} onClick={() => exportImage(true)}>Use this drawing for analysis</Button>}
    </div>
    <p className="text-sm text-muted" role="status">{status}</p>
  </section>
}
