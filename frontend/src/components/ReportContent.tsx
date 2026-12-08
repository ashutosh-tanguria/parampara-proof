import { useAuth } from '../lib/auth'
import { field, useProductAction } from '../lib/product'
import { Button } from './ui/basic'

export function ReportContent({ resource, id }: { resource: 'artisan' | 'listing' | 'workshop' | 'community'; id: string | number }) {
  const { user } = useAuth()
  const action = useProductAction()
  if (!user) return null
  return <details className="mt-2">
    <summary className="min-h-11 cursor-pointer py-2 text-sm">Report this {resource === 'community' ? 'post' : resource}</summary>
    <form className="max-w-sm space-y-2" onSubmit={(event) => {
      event.preventDefault()
      const data = new FormData(event.currentTarget)
      void action.send('/api/trust/reports', 'POST', { resource_type: resource, resource_id: String(id),
        category: data.get('category'), detail: data.get('detail') }, 'Report sent for moderation.')
    }}>
      <label>Reason<select className={field} name="category">
        <option value="copyright">Copyright</option><option value="impersonation">Impersonation</option>
        <option value="harassment">Harassment</option><option value="authenticity">Misleading authenticity claims</option>
        <option value="inappropriate">Inappropriate content</option><option value="fraud">Fraud</option><option value="spam">Spam</option>
      </select></label>
      <label>Details<textarea className={field} name="detail" minLength={3} maxLength={1000} required /></label>
      <Button type="submit" disabled={action.pending}>Send report</Button>
      <p role="status">{action.notice}</p>
    </form>
  </details>
}
