import { useState, type KeyboardEvent } from 'react'
import { Button } from '../ui/basic'
import { readJSON, writeJSON } from '../../lib/storage'
import { downloadArtwork, ground, HEIGHT, line, PALETTE, WIDTH, type Project } from './art'

export function ColouringDesk({ project, storageKey }: { project: Project; storageKey: string }) {
  const [colours, setColours] = useState<Record<string, string>>(() => readJSON(storageKey, {}))
  const [history, setHistory] = useState<Record<string, string>[]>([])
  const [colour, setColour] = useState<string>(PALETTE[2][1])
  const [status, setStatus] = useState('')
  const regions = project.steps.filter((step) => step.fill)
  const paper = ground(project.art_form)
  const ink = line(project.art_form)

  function save(next: Record<string, string>) {
    setColours(next)
    setStatus(writeJSON(storageKey, next) ? 'Colours saved on this device.' : 'Device storage is unavailable. Export before closing.')
  }

  function update(next: Record<string, string>) {
    setHistory([...history.slice(-24), colours])
    save(next)
  }

  function fill(id: string) {
    if (colours[id] !== colour) update({ ...colours, [id]: colour })
  }

  function keyboard(event: KeyboardEvent<SVGPathElement>, id: string) {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      fill(id)
    }
  }

  function exportSvg() {
    const paths = project.steps.map((step) =>
      `<path d="${step.path}" fill="${colours[step.id] ?? 'none'}" stroke="${ink}" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>`)
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}"><rect width="${WIDTH}" height="${HEIGHT}" fill="${paper}"/>${paths.join('')}</svg>`
    downloadArtwork(new Blob([svg], { type: 'image/svg+xml' }), `${project.id}-colour-study.svg`)
  }

  return <section aria-label="Colouring workspace" className="space-y-3">
    <p className="text-sm text-muted">Choose a colour, then select a numbered region on the diagram or use its button. This palette is for exploration.</p>
    <label className="flex flex-wrap items-center gap-3 text-sm font-semibold">Fill colour
      <select className="min-h-11 rounded-control border border-parchment-400 bg-white p-2" value={colour} onChange={(e) => setColour(e.target.value)}>
        {PALETTE.map(([name, value]) => <option value={value} key={name}>{name}</option>)}
      </select>
      <span className="h-7 w-7 rounded-full border border-ink/25" aria-hidden="true" style={{ background: colour }} />
    </label>
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} aria-label="Colouring diagram" className="block w-full rounded-control" style={{ background: paper }}>
      {project.steps.map((step) => <path key={step.id} d={step.path} fill={step.fill ? colours[step.id] ?? 'transparent' : 'none'}
        stroke={ink} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"
        className={step.fill ? 'cursor-pointer focus-visible:stroke-ochre' : 'pointer-events-none'}
        tabIndex={step.fill ? 0 : undefined} role={step.fill ? 'button' : undefined}
        aria-label={step.fill ? `Region ${regions.indexOf(step) + 1} — ${step.title}` : undefined}
        onClick={step.fill ? () => fill(step.id) : undefined} onKeyDown={step.fill ? (event) => keyboard(event, step.id) : undefined} />)}
    </svg>
    <div className="flex flex-wrap gap-2">
      {regions.map((step, index) => <Button variant="outline" key={step.id} onClick={() => fill(step.id)}>Fill region {index + 1} · {step.title}</Button>)}
    </div>
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" disabled={!history.length} onClick={() => {
        save(history[history.length - 1]); setHistory(history.slice(0, -1))
      }}>Undo colour</Button>
      <Button variant="ghost" disabled={!Object.keys(colours).length} onClick={() => update({})}>Restore outlines</Button>
      <Button variant="outline" disabled={!Object.keys(colours).length} onClick={exportSvg}>Export SVG</Button>
    </div>
    <p className="text-sm text-muted" role="status">{Object.keys(colours).length} of {regions.length} regions filled. {status}</p>
  </section>
}
