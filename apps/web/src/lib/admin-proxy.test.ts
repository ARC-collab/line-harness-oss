import { afterEach, describe, expect, it, vi } from 'vitest'
import proxy from '../../public/_worker.js'

const base = 'https://dashboard.example'
afterEach(() => vi.unstubAllGlobals())

describe('same-origin dashboard proxy', () => {
  it('streams request and response, preserving session cookies and CSRF', async () => {
    const mock = vi.fn(async (request: Request) => {
      expect(request.url).toBe('https://api.example/api/auth/login?q=1')
      expect(await request.json()).toEqual({ apiKey: 'synthetic-test-key' })
      expect(request.headers.get('Cookie')).toBe('lh_admin_session=test; lh_csrf=csrf')
      expect(request.headers.get('X-CSRF-Token')).toBe('csrf')
      expect(request.headers.get('Origin')).toBe(base)
      const headers = new Headers()
      headers.append('Set-Cookie', 'lh_admin_session=test; Path=/; HttpOnly; Secure; SameSite=None')
      headers.append('Set-Cookie', 'lh_csrf=csrf; Path=/; Secure; SameSite=None')
      return new Response('ok', { headers })
    })
    vi.stubGlobal('fetch', mock)
    const response = await proxy.fetch(new Request(`${base}/_api/api/auth/login?q=1`, {
      method: 'POST', headers: { Origin: base, Cookie: 'other=secret; lh_admin_session=test; lh_csrf=csrf', 'X-CSRF-Token': 'csrf' },
      body: JSON.stringify({ apiKey: 'synthetic-test-key' }),
    }), { ADMIN_API_UPSTREAM: 'https://api.example' })
    expect(await response.text()).toBe('ok')
    expect(response.headers.getSetCookie()).toHaveLength(2)
    expect(response.headers.get('Cache-Control')).toBe('no-store')
  })

  it('rejects cross-origin calls and non-API targets without forwarding', async () => {
    const mock = vi.fn()
    vi.stubGlobal('fetch', mock)
    const denied = await proxy.fetch(new Request(`${base}/_api/api/friends`, { headers: { Origin: 'https://attacker.example' } }), {})
    expect(denied.status).toBe(403)
    const invalid = await proxy.fetch(new Request(`${base}/_api/https://attacker.example`), {})
    expect(invalid.status).toBe(404)
    expect(mock).not.toHaveBeenCalled()
  })

  it('serves assets without invoking the API', async () => {
    const assets = { fetch: vi.fn(async () => new Response('static')) }
    expect(await (await proxy.fetch(new Request(`${base}/login`), { ASSETS: assets })).text()).toBe('static')
  })

  it('preserves logout expiry cookies and does not follow upstream redirects', async () => {
    vi.stubGlobal('fetch', vi.fn(async (request: Request) => {
      expect(request.redirect).toBe('manual')
      return new Response(null, { status: 401, headers: { 'Set-Cookie': 'lh_admin_session=; Max-Age=0; Path=/; Secure; HttpOnly' } })
    }))
    const response = await proxy.fetch(new Request(`${base}/_api/api/auth/logout`), {})
    expect(response.status).toBe(401)
    expect(response.headers.get('Set-Cookie')).toContain('Max-Age=0')
  })
})
