import type { ReactNode } from 'react'

const examples: Record<string, { label: string; description: string; art: ReactNode }> = {
  warli: {
    label: 'Head and joined triangles, a walking figure, a figure with raised arms',
    description: 'The two triangles meet at the waist. Change the angles of the arms and legs to suggest movement.',
    art: <g fill="#fff1d3" stroke="#fff1d3" strokeWidth="3.5" strokeLinecap="round">
      {[67, 180, 292].map((x) => <g key={x} transform={`translate(${x} 0)`}><circle cy="42" r="7" /><path d="M-17 57h34L0 86z M0 86l-17 25h34z" strokeLinejoin="round" />
        {x === 180 && <path d="M-16 59l-9 17-12 2m53-19 12 16h10m-46 36-11 20-14 3m40-23 13 12 10 13" fill="none" />}
        {x === 292 && <path d="M-16 59l-14 8-2-17m48 9 14-9 3-12m-41 73-14 20h-12m41-20 16 4 2-13" fill="none" />}</g>)}
    </g>,
  },
  madhubani: {
    label: 'Parallel border lines with alternating leaves and hatches, and a double-lined fish',
    description: 'Leave a narrow gutter between the two lines. Set the rhythm with alternating leaf shapes and short hatches.',
    art: <g fill="none" stroke="#673326" strokeWidth="2.6">
      <path d="M27 25h306v130H27zM35 33h290v114H35zM35 66h290M35 73h290" />
      {[50, 100, 150, 200, 250, 300].map((x) => <path key={x} d={`M${x} 58q10-25 26-15-11 18-26 15zm5-3 15-10m-20-7-6 10`} />)}
      <path d="M106 107q58-47 111 0-54 48-111 0l-30 20v-40zM115 107q53-35 94 0-46 34-94 0zm79-13q-17 14 0 22M139 94q14 15 0 29m16-33q15 17 0 38" /><circle cx="197" cy="107" r="3" fill="#673326" />
    </g>,
  },
  gond: {
    label: 'A leaf shape divided into short dashes and curved rows of dots',
    description: 'The rows turn with the shape. Follow the outer edge to space the next row.',
    art: <g stroke="#294d3e" strokeWidth="2.5" fill="none" strokeLinecap="round">
      <path d="M55 138C99 53 190 15 309 35c-33 82-116 117-254 103zM55 138c87-33 165-61 254-103" strokeWidth="3.5" />
      <path d="M84 119c65-42 127-72 209-78M98 101c62-41 114-54 158-60M116 84c28-17 53-28 78-33M88 140c76-11 139-39 186-75M142 142c45-12 76-26 110-51" strokeDasharray="1 7" />
      <path d="M105 133c74-18 137-47 185-79M150 133c47-15 85-33 116-62" stroke="#983f28" strokeDasharray="5 6" />
    </g>,
  },
  pattachitra: {
    label: 'Three eye studies progressing from two guide dots to a two-curve outline to a pupil and brow',
    description: 'Mark the corners, join them with two deliberate curves and place the pupil. Compare variants with a credited reference.',
    art: <g stroke="#763827" fill="none" strokeWidth="3" strokeLinecap="round">
      <circle cx="27" cy="98" r="2" fill="#763827" /><circle cx="95" cy="98" r="2" fill="#763827" />
      <path d="M138 98q36-42 72 0-37 23-72 0zm110 0q36-42 78 0-41 23-78 0zm-2-23q33-35 84-13m-88 68q27 12 49-4" />
      <ellipse cx="291" cy="92" rx="9" ry="11" fill="#763827" />
      <path d="M109 98h13m-5-5 5 5-5 5m103-5h13m-5-5 5 5-5 5" strokeWidth="2" />
    </g>,
  },
  kalamkari: {
    label: 'First guide points, then alternating leaf shapes on a curved stem, then interior lines',
    description: 'Space the leaf bases along one flowing stem and alternate the direction of the leaves.',
    art: <g stroke="#653b36" fill="none" strokeWidth="2.5">
      <path d="M30 104q70-48 150 0t150 0" strokeDasharray="3 9" />
      <path d="M27 121q78-59 152-18t153-6M78 94q-10-45 23-61 8 35-23 61zm39-7q24 0 32 39-34-7-32-39zm51 10q7-42 48-47-7 37-48 47zm56 22q14 23 52 22-16-31-52-22zm55-2q7-35 43-49-6 39-43 49z" />
      <path d="M78 94l20-48m19 41 26 31m25-21 38-36m18 58 40 17m15-19 33-37" stroke="#947051" />
    </g>,
  },
  pottery: {
    label: 'A ball, a thumb indentation, and a widened pot in cross section',
    description: 'Leave clay under the indentation. Widen by pinching around the rim in small turns.',
    art: <g stroke="#783f2c" strokeWidth="3" fill="#cc845e" strokeLinejoin="round">
      <circle cx="62" cy="101" r="35" /><path d="M132 86q8-22 31-25 2 29 14 37 12-9 16-37 23 3 30 25l-5 27q-6 27-40 28-34-1-41-27zM249 83h12q5 32 31 32t31-32h12q-5 56-43 56t-43-56z" />
      <path d="M176 39v30m-7-8 7 8 7-8" fill="none" />
    </g>,
  },
}

export function TechniqueDiagram({ artForm }: { artForm: string }) {
  const example = examples[artForm]
  if (!example) return null
  return <figure className="overflow-hidden border border-parchment-300 bg-parchment-50">
    <svg viewBox="0 0 360 180" role="img" aria-label={example.label} className={`block w-full ${artForm === 'warli' ? 'bg-[#863c27]' : 'bg-parchment-200'}`}>{example.art}</svg>
    <figcaption className="p-4 text-sm text-muted"><strong>Original teaching diagram.</strong> {example.description}</figcaption>
  </figure>
}
