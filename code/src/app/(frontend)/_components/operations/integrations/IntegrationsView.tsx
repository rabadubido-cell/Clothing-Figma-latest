import { AlertTriangle } from 'lucide-react'
import { type OperationsData } from '@/backend/operations/data'
import { human, Status } from '../WorkspacePrimitives'

export function IntegrationsView({
  data,
  onNotice,
  readOnly,
}: {
  data: OperationsData
  onNotice: (message: string) => void
  readOnly: boolean
}) {
  return (
    <div className="space-y-6">
      <div className="prototype-warning">
        <AlertTriangle aria-hidden="true" size={18} />
        <div>
          <strong>Prototype connection states</strong>
          <p>
            No external platform is connected, authenticating, or syncing. All statuses and history
            are demo data.
          </p>
        </div>
      </div>
      <div className="integration-grid">
        {data.integrations.map((integration) => (
          <section className="integration-card" key={integration.id}>
            <div className="flex items-start justify-between gap-3">
              <span className="integration-logo">{integration.name.slice(0, 2).toUpperCase()}</span>
              <Status value={integration.status} />
            </div>
            <h2>{integration.name}</h2>
            <p>{human(integration.category)} · Prototype only</p>
            <div className="mt-5 border-t border-slate-100 pt-4">
              <span className="text-[11px] font-medium text-slate-400">Mock sync history</span>
              <p className="mt-1 text-xs leading-5 text-slate-600">{integration.result}</p>
              {integration.error && (
                <p className="mt-2 rounded-md bg-red-50 p-2 text-xs leading-5 text-red-700">
                  {integration.error}
                </p>
              )}
            </div>
            {!readOnly && (
              <button
                className="secondary-button mt-4 w-full justify-center"
                onClick={() =>
                  onNotice(`${integration.name}: prototype state only; no connection attempted.`)
                }
              >
                {integration.status === 'not-connected' ? 'View demo setup' : 'View demo history'}
              </button>
            )}
          </section>
        ))}
      </div>
    </div>
  )
}
