import { useParams } from 'react-router-dom'
import { ProductData, ProductPage } from '../components/ProductUI'
import { Button } from '../components/ui/basic'
import { useApi } from '../lib/hooks'
import { displayStatus, panel } from '../lib/product'
import { RecordDetails, type RecordView } from './RecordsPage'

export default function VerifyPage() {
  const { id = '' } = useParams()
  const data = useApi<RecordView>(`/api/trust/verify/${encodeURIComponent(id)}`)
  return <ProductPage title="Verify an application record">
    <ProductData result={data}>{(item) => <section className={panel}>
      <h2 className="text-2xl font-semibold capitalize">{displayStatus(item.kind)}</h2>
      <RecordDetails item={item} />
      <p className="my-2 text-sm">Public verification confirms the status and scope of this Parampara Proof record. Geographical origin and artwork authenticity are outside its scope.</p>
      <Button className="no-print mt-2" onClick={() => window.print()}>Print verification record</Button>
    </section>}</ProductData>
  </ProductPage>
}
