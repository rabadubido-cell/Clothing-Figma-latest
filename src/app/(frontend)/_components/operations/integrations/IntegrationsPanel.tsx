'use client'

import { Link2, Plus, RefreshCw, Trash2 } from 'lucide-react'
import { useRouter } from 'next/navigation'
import { useState } from 'react'
import type { OperationsData } from '@/backend/operations/data'
import { FormModal } from '../FormModal'

type Props = {
  data: OperationsData
  role: string
  onComplete: (message: string) => void
}

async function runOperation(body: Record<string, unknown>) {
  const response = await fetch('/api/app/operations', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const result = (await response.json()) as { error?: string; result?: Record<string, unknown> }
  if (!response.ok) throw new Error(result.error ?? 'Unable to complete the integration action.')
  return result.result
}

const formatDate = (value: string | null) =>
  value
    ? new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(
        new Date(value),
      )
    : 'Never'

export function IntegrationsPanel({ data, role, onComplete }: Props) {
  const router = useRouter()
  const [error, setError] = useState('')
  const [pending, setPending] = useState('')
  const [modes, setModes] = useState<Record<string, string>>(
    Object.fromEntries(data.integrations.map((item) => [item.provider, item.mode])),
  )
  const [provider, setProvider] = useState('tiktok-shop')
  const [variantId, setVariantId] = useState(data.variants[0]?.id ?? '')
  const [externalProductId, setExternalProductId] = useState('')
  const [externalSku, setExternalSku] = useState('')
  const [connectionForm, setConnectionForm] = useState<{
    id: string
    provider: string
    displayName: string
    externalAccountId: string
    scopes: string
  } | null>(null)
  const [eventView, setEventView] = useState<OperationsData['webhookEvents'][number] | null>(null)
  const [testResult, setTestResult] = useState('')

  const canConnect = ['administrator', 'manager'].includes(role)
  const canMap = ['administrator', 'manager', 'inventory'].includes(role)

  async function act(key: string, body: Record<string, unknown>, message: string) {
    if (pending) return false
    setPending(key)
    setError('')
    try {
      await runOperation(body)
      onComplete(message)
      router.refresh()
      return true
    } catch (actionError) {
      setError(actionError instanceof Error ? actionError.message : 'Unable to continue.')
      return false
    } finally {
      setPending('')
    }
  }

  async function saveConnection() {
    if (!connectionForm) return
    const ok = connectionForm.id
      ? await act(
          'update-connection',
          {
            action: 'update-integration-connection',
            connectionId: connectionForm.id,
            displayName: connectionForm.displayName,
            externalAccountId: connectionForm.externalAccountId,
            scopes: connectionForm.scopes.split(',').map((scope) => scope.trim()).filter(Boolean),
          },
          'Connection updated.',
        )
      : await act(
          'create-connection',
          {
            action: 'create-integration-connection',
            provider: connectionForm.provider,
            displayName: connectionForm.displayName,
            externalAccountId: connectionForm.externalAccountId,
            scopes: connectionForm.scopes.split(',').map((scope) => scope.trim()).filter(Boolean),
          },
          'Connection added.',
        )
    if (ok) setConnectionForm(null)
  }

  async function testConnection(provider: string) {
    if (pending) return
    setPending(`test-${provider}`)
    setError('')
    setTestResult('')
    try {
      const result = await runOperation({ action: 'test-integration-connection', provider })
      setTestResult(`${provider}: ${String(result?.message ?? 'Test complete.')}`)
    } catch (testError) {
      setError(testError instanceof Error ? testError.message : 'Unable to test this connection.')
    } finally {
      setPending('')
    }
  }

  async function saveMapping() {
    await act(
      'save-mapping',
      {
        action: 'upsert-channel-mapping',
        provider,
        variantId,
        externalProductId,
        externalSku,
      },
      'Channel product mapping saved.',
    )
    setExternalProductId('')
    setExternalSku('')
  }

  return (
    <div className="space-y-6">
      {error && <p className="form-error">{error}</p>}
      <section className="surface">
        <div className="section-heading">
          <div>
            <h2>Connections</h2>
            <p>
              Integrations run in simulated mode. Live mode stays unavailable until provider
              adapters are enabled; simulation remains the manual fallback.
            </p>
          </div>
          {canConnect && (
            <button
              className="primary-button"
              onClick={() =>
                setConnectionForm({
                  id: '',
                  provider: 'tiktok-shop',
                  displayName: '',
                  externalAccountId: '',
                  scopes: '',
                })
              }
              type="button"
            >
              <Plus size={15} /> Add connection
            </button>
          )}
        </div>
        {testResult && <p className="form-success mx-5">{testResult}</p>}
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Provider</th>
                <th>Category</th>
                <th>Status</th>
                <th>Mode</th>
                <th>Result</th>
                <th>Action</th>
              </tr>
            </thead>
            <tbody>
              {data.integrations.map((integration) => (
                <tr key={integration.id}>
                  <td>
                    <strong>{integration.name}</strong>
                    <small>{integration.provider}</small>
                  </td>
                  <td>{integration.category}</td>
                  <td>
                    <span
                      className={`status ${
                        integration.status === 'connected' ? 'status-green' : 'status-neutral'
                      }`}
                    >
                      {integration.status}
                    </span>
                  </td>
                  <td>
                    <select
                      aria-label={`Mode for ${integration.name}`}
                      className="field max-w-32"
                      disabled={!canConnect || pending !== ''}
                      onChange={(event) =>
                        setModes((current) => ({
                          ...current,
                          [integration.provider]: event.target.value,
                        }))
                      }
                      value={modes[integration.provider] ?? integration.mode}
                    >
                      <option value="simulated">Simulated</option>
                      <option disabled value="live">
                        Live (unavailable)
                      </option>
                    </select>
                  </td>
                  <td>{integration.result}</td>
                  <td>
                    {canConnect ? (
                      <>
                        <button
                          className="text-action"
                          disabled={pending !== ''}
                          onClick={() => void testConnection(integration.provider)}
                          type="button"
                        >
                          Test
                        </button>
                        <button
                          className="text-action ml-2"
                          onClick={() =>
                            setConnectionForm({
                              id: integration.id,
                              provider: integration.provider,
                              displayName: integration.name,
                              externalAccountId: '',
                              scopes: '',
                            })
                          }
                          type="button"
                        >
                          Edit
                        </button>
                        <button
                          className="text-action ml-2"
                          disabled={pending !== ''}
                          onClick={() =>
                            void act(
                              `connect-${integration.id}`,
                              {
                                action: 'set-integration-connection',
                                provider: integration.provider,
                                connected: integration.status !== 'connected',
                                mode: modes[integration.provider] ?? integration.mode,
                              },
                              `${integration.name} ${
                                integration.status === 'connected' ? 'disconnected' : 'connected'
                              }.`,
                            )
                          }
                          type="button"
                        >
                          {integration.status === 'connected' ? 'Disconnect' : 'Connect'}
                        </button>
                      </>
                    ) : (
                      'Manager only'
                    )}
                  </td>
                </tr>
              ))}
              {!data.integrations.length && (
                <tr>
                  <td colSpan={6}>No integration providers configured.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="surface">
        <div className="section-heading">
          <div>
            <h2>Channel product mappings</h2>
            <p>Map an internal variant to its external product and SKU before syncing channels.</p>
          </div>
        </div>
        {canMap && data.variants.length > 0 && (
          <form
            className="grid gap-4 border-b border-slate-100 p-5 sm:grid-cols-2 xl:grid-cols-5"
            onSubmit={(event) => {
              event.preventDefault()
              void saveMapping()
            }}
          >
            <label>
              <span className="form-label">Provider</span>
              <select
                className="field"
                onChange={(event) => setProvider(event.target.value)}
                value={provider}
              >
                <option value="tiktok-shop">TikTok Shop</option>
              </select>
            </label>
            <label>
              <span className="form-label">Variant</span>
              <select
                className="field"
                onChange={(event) => setVariantId(event.target.value)}
                value={variantId}
              >
                {data.variants.map((variant) => (
                  <option key={variant.id} value={variant.id}>
                    {variant.sku} — {variant.product}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="form-label">External product ID</span>
              <input
                className="field"
                onChange={(event) => setExternalProductId(event.target.value)}
                required
                value={externalProductId}
              />
            </label>
            <label>
              <span className="form-label">External SKU</span>
              <input
                className="field"
                onChange={(event) => setExternalSku(event.target.value)}
                required
                value={externalSku}
              />
            </label>
            <div className="flex items-end">
              <button className="primary-button" disabled={pending !== '' || !variantId} type="submit">
                <Plus size={15} /> Save mapping
              </button>
            </div>
          </form>
        )}
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Variant</th>
                <th>Provider</th>
                <th>External product</th>
                <th>External SKU</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {data.channelMappings.map((mapping) => (
                <tr key={mapping.id}>
                  <td>
                    <strong>{mapping.sku}</strong>
                    <small>{mapping.product}</small>
                  </td>
                  <td>{mapping.provider}</td>
                  <td>{mapping.externalProductId}</td>
                  <td>{mapping.externalSku}</td>
                  <td>
                    {canMap && (
                      <button
                        className="text-action mr-2"
                        onClick={() => {
                          setProvider(mapping.provider)
                          setVariantId(mapping.variantId)
                          setExternalProductId(mapping.externalProductId)
                          setExternalSku(mapping.externalSku)
                        }}
                        type="button"
                      >
                        Edit
                      </button>
                    )}
                    {canMap && (
                      <button
                        aria-label={`Delete mapping for ${mapping.sku}`}
                        className="icon-button"
                        disabled={pending !== ''}
                        onClick={() =>
                          void act(
                            `delete-mapping-${mapping.id}`,
                            { action: 'delete-channel-mapping', mappingId: mapping.id },
                            'Channel mapping removed.',
                          )
                        }
                        type="button"
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {!data.channelMappings.length && (
                <tr>
                  <td colSpan={5}>No channel mappings yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="surface">
        <div className="section-heading">
          <div>
            <h2>Email outbox</h2>
            <p>Order status emails are queued transactionally with the order change.</p>
          </div>
          {canConnect && (
            <button
              className="secondary-button"
              disabled={pending !== ''}
              onClick={() =>
                void act(
                  'process-outbox',
                  { action: 'process-email-outbox' },
                  'Queued emails processed in simulated mode.',
                )
              }
              type="button"
            >
              {pending === 'process-outbox' ? (
                <RefreshCw className="animate-spin" size={15} />
              ) : (
                <Link2 size={15} />
              )}
              Process queued
            </button>
          )}
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Recipient</th>
                <th>Subject</th>
                <th>Template</th>
                <th>Status</th>
                <th>Queued</th>
                <th>Sent</th>
              </tr>
            </thead>
            <tbody>
              {data.emailOutbox.map((email) => (
                <tr key={email.id}>
                  <td>{email.toEmail}</td>
                  <td>{email.subject}</td>
                  <td>{email.template}</td>
                  <td>
                    <span className="status status-neutral">{email.status}</span>
                    {email.error && <small>{email.error}</small>}
                  </td>
                  <td>{formatDate(email.createdAt)}</td>
                  <td>{formatDate(email.sentAt)}</td>
                </tr>
              ))}
              {!data.emailOutbox.length && (
                <tr>
                  <td colSpan={6}>No queued emails yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section className="surface">
        <div className="section-heading">
          <div>
            <h2>Webhook events</h2>
            <p>
              Inbound payment, courier, and channel events are stored once per provider event ID
              after signature verification.
            </p>
          </div>
          {canConnect && (
            <button
              className="secondary-button"
              disabled={pending !== ''}
              onClick={() =>
                void act(
                  'simulate-webhook',
                  { action: 'simulate-webhook-event' },
                  'Sample webhook event added.',
                )
              }
              type="button"
            >
              <Plus size={15} /> Simulate event
            </button>
          )}
        </div>
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Provider</th>
                <th>Event type</th>
                <th>Status</th>
                <th>Signature</th>
                <th>Received</th>
                <th>Error</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {data.webhookEvents.map((event) => (
                <tr key={event.id}>
                  <td>{event.provider}</td>
                  <td>{event.eventType}</td>
                  <td>
                    <span className="status status-neutral">{event.status}</span>
                  </td>
                  <td>{event.signatureValid ? 'Valid' : 'Invalid'}</td>
                  <td>{formatDate(event.receivedAt)}</td>
                  <td>{event.error ?? ''}</td>
                  <td>
                    <button
                      className="text-action"
                      onClick={() => setEventView(event)}
                      type="button"
                    >
                      View
                    </button>
                    {event.status !== 'processed' && (
                      <button
                        className="text-action ml-2"
                        disabled={pending !== ''}
                        onClick={() =>
                          void act(
                            `retry-${event.id}`,
                            { action: 'retry-webhook-event', eventId: event.id },
                            'Webhook event queued for retry.',
                          )
                        }
                        type="button"
                      >
                        Retry
                      </button>
                    )}
                  </td>
                </tr>
              ))}
              {!data.webhookEvents.length && (
                <tr>
                  <td colSpan={7}>No webhook events received yet.</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {connectionForm && (
        <FormModal
          onClose={() => setConnectionForm(null)}
          title={connectionForm.id ? 'Edit connection' : 'Add connection'}
        >
          <form
            className="space-y-3"
            onSubmit={(event) => {
              event.preventDefault()
              void saveConnection()
            }}
          >
            {error && <p className="form-error">{error}</p>}
            {!connectionForm.id && (
              <label>
                <span className="form-label">Provider</span>
                <select
                  className="field"
                  onChange={(event) =>
                    setConnectionForm({ ...connectionForm, provider: event.target.value })
                  }
                  value={connectionForm.provider}
                >
                  <option value="tiktok-shop">TikTok Shop</option>
                  <option value="payment">Payment gateway</option>
                  <option value="courier">Courier</option>
                </select>
              </label>
            )}
            <label>
              <span className="form-label">Display name</span>
              <input
                className="field"
                onChange={(event) =>
                  setConnectionForm({ ...connectionForm, displayName: event.target.value })
                }
                required
                value={connectionForm.displayName}
              />
            </label>
            <label>
              <span className="form-label">External account ID (optional)</span>
              <input
                className="field"
                onChange={(event) =>
                  setConnectionForm({ ...connectionForm, externalAccountId: event.target.value })
                }
                value={connectionForm.externalAccountId}
              />
            </label>
            <label>
              <span className="form-label">Scopes (comma separated, optional)</span>
              <input
                className="field"
                onChange={(event) =>
                  setConnectionForm({ ...connectionForm, scopes: event.target.value })
                }
                placeholder="orders.read, products.read"
                value={connectionForm.scopes}
              />
            </label>
            <p className="text-xs leading-5 text-slate-500">
              API keys and secrets are configured server-side through environment variables - never
              stored in the database. Ask an administrator to set the provider&apos;s key in the
              deployment environment, then connect here.
            </p>
            <div className="flex justify-end gap-2">
              <button
                className="secondary-button"
                onClick={() => setConnectionForm(null)}
                type="button"
              >
                Cancel
              </button>
              <button className="primary-button" disabled={pending !== ''} type="submit">
                {connectionForm.id ? 'Save changes' : 'Add connection'}
              </button>
            </div>
          </form>
        </FormModal>
      )}

      {eventView && (
        <FormModal
          onClose={() => setEventView(null)}
          subtitle={`${eventView.provider} · ${eventView.eventType}`}
          title="Webhook event"
        >
          <dl className="space-y-2 text-sm">
            <div>
              <dt className="text-slate-500">Status</dt>
              <dd className="font-medium">{eventView.status}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Signature</dt>
              <dd className="font-medium">{eventView.signatureValid ? 'Valid' : 'Invalid'}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Received</dt>
              <dd className="font-medium">{formatDate(eventView.receivedAt)}</dd>
            </div>
            {eventView.error && (
              <div>
                <dt className="text-slate-500">Error</dt>
                <dd className="font-medium text-red-700">{eventView.error}</dd>
              </div>
            )}
          </dl>
          <p className="form-label mt-4">Payload</p>
          <pre className="max-h-[50vh] overflow-auto rounded-lg bg-slate-50 p-3 text-xs">
            {eventView.payload ? JSON.stringify(eventView.payload, null, 2) : 'No payload stored.'}
          </pre>
          <div className="flex justify-end pt-4">
            <button className="secondary-button" onClick={() => setEventView(null)} type="button">
              Close
            </button>
          </div>
        </FormModal>
      )}
    </div>
  )
}
