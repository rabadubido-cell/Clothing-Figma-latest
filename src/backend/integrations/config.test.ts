import { describe, expect, it } from 'vitest'
import { getIntegrationReadiness } from './config'

describe('integration readiness config', () => {
  it('lists missing server variable names without exposing values', () => {
    const readiness = getIntegrationReadiness('payment', {
      PAYMENT_PROVIDER_SECRET_KEY: 'configured-value',
    })

    expect(readiness.credentialsConfigured).toBe(false)
    expect(readiness.missingEnv).toEqual(['PAYMENT_WEBHOOK_SECRET'])
    expect(readiness.liveAvailable).toBe(false)
    expect(readiness.blocker).toContain('PAYMENT_WEBHOOK_SECRET')
    expect(readiness.blocker).not.toContain('configured-value')
  })

  it('uses canonical TikTok app variables and still keeps live mode unavailable', () => {
    const missingApiKey = getIntegrationReadiness('tiktok-shop', {
      TIKTOK_SHOP_API_KEY: 'old-name',
    })
    expect(missingApiKey.missingEnv).toContain('TIKTOK_SHOP_APP_KEY')
    expect(missingApiKey.missingEnv).toContain('TIKTOK_SHOP_APP_SECRET')

    const configured = getIntegrationReadiness('tiktok-shop', {
      TIKTOK_SHOP_APP_KEY: 'key',
      TIKTOK_SHOP_APP_SECRET: 'secret',
      TIKTOK_SHOP_REDIRECT_URI: 'https://example.test/callback',
      TIKTOK_SHOP_WEBHOOK_SECRET: 'webhook-secret',
    })
    expect(configured.credentialsConfigured).toBe(true)
    expect(configured.liveAvailable).toBe(false)
    expect(configured.blocker).toContain('not enabled yet')
  })
})
