/**
 * Cloudflare Pages Function — Same-Origin API Proxy (`/api/*`)
 *
 * Routes browser API requests through the frontend's own origin so HttpOnly
 * session cookies work reliably in browsers that block third-party cookies
 * (Safari, Brave, Firefox ETP, strict Chrome).
 *
 * Security guarantees:
 * - Fixed trusted origin configured strictly via `env.BACKEND_ORIGIN` (zero open-proxy behavior).
 * - Never caches authenticated or private API responses (`Cache-Control: no-store, private`).
 * - Rewrites `Set-Cookie` to strip backend `Domain` and preserve `HttpOnly; Secure; SameSite=Lax; Path=/`.
 * - Preserves binary/file uploads and downloads verbatim.
 * - Returns honest 502/504 JSON errors during free-tier cold starts.
 */

const ALLOWED_METHODS = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS', 'HEAD']);
const FORWARD_REQUEST_HEADERS = [
  'accept',
  'accept-language',
  'authorization',
  'content-type',
  'cookie',
  'origin',
  'referer',
  'x-requested-with',
];
const UPSTREAM_TIMEOUT_MS = 55000;

function parseTrustedBackendOrigin(rawOrigin) {
  if (!rawOrigin || typeof rawOrigin !== 'string') return null;
  try {
    const parsed = new URL(rawOrigin.trim());
    if (parsed.protocol !== 'https:' && parsed.hostname !== '127.0.0.1' && parsed.hostname !== 'localhost') {
      return null;
    }
    return parsed.origin;
  } catch {
    return null;
  }
}

function rewriteSetCookieForSameOrigin(rawCookie, isHttps) {
  if (!rawCookie) return null;
  // Drop upstream Domain attribute so the cookie scopes strictly to the Pages origin
  const parts = rawCookie
    .split(';')
    .map((p) => p.trim())
    .filter((p) => p.length > 0 && !/^domain=/i.test(p) && !/^samesite=/i.test(p) && !/^path=/i.test(p));

  parts.push('Path=/');
  parts.push('SameSite=Lax');
  if (!parts.some((p) => /^httponly$/i.test(p))) {
    parts.push('HttpOnly');
  }
  if (isHttps && !parts.some((p) => /^secure$/i.test(p))) {
    parts.push('Secure');
  }
  return parts.join('; ');
}

export async function onRequest(context) {
  const { request, env } = context;

  if (!ALLOWED_METHODS.has(request.method)) {
    return new Response(JSON.stringify({ error: 'Method Not Allowed' }), {
      status: 405,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store, private' },
    });
  }

  const backendOrigin = parseTrustedBackendOrigin(env.BACKEND_ORIGIN);
  if (!backendOrigin) {
    return new Response(
      JSON.stringify({
        error: 'Proxy Misconfigured',
        message: 'BACKEND_ORIGIN is not configured with a valid trusted HTTPS origin.',
      }),
      {
        status: 503,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store, private' },
      }
    );
  }

  const incomingUrl = new URL(request.url);
  if (!incomingUrl.pathname.startsWith('/api')) {
    return new Response(JSON.stringify({ error: 'Not Found' }), {
      status: 404,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store, private' },
    });
  }

  // Construct target strictly against the fixed trusted backendOrigin (no path override/open proxy)
  const targetUrl = new URL(incomingUrl.pathname + incomingUrl.search, backendOrigin);
  if (targetUrl.origin !== backendOrigin) {
    return new Response(JSON.stringify({ error: 'Bad Request' }), {
      status: 400,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store, private' },
    });
  }

  const outgoingHeaders = new Headers();
  for (const name of FORWARD_REQUEST_HEADERS) {
    const value = request.headers.get(name);
    if (value) outgoingHeaders.set(name, value);
  }

  // Forward client IP for accurate backend rate limiting
  const clientIp = request.headers.get('cf-connecting-ip') || request.headers.get('x-forwarded-for');
  if (clientIp) {
    outgoingHeaders.set('x-forwarded-for', clientIp);
  }
  outgoingHeaders.set('x-forwarded-host', incomingUrl.host);
  outgoingHeaders.set('x-forwarded-proto', incomingUrl.protocol.replace(':', ''));

  const hasBody = !['GET', 'HEAD', 'OPTIONS'].includes(request.method);
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);

  try {
    const upstreamResp = await fetch(targetUrl.toString(), {
      method: request.method,
      headers: outgoingHeaders,
      body: hasBody ? request.body : undefined,
      redirect: 'manual',
      signal: controller.signal,
    });

    const responseHeaders = new Headers(upstreamResp.headers);
    responseHeaders.set('Cache-Control', 'no-store, private');
    responseHeaders.set('X-Content-Type-Options', 'nosniff');
    // Remove hop-by-hop headers or duplicate cookies before rewriting
    responseHeaders.delete('set-cookie');
    responseHeaders.delete('transfer-encoding');

    const isHttps = incomingUrl.protocol === 'https:';
    const setCookies = typeof upstreamResp.headers.getSetCookie === 'function'
      ? upstreamResp.headers.getSetCookie()
      : [];
    for (const c of setCookies) {
      const rewritten = rewriteSetCookieForSameOrigin(c, isHttps);
      if (rewritten) responseHeaders.append('Set-Cookie', rewritten);
    }

    return new Response(upstreamResp.body, {
      status: upstreamResp.status,
      statusText: upstreamResp.statusText,
      headers: responseHeaders,
    });
  } catch (err) {
    const isTimeout = err?.name === 'AbortError';
    return new Response(
      JSON.stringify({
        error: isTimeout ? 'Gateway Timeout' : 'Bad Gateway',
        message: isTimeout
          ? 'The staging backend is waking from free-tier sleep. Please retry in a few seconds.'
          : 'Unable to reach the staging backend right now. Please try again shortly.',
      }),
      {
        status: isTimeout ? 504 : 502,
        headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store, private' },
      }
    );
  } finally {
    clearTimeout(timeoutId);
  }
}
