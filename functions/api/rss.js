// Cloudflare Pages Function: /api/rss?url=<encoded_rss_url>
// Strict domain allowlist for security (prevents open-proxy abuse)
const ALLOWED_HOSTS = new Set([
    'feeds.bbci.co.uk',
    'rss.dw.com',
    'www.theguardian.com',
    'www.euronews.com',
    'www.france24.com',
    'www.aljazeera.com',
    'www.nature.com',
    'www.who.int',
    'euvsdisinfo.eu',
    'fullfact.org',
    'news.google.com'
]);

export async function onRequestGet(context) {
    const reqUrl = new URL(context.request.url);
    const target = reqUrl.searchParams.get('url');

    if (!target) {
        return new Response('Missing url parameter', { status: 400 });
    }

    let parsed;
    try {
        parsed = new URL(target);
    } catch {
        return new Response('Invalid URL', { status: 400 });
    }

    if (parsed.protocol !== 'https:' || !ALLOWED_HOSTS.has(parsed.hostname)) {
        return new Response('Host not allowed', { status: 403 });
    }

    try {
        const upstream = await fetch(target, {
            headers: {
                'User-Agent': 'UyghurKeyUpdates/1.0 (+https://eastturkistanfoundation.org)',
                'Accept': 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8'
            },
            cf: { cacheTtl: 900, cacheEverything: true }
        });

        if (!upstream.ok) {
            return new Response('Upstream error', { status: 502 });
        }

        const xml = await upstream.text();
        return new Response(xml, {
            status: 200,
            headers: {
                'Content-Type': 'application/xml; charset=utf-8',
                'Cache-Control': 'public, max-age=900',
                'Access-Control-Allow-Origin': '*'
            }
        });
    } catch {
        return new Response('Failed to fetch RSS feed', { status: 502 });
    }
}
