import { Link } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { useApi } from '../lib/hooks'
import { field, useProductAction } from '../lib/product'
import { Button } from './ui/basic'
import { ReportContent } from './ReportContent'

type Availability = { available: number; seller_approved: boolean; checkout: string; feedback: { rating: number; comment: string }[] }

export function ListingCommerce({ id, owner }: { id: number; owner: number }) {
  const { user } = useAuth()
  const stock = useApi<Availability>(`/api/shop/listings/${id}`)
  const action = useProductAction(stock.reload)
  const item = stock.data
  if (!item) return null
  return <section className="mt-5 border-t border-ochre pt-4">
    <p>{item.seller_approved ? 'Platform-approved seller' : 'Seller review unavailable'}</p>
    {item.seller_approved && <p className="text-sm">{item.available} available</p>}
    {user?.id === owner && item.seller_approved && <form className="my-3 flex flex-wrap items-end gap-2" onSubmit={(event) => {
      event.preventDefault()
      void action.send(`/api/shop/listings/${id}/stock`, 'PUT', { available: Number(new FormData(event.currentTarget).get('stock')) })
    }}>
      <label>Available stock<input className={field} type="number" name="stock" min={0} max={1000000} defaultValue={item.available} required /></label>
      <Button type="submit" disabled={action.pending}>Update stock</Button>
    </form>}
    {user && user.id !== owner && <div className="mt-2 flex flex-wrap items-end gap-3">
      {item.checkout !== 'disabled' && item.available > 0 && <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => {
        event.preventDefault()
        void action.send(`/api/shop/cart/${id}`, 'PUT', { quantity: Number(new FormData(event.currentTarget).get('quantity')) }, 'Added to your test cart.')
      }}>
        <label>Quantity<input className={field + ' max-w-24'} type="number" name="quantity" min={1} max={Math.min(20, item.available)} defaultValue={1} required /></label>
        <Button disabled={action.pending} type="submit">Add to cart</Button>
      </form>}
      <Button variant="outline" disabled={action.pending} onClick={() => void action.send(`/api/shop/saved/${id}/save`, 'PUT', undefined, 'Listing saved.')}>Save listing</Button>
      <Link className="inline-flex min-h-11 items-center underline" to="/orders">View cart</Link>
    </div>}
    {!!item.feedback.length && <details className="mt-3"><summary className="min-h-11 cursor-pointer py-2">Test-order feedback</summary>
      <ul className="space-y-2">{item.feedback.map((entry, index) => <li key={index}>{entry.rating}/5 · {entry.comment}</li>)}</ul>
    </details>}
    <p role="status">{action.notice}</p>
    <ReportContent resource="listing" id={id} />
  </section>
}
