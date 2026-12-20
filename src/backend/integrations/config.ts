export const integrationProviders = ['tiktok-shop', 'payment', 'courier'] as const

export type IntegrationProvider = (typeof integrationProviders)[number]

const requiredEnv: Record<IntegrationProvider, readonly string[]> = {
  'tiktok-shop': [
    'TIKTOK_SHOP_APP_KEY',
    'TIKTOK_SHOP_APP_SECRET',
    'TIKTOK_SHOP_REDIRECT_URI',
    'TIKTOK_SHOP_WEBHOOK_SECRET',
  ],
  payment: ['PAYMENT_PROVIDER_SECRET_KEY', 'PAYMENT_WEBHOOK_SECRET'],
  courier: ['COURIER_API_KEY', 'COURIER_WEBHOOK_SECRET'],
}

export type IntegrationReadiness = {
  provider: IntegrationProvider
  credentialsConfigured: boolean
  missingEnv: string[]
  liveAvailable: false
  blocker: string
}

export function getIntegrationReadiness(
  provider: IntegrationProvider,
  env: Record<string, string | undefined> = process.env,
): IntegrationReadiness {
  const missingEnv = requiredEnv[provider].filter((name) => !env[name]?.trim())
  const credentialsConfigured = missingEnv.length === 0
  return {
    provider,
    credentialsConfigured,
    missingEnv,
    liveAvailable: false,
    blocker: credentialsConfigured
      ? 'Live provider adapters are not enabled yet. Use simulated mode.'
      : `Live mode requires provider credentials in the server environment (${missingEnv.join(', ')}). Use simulated mode meanwhile.`,
  }
}
