import { useRef } from 'react'
import { Link } from 'react-router-dom'
import { ProductAccount, ProductData, ProductPage } from '../components/ProductUI'
import { Button } from '../components/ui/basic'
import { useAuth } from '../lib/auth'
import { useApi } from '../lib/hooks'
import { displayStatus, field, panel, rupees, useProductAction } from '../lib/product'
import { useLanguage } from '../lib/language'

type Cart = { items: { listing_id: number; title: string; quantity: number; unit_price: number; available: number }[]; saved: { id: number; title: string }[]; subtotal: number }
type Item = { listing_id: number; title: string; quantity: number; unit_price: number; fulfillment: string }
type Order = { id: string; items: Item[]; state: string; mode: string; subtotal: number; tax: number; fees: number; gateway_url?: string; course?: { course_id: string; title: string }; workshop?: { workshop_id: number; title: string } }
type SellerLine = Item & { order_id: string; state: string; mode: string }
const testState = (state: string) => displayStatus(state)

export default function OrdersPage() {
  const { user } = useAuth()
  const { t } = useLanguage()
  const account = user ? `?account=${user.id}` : ''
  const cart = useApi<Cart>(user ? '/api/shop/cart' + account : null)
  const orders = useApi<{ orders: Order[]; seller: SellerLine[] }>(user ? '/api/shop/orders' + account : null)
  const status = useApi<{ checkout: string }>('/api/shop/status')
  const action = useProductAction(() => { cart.reload(); orders.reload() })
  const retryKey = useRef('')
  return <ProductPage title={t('Orders')}>
    <p className="text-muted">Sandbox orders use test payments only. Checkout is {status.data?.checkout === 'disabled' ? 'disabled' : status.data ? 'available in test mode' : 'being checked'}.</p>
    <p role="status">{action.notice}</p>
    <ProductAccount>
      <section className={panel}>
        <h2 className="text-2xl font-semibold">Cart</h2>
        <ProductData result={cart}>{({ items, saved, subtotal }) => <>
          {items.length ? <ul className="my-3 divide-y divide-ochre">{items.map((item) => <li className="flex flex-wrap items-center gap-3 py-3" key={item.listing_id}>
            <Link className="font-semibold underline" to={`/marketplace/${item.listing_id}`}>{item.title}</Link>
            <span>{rupees(item.unit_price)} × {item.quantity} · {item.available} available</span>
            <Button variant="outline" disabled={action.pending} onClick={() => void action.send(`/api/shop/cart/${item.listing_id}`, 'PUT', { quantity: 0 })}>Remove</Button>
          </li>)}</ul> : <p className="my-3">Your cart is empty. <Link className="underline" to="/marketplace">Browse listings</Link></p>}
          {!!items.length && <div className="flex flex-wrap items-center gap-4">
            <strong>Subtotal {rupees(subtotal)}</strong>
            <Button disabled={action.pending || !status.data || status.data.checkout === 'disabled'} onClick={async () => {
              retryKey.current ||= window.crypto.randomUUID()
              if (await action.send('/api/shop/orders', 'POST', { idempotency_key: retryKey.current }, 'Test order reserved. Continue below.')) retryKey.current = ''
            }}>Reserve sandbox order</Button>
          </div>}
          {!!saved.length && <><h3 className="mt-4 text-lg font-semibold">Saved listings</h3><ul>{saved.map((item) => <li key={item.id} className="flex flex-wrap items-center gap-3">
            <Link className="underline" to={`/marketplace/${item.id}`}>{item.title}</Link>
            <Button variant="ghost" disabled={action.pending} onClick={() => void action.send(`/api/shop/saved/${item.id}/remove`, 'PUT')}>Remove saved listing</Button>
          </li>)}</ul></>}
        </>}</ProductData>
      </section>
      <h2 className="text-2xl font-semibold">Order history</h2>
      <ProductData result={orders}>{({ orders: history, seller }) => <>
        {history.length ? <ul className="grid gap-3 md:grid-cols-2">{history.map((order) => {
          const run = (operation: string) => void action.send(`/api/shop/orders/${order.id}/${operation}`, 'POST')
          return <li className={panel} key={order.id}>
            <h3 className="text-lg font-semibold">Order {order.id.slice(0, 8)} · {testState(order.state)}</h3>
            <p>Subtotal {rupees(order.subtotal)} · Tax {rupees(order.tax)} · Fees {rupees(order.fees)}</p>
            {order.course && <p className="my-3"><Link className="editorial-link" to={`/courses/${order.course.course_id}`}>{order.course.title}</Link> · Course</p>}
            {order.workshop && <p className="my-3"><Link className="editorial-link" to="/workshops">{order.workshop.title}</Link> · Session</p>}
            <ul className="my-3 space-y-2">{order.items.map((item) => <li key={item.listing_id}>
              {item.title} × {item.quantity} · {displayStatus(item.fulfillment)}
              {item.fulfillment === 'completed' && order.state === 'sandbox_paid' && <details>
                <summary className="min-h-11 cursor-pointer py-2">Review test order item</summary>
                <form className="space-y-2" onSubmit={(event) => {
                  event.preventDefault()
                  const data = new FormData(event.currentTarget)
                  void action.send(`/api/shop/orders/${order.id}/feedback/${item.listing_id}`, 'PUT',
                    { rating: Number(data.get('rating')), comment: data.get('comment') })
                }}>
                  <label>Rating (1–5)<input className={field} type="number" name="rating" min={1} max={5} required /></label>
                  <label>Comment<textarea className={field} name="comment" maxLength={500} /></label>
                  <Button type="submit" disabled={action.pending}>Save test review</Button>
                </form>
              </details>}
            </li>)}</ul>
            <div className="flex flex-wrap gap-2">
              {order.state === 'pending' && order.mode === 'local_test' && <>
                <Button disabled={action.pending} onClick={() => run('local-pay')}>Simulate test payment</Button>
                <Button disabled={action.pending} variant="outline" onClick={() => run('cancel')}>Cancel reservation</Button>
              </>}
              {order.state === 'pending' && order.mode === 'razorpay_test' && (order.gateway_url
                ? <a className="inline-flex min-h-11 items-center underline" href={order.gateway_url} rel="noreferrer">Open Razorpay test checkout</a>
                : <Button disabled={action.pending} onClick={() => run('gateway-link')}>Create Razorpay test link</Button>)}
              {order.state === 'pending' && order.mode === 'razorpay_test' && order.gateway_url &&
                <Button disabled={action.pending} variant="outline" onClick={() => run('reconcile')}>Check test payment status</Button>}
              {order.state === 'sandbox_paid' && <Button disabled={action.pending} variant="outline" onClick={() => run('refund')}>Request test refund</Button>}
            </div>
          </li>
        })}</ul> : <p>Your test orders will appear here.</p>}
        {!!seller.length && <section className={panel}>
          <h2 className="text-2xl font-semibold">Seller orders</h2>
          <ul>{seller.map((item) => <li key={`${item.order_id}-${item.listing_id}`} className="mt-2 flex flex-wrap items-center gap-3">
            <span>{item.title} × {item.quantity} · {testState(item.state)} · {displayStatus(item.fulfillment)}</span>
            {item.state === 'sandbox_paid' && item.fulfillment === 'pending' && <Button disabled={action.pending} variant="outline"
              onClick={() => void action.send(`/api/shop/orders/${item.order_id}/items/${item.listing_id}/complete`, 'POST')}>Complete test item</Button>}
          </li>)}</ul>
        </section>}
      </>}</ProductData>
    </ProductAccount>
  </ProductPage>
}
