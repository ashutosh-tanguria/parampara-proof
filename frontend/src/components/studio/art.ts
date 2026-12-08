export const WIDTH = 400
export const HEIGHT = 260
export const PALETTE = [
  ['Ink', '#29392d'], ['Madder', '#963e28'], ['Ochre', '#d69c43'],
  ['Indigo', '#25476b'], ['Ivory', '#fff4d6'], ['Leaf', '#7d8b58'],
] as const
export const ground = (art: string) => art === 'warli' ? '#793b2b' : '#fff8e8'
export const line = (art: string) => art === 'warli' ? '#fff1d3' : '#563224'

export interface ProjectStep {
  id: string
  title: string
  instruction: string
  pitfall: string
  check: string
  path: string
  fill: string | null
}

export interface Project {
  id: string
  art_form: string
  title: string
  minutes: number
  materials: string[]
  objective: string
  steps: ProjectStep[]
  version: number
  difficulty: string
  author: string
  review: string
  context: string
  sources: { title: string; url: string }[]
  mode: 'physical' | 'drawing'
}

export function downloadArtwork(blob: Blob, filename: string) {
  const link = document.createElement('a')
  link.href = URL.createObjectURL(blob)
  link.download = filename
  link.click()
  window.setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}
