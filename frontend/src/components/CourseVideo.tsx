import { useState } from 'react'
import { Play } from 'lucide-react'
import { Button } from './ui/basic'

export function CourseVideo({ videoId, title, credit, start, end }: { videoId: string; title: string; credit: string; start?: number | null; end?: number | null }) {
  const [loaded, setLoaded] = useState(false)
  const query = new URLSearchParams({ autoplay: '1' })
  if (start != null) query.set('start', String(start))
  if (end != null) query.set('end', String(end))
  return <figure className="space-y-2">
    {loaded ? <iframe className="aspect-video w-full rounded-card"
      src={`https://www.youtube-nocookie.com/embed/${videoId}?${query}`} title={title} allow="autoplay; encrypted-media; picture-in-picture"
      allowFullScreen referrerPolicy="strict-origin-when-cross-origin" /> : <div className="grid min-h-36 place-content-center gap-2 rounded-card bg-forest p-4 text-center text-white">
      <p className="text-sm">Loads from YouTube when you choose to play.</p>
      <Button onClick={() => setLoaded(true)}><Play size={16} aria-hidden="true" /> Load video from YouTube</Button>
    </div>}
    <figcaption className="text-sm text-muted">{credit} · YouTube</figcaption>
  </figure>
}
