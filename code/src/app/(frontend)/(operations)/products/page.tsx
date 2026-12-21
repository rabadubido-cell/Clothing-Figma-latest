import { ProductsWorkspace } from '../../_components/operations/products/ProductsWorkspace'
import { WorkspaceRoute } from '../_shared/WorkspaceRoute'

export default function ProductsPage() {
  return (
    <WorkspaceRoute section="products">
      <ProductsWorkspace />
    </WorkspaceRoute>
  )
}
