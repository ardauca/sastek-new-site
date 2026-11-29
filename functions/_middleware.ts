// Cloudflare Pages Root Middleware: Subdomain routing for https://cekilis.sastek.org
// Keeps https://sastek.org and /q/:slug 100% untouched while serving /cekilis/ cleanly at the root of cekilis.sastek.org

interface PagesMiddlewareContext {
  request: Request;
  env: {
    ASSETS?: {
      fetch: (input: Request | URL | string) => Promise<Response>;
    };
  };
  next: (input?: Request | string) => Promise<Response>;
}

const STATIC_PREFIXES = ['/_astro/', '/images/', '/favicon'];
const STATIC_EXACT = new Set([
  '/apple-touch-icon.png',
  '/site.webmanifest',
  '/web-app-manifest-192x192.png',
  '/web-app-manifest-512x512.png',
]);

async function fetchInternalAsset(context: PagesMiddlewareContext, targetUrl: URL): Promise<Response> {
  const assetReq = new Request(targetUrl.toString(), {
    method: context.request.method,
    headers: context.request.headers,
  });
  return context.env?.ASSETS
    ? await context.env.ASSETS.fetch(assetReq)
    : await context.next(assetReq);
}

export async function onRequest(context: PagesMiddlewareContext): Promise<Response> {
  const url = new URL(context.request.url);
  const rawHost = context.request.headers.get('host') || url.hostname;
  const hostname = rawHost.split(':')[0].toLowerCase();

  const isDrawSubdomain =
    hostname === 'cekilis.sastek.org' || hostname.startsWith('cekilis.');

  // Never intercept main domain (sastek.org, www.sastek.org) or QR proxy (/q/:slug)
  if (!isDrawSubdomain) {
    return context.next();
  }

  // Prevent search engine indexing on the draw subdomain
  if (url.pathname === '/robots.txt') {
    return new Response('User-agent: *\nDisallow: /\n', {
      status: 200,
      headers: { 'Content-Type': 'text/plain; charset=utf-8' },
    });
  }

  // Pass static assets (CSS, JS bundles, logos, favicons) straight through
  if (
    STATIC_EXACT.has(url.pathname) ||
    STATIC_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))
  ) {
    return context.next();
  }

  // Serve the pre-rendered Astro draw page directly at https://cekilis.sastek.org/
  // Handles Cloudflare Pages Pretty-URL 308 trailing-slash redirects internally to prevent redirect loops
  if (url.pathname === '/') {
    const candidateUrl = new URL('/cekilis/', url.origin);
    candidateUrl.search = url.search;

    let res = await fetchInternalAsset(context, candidateUrl);

    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location');
      if (loc) {
        const followedUrl = new URL(loc, url.origin);
        followedUrl.search = url.search;
        res = await fetchInternalAsset(context, followedUrl);
      }
    }

    if (res.status === 404 || (res.status >= 300 && res.status < 400)) {
      const indexFallback = new URL('/cekilis/index.html', url.origin);
      indexFallback.search = url.search;
      res = await fetchInternalAsset(context, indexFallback);
    }

    const headers = new Headers(res.headers);
    headers.delete('location');
    headers.set('Cache-Control', 'no-cache, must-revalidate');
    headers.set('X-Robots-Tag', 'noindex, nofollow');

    return new Response(res.body, {
      status: res.status,
      statusText: res.statusText,
      headers,
    });
  }

  // Canonicalize any other path (/cekilis, /cekilis/, /index.html, unknown routes) cleanly to root /
  const rootTarget = new URL('/', url.origin);
  rootTarget.search = url.search;
  return new Response(null, {
    status: 302,
    headers: {
      Location: rootTarget.toString(),
      'Cache-Control': 'no-store',
    },
  });
}
