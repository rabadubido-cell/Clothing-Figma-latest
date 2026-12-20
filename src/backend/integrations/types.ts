import type { IntegrationProvider } from './config'

export type IntegrationCapability =
  | 'checkout'
  | 'refunds'
  | 'shipments'
  | 'tracking'
  | 'channel-sync'
  | 'webhooks'

export type WebhookVerificationInput = {
  rawBody: string
  signature: string | null
  timestamp: string | null
  now?: Date
}

export interface IntegrationAdapter {
  readonly provider: IntegrationProvider
  readonly capabilities: readonly IntegrationCapability[]
  verifyWebhook(input: WebhookVerificationInput): boolean
}
