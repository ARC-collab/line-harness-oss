// Cloudflare Pages advanced mode: serve static assets and proxy dashboard APIs.
const DEFAULT_UPSTREAM = 'https://line-harness.arc-line-harness.workers.dev';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (!url.pathname.startsWith('/_api/')) return env.ASSETS.fetch(request);

    const path = url.pathname.slice('/_api'.length);
    if (!path.startsWith('/api/') && !path.startsWith('/admin/')) {
      return new Response('Not found', { status: 404 });
    }
    // Browser mutations must originate on this dashboard. Keep the Worker's
    // authentication and double-submit CSRF checks intact as a second layer.
    const origin = request.headers.get('Origin');
    if (origin && origin !== url.origin) {
      return new Response('Forbidden origin', { status: 403 });
    }
    const upstream = new URL(env.ADMIN_API_UPSTREAM || DEFAULT_UPSTREAM);
    if (upstream.protocol !== 'https:' || upstream.origin === url.origin) {
      return new Response('Invalid API configuration', { status: 503 });
    }
    // Assign pathname, never resolve an untrusted path as a URL (open proxy).
    upstream.pathname = path;
    upstream.search = url.search;
    const headers = new Headers(request.headers);
    headers.delete('Host');
    // Do not forward unrelated Pages cookies to the API.
    const cookies = (headers.get('Cookie') || '').split(';')
      .map(value => value.trim())
      .filter(value => /^(lh_admin_session|lh_csrf)=/.test(value));
    headers.delete('Cookie');
    if (cookies.length) headers.set('Cookie', cookies.join('; '));
    try {
      const forwarded = new Request(upstream, request);
      const response = await fetch(new Request(forwarded, {
        headers,
        redirect: 'manual',
      }));
      const result = new Response(response.body, response);
      // Session cookies are host-only: the browser stores them for Pages.
      // Preserve separate Set-Cookie headers, including HttpOnly and Secure.
      result.headers.set('Cache-Control', 'no-store');
      result.headers.delete('Access-Control-Allow-Origin');
      result.headers.delete('Access-Control-Allow-Credentials');
      return result;
    } catch {
      return Response.json({ success: false, error: 'APIへの接続に失敗しました' }, { status: 502 });
    }
  },
};
