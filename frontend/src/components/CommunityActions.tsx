import { useState } from 'react'
import { useAuth } from '../lib/auth'
import { useApi } from '../lib/hooks'
import { field, useProductAction } from '../lib/product'
import type { CommunityPost } from '../types'
import { ProductData } from './ProductUI'
import { ReportContent } from './ReportContent'
import { Button } from './ui/basic'

type Comment = { id: number; user_id: number; display_name: string; body: string }

export function CommunityActions({ post, refresh }: { post: CommunityPost; refresh: () => void }) {
  const { user } = useAuth()
  const [expanded, open] = useState(false)
  const base = `/api/community/${post.id}`
  const results = useApi<{ comments: Comment[] }>(expanded ? `${base}/comments?account=${user?.id ?? 'guest'}` : null)
  const action = useProductAction(() => { results.reload(); refresh() })
  return <div className="mt-2 text-sm">
    <details onToggle={(event) => open(event.currentTarget.open)}>
      <summary className="min-h-11 cursor-pointer py-2">Comments</summary>
      {expanded && <ProductData result={results}>{({ comments }) => comments.length ? <ul className="space-y-2">
        {comments.map((comment) => <li key={comment.id} className="break-words"><strong>{comment.display_name}</strong> · {comment.body}
          {user?.id === comment.user_id && <Button className="ml-1" variant="ghost" disabled={action.pending}
            onClick={() => void action.send(`${base}/comments/${comment.id}`, 'DELETE')}>Remove comment</Button>}
        </li>)}
      </ul> : <p>No comments yet.</p>}</ProductData>}
      {user && <form className="mt-2 space-y-2" onSubmit={async (event) => {
        event.preventDefault()
        const form = event.currentTarget
        if (await action.send(`${base}/comments`, 'POST', { body: new FormData(form).get('body') })) form.reset()
      }}>
        <label>Comment<textarea className={field} name="body" required minLength={2} maxLength={500} /></label>
        <Button type="submit" disabled={action.pending}>Post comment</Button>
      </form>}
    </details>
    <div className="flex flex-wrap gap-1">
      {user && <Button variant="ghost" disabled={action.pending}
        onClick={() => void action.send(`/api/community/preferences/saved/${post.id}/${post.saved_by_me ? 'remove' : 'add'}`, 'PUT')}>
        {post.saved_by_me ? 'Unsave post' : 'Save post'}</Button>}
      {post.is_mine && !post.is_sample && <Button variant="ghost" disabled={action.pending} onClick={() => {
        if (window.confirm('Remove this community post?')) void action.send(base, 'DELETE')
      }}>Remove post</Button>}
    </div>
    {user && !post.is_mine && <details>
      <summary className="min-h-11 cursor-pointer py-2">Post options</summary>
      <Button variant="ghost" disabled={action.pending} onClick={() => void action.send(`/api/community/preferences/muted/${post.id}/add`, 'PUT')}>Mute post</Button>
      {post.author_id && <Button variant="ghost" disabled={action.pending} onClick={() => void action.send(`/api/community/preferences/blocked/${post.author_id}/add`, 'PUT')}>Block author</Button>}
      <ReportContent resource="community" id={post.id} />
    </details>}
    <p role="status">{action.notice}</p>
  </div>
}

export function CommunityPreferences({ refresh }: { refresh: () => void }) {
  const { user } = useAuth()
  const [open, setOpen] = useState(false)
  const result = useApi<{ preferences: { kind: string; value: string }[] }>(open && user ? `/api/community/preferences?account=${user.id}` : null)
  const action = useProductAction(() => { result.reload(); refresh() })
  if (!user) return null
  return <details className="mb-3" onToggle={(event) => setOpen(event.currentTarget.open)}>
    <summary className="min-h-11 cursor-pointer py-2">Muted posts and blocked members</summary>
    {open && <ProductData result={result}>{({ preferences }) =>
      <ul>{preferences.filter((item) => item.kind !== 'saved').map((item) => <li className="flex items-center gap-3" key={`${item.kind}-${item.value}`}>
        <span>{item.kind === 'blocked' ? 'Member' : 'Post'} {item.value}</span>
        <Button variant="ghost" disabled={action.pending}
          onClick={() => void action.send(`/api/community/preferences/${item.kind}/${item.value}/remove`, 'PUT')}>Restore</Button>
      </li>)}</ul>
    }</ProductData>}
    <p role="status">{action.notice}</p>
  </details>
}
