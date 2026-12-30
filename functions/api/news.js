// Cloudflare Pages Edge Function: /api/news?cat=top|world|tech|business|science|health
// Fetches vetted European & international RSS feeds, merges & deduplicates,
// translates to Uyghur at the edge, and caches for 15 minutes (zero client-side tracking).

const CATEGORY_FEEDS = {
    top: [
        { url: 'https://feeds.bbci.co.uk/news/rss.xml', source: 'BBC News' },
        { url: 'https://rss.dw.com/xml/rss-en-top', source: 'Deutsche Welle' },
        { url: 'https://www.theguardian.com/world/rss', source: 'The Guardian' },
        { url: 'https://www.euronews.com/rss?format=mrss&level=theme&name=news', source: 'Euronews' }
    ],
    world: [
        { url: 'https://feeds.bbci.co.uk/news/world/rss.xml', source: 'BBC World' },
        { url: 'https://rss.dw.com/xml/rss-en-world', source: 'Deutsche Welle' },
        { url: 'https://www.france24.com/en/rss', source: 'France 24' },
        { url: 'https://www.aljazeera.com/xml/rss/all.xml', source: 'Al Jazeera' }
    ],
    tech: [
        { url: 'https://feeds.bbci.co.uk/news/technology/rss.xml', source: 'BBC Tech' },
        { url: 'https://www.theguardian.com/uk/technology/rss', source: 'The Guardian' },
        { url: 'https://www.euronews.com/rss?format=mrss&level=vertical&name=next', source: 'Euronews' }
    ],
    business: [
        { url: 'https://feeds.bbci.co.uk/news/business/rss.xml', source: 'BBC Business' },
        { url: 'https://www.theguardian.com/uk/business/rss', source: 'The Guardian' },
        { url: 'https://rss.dw.com/xml/rss-en-bus', source: 'Deutsche Welle' }
    ],
    science: [
        { url: 'https://feeds.bbci.co.uk/news/science_and_environment/rss.xml', source: 'BBC Science' },
        { url: 'https://www.theguardian.com/science/rss', source: 'The Guardian' },
        { url: 'https://www.nature.com/nature.rss', source: 'Nature News' }
    ],
    health: [
        { url: 'https://feeds.bbci.co.uk/news/health/rss.xml', source: 'BBC Health' },
        { url: 'https://www.theguardian.com/society/health/rss', source: 'The Guardian' },
        { url: 'https://www.who.int/rss-feeds/news-english.xml', source: 'WHO News' }
    ],
    factcheck: [
        { url: 'https://euvsdisinfo.eu/feed/', source: 'EUvsDisinfo' },
        { url: 'https://fullfact.org/feed/all/', source: 'Full Fact' },
        { url: 'https://feeds.bbci.co.uk/news/reality_check/rss.xml', source: 'BBC Verify' },
        { url: 'https://www.euronews.com/rss?format=mrss&level=theme&name=my-europe', source: 'Euronews Europe' }
    ]
};

// Open Uyghur News Terminology Glossary (mirrors /glossary.json)
const UYGHUR_GLOSSARY = [
    ['رو Christmas دېستۋو', 'روژدېستۋو'],
    ['ياۋروپا بىرلەشمىسى', 'ياۋروپا ئىتتىپاقى'],
    ['سۈنئىي ئىدراك', 'سۈنئىي ئەقىل'],
    ['يالغان خەۋەر', 'يالغان ئۇچۇر'],
    ['تور بىخەتەرلىكى', 'رەقەملىك بىخەتەرلىك'],
    ['كىشىلىك ھوقۇق', 'ئىنسان ھەقلىرى'],
    ['ئاپتوماتىك ماشىنا', 'سۈنئىي ئەقىل']
];

function applyUyghurGlossary(text) {
    if (!text) return '';
    let out = String(text);
    for (const [wrong, right] of UYGHUR_GLOSSARY) {
        if (out.includes(wrong)) out = out.split(wrong).join(right);
    }
    return out.replace(/\s+([،؛؟.!])/g, '$1').trim();
}

function decodeEntities(str) {
    if (!str) return '';
    return str
        .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
        .replace(/&amp;/g, '&')
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&quot;/g, '"')
        .replace(/&#039;|&#39;|&apos;/g, "'")
        .replace(/&nbsp;/g, ' ')
        .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(parseInt(code, 10)))
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function getTag(block, tagName) {
    const re = new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`, 'i');
    const m = block.match(re);
    return m ? m[1].trim() : '';
}

function extractBestImage(block) {
    let bestUrl = '';
    let bestWidth = -1;

    // 1. Check all media:content and media:thumbnail tags and pick highest width
    const mediaRe = /<media:(?:content|thumbnail)\b([^>]+)>/gi;
    let m;
    while ((m = mediaRe.exec(block)) !== null) {
        const attrs = m[1];
        const urlMatch = attrs.match(/url=["'](https?:\/\/[^"']+)["']/i);
        if (urlMatch && urlMatch[1]) {
            const widthMatch = attrs.match(/width=["'](\d+)["']/i);
            const w = widthMatch ? parseInt(widthMatch[1], 10) : 0;
            if (w > bestWidth || !bestUrl) {
                bestWidth = w;
                bestUrl = urlMatch[1].replace(/&amp;/g, '&');
            }
        }
    }

    // 2. Fallback to enclosure
    if (!bestUrl) {
        const enc = block.match(/<enclosure\b[^>]*url=["'](https?:\/\/[^"']+)["']/i);
        if (enc && enc[1]) bestUrl = enc[1].replace(/&amp;/g, '&');
    }

    // 3. Fallback to <img src=...> inside description
    if (!bestUrl) {
        const img = block.match(/<img\b[^>]*src=["'](https?:\/\/[^"']+)["']/i);
        if (img && img[1]) bestUrl = img[1].replace(/&amp;/g, '&');
    }

    // Upgrade BBC 240px thumbnails to sharp 640px editorial quality
    if (bestUrl && bestUrl.includes('ichef.bbci.co.uk/ace/standard/240/')) {
        bestUrl = bestUrl.replace('/standard/240/', '/standard/640/');
    }

    return bestUrl;
}

function parseRssFeed(xml, sourceName) {
    const items = [];
    const itemRe = /<item\b[^>]*>([\s\S]*?)<\/item>/gi;
    let m;
    while ((m = itemRe.exec(xml)) !== null && items.length < 8) {
        const block = m[1];
        const title = decodeEntities(getTag(block, 'title'));
        if (!title || title.length < 8) continue;

        let link = decodeEntities(getTag(block, 'link'));
        if (!link) {
            const hrefMatch = block.match(/<link\b[^>]*href=["'](https?:\/\/[^"']+)["']/i);
            if (hrefMatch) link = hrefMatch[1];
        }

        const rawDesc = getTag(block, 'description') || getTag(block, 'summary');
        const description = decodeEntities(rawDesc).slice(0, 320);
        const pubDate = decodeEntities(
            getTag(block, 'pubDate') ||
            getTag(block, 'dc:date') ||
            getTag(block, 'published') ||
            getTag(block, 'updated')
        );
        const image = extractBestImage(block);

        items.push({
            title,
            description,
            link,
            pubDate,
            source: sourceName,
            image
        });
    }
    return items;
}

async function fetchWithTimeout(url, options = {}, ms = 6500) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ms);
    try {
        return await fetch(url, { ...options, signal: controller.signal });
    } finally {
        clearTimeout(timer);
    }
}

async function fetchFeed(feedConfig) {
    try {
        const res = await fetchWithTimeout(feedConfig.url, {
            headers: {
                'User-Agent': 'UyghurKeyUpdates/1.0 (+https://eastturkistanfoundation.org)',
                'Accept': 'application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8'
            },
            cf: { cacheTtl: 600, cacheEverything: true }
        }, 6000);
        if (!res.ok) return [];
        const xml = await res.text();
        return parseRssFeed(xml, feedConfig.source);
    } catch {
        return [];
    }
}

async function fetchOgImage(articleUrl) {
    if (!articleUrl || !/^https?:\/\//i.test(articleUrl)) return '';
    try {
        const res = await fetchWithTimeout(articleUrl, {
            headers: {
                'User-Agent': 'UyghurKeyUpdates/1.0 (+https://eastturkistanfoundation.org)',
                'Accept': 'text/html'
            },
            cf: { cacheTtl: 1800, cacheEverything: true }
        }, 2800);
        if (!res.ok) return '';
        const html = (await res.text()).slice(0, 35000);
        const ogMatch =
            html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["'](https?:\/\/[^"']+)["']/i) ||
            html.match(/<meta[^>]+content=["'](https?:\/\/[^"']+)["'][^>]+property=["']og:image["']/i) ||
            html.match(/<meta[^>]+name=["']twitter:image["'][^>]+content=["'](https?:\/\/[^"']+)["']/i);
        return ogMatch && ogMatch[1] ? ogMatch[1].replace(/&amp;/g, '&') : '';
    } catch {
        return '';
    }
}

async function translatePair(title, summary) {
    const cleanTitle = (title || '').trim();
    const cleanSummary = (summary || '').replace(cleanTitle, '').trim();
    if (!cleanTitle) return { titleUg: '', summaryUg: '' };

    const SEP = '\n@@@\n';
    const payload = cleanSummary ? `${cleanTitle}${SEP}${cleanSummary}` : cleanTitle;

    try {
        const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=ug&dt=t&q=${encodeURIComponent(payload)}`;
        const res = await fetchWithTimeout(url, {
            headers: { 'User-Agent': 'Mozilla/5.0' }
        }, 7000);
        if (!res.ok) return { titleUg: cleanTitle, summaryUg: cleanSummary || cleanTitle };
        const data = await res.json();
        if (data && Array.isArray(data[0])) {
            const translated = data[0].map(part => part[0]).join('');
            const parts = translated.split(/\s*@@@\s*/);
            const titleUg = applyUyghurGlossary((parts[0] || cleanTitle).trim());
            const summaryUg = applyUyghurGlossary((parts[1] || cleanSummary || titleUg).trim());
            return { titleUg, summaryUg };
        }
    } catch {}

    return { titleUg: cleanTitle, summaryUg: cleanSummary || cleanTitle };
}

export async function onRequestGet(context) {
    const reqUrl = new URL(context.request.url);
    const rawCat = (reqUrl.searchParams.get('cat') || 'top').toLowerCase();
    const category = Object.prototype.hasOwnProperty.call(CATEGORY_FEEDS, rawCat) ? rawCat : 'top';
    const bypassCache = reqUrl.searchParams.get('refresh') === '1';

    const cache = caches.default;
    const cacheKey = new Request(`https://uchur-edge-cache.internal/api/news?cat=${category}`, { method: 'GET' });

    if (!bypassCache) {
        const cached = await cache.match(cacheKey);
        if (cached) {
            const hit = new Response(cached.body, cached);
            hit.headers.set('X-Cache', 'HIT');
            return hit;
        }
    }

    const feeds = CATEGORY_FEEDS[category];
    const results = await Promise.all(feeds.map(fetchFeed));

    // Interleave sources for editorial diversity (up to 12 deduplicated items)
    const merged = [];
    const seen = new Set();
    let round = 0;
    while (merged.length < 12 && round < 8) {
        let added = false;
        for (const list of results) {
            if (list[round]) {
                const key = list[round].title.toLowerCase().slice(0, 60);
                if (!seen.has(key)) {
                    seen.add(key);
                    merged.push(list[round]);
                    added = true;
                    if (merged.length >= 12) break;
                }
            }
        }
        if (!added) break;
        round++;
    }

    if (merged.length === 0) {
        return new Response(JSON.stringify({ status: 'error', articles: [] }), {
            status: 502,
            headers: { 'Content-Type': 'application/json; charset=utf-8' }
        });
    }

    merged.sort((a, b) => (Date.parse(b.pubDate) || 0) - (Date.parse(a.pubDate) || 0));

    const articles = await Promise.all(merged.map(async (item) => {
        const [pair, ogImg] = await Promise.all([
            translatePair(item.title, item.description),
            item.image ? Promise.resolve(item.image) : fetchOgImage(item.link)
        ]);
        return {
            source: item.source,
            pubDate: item.pubDate || '',
            titleUg: pair.titleUg || item.title,
            summaryUg: pair.summaryUg || pair.titleUg || item.title,
            originalTitle: item.title,
            link: item.link || '',
            image: ogImg || ''
        };
    }));

    // Ensure the #1 featured hero card always has a real photo
    if (articles.length > 1 && !articles[0].image) {
        const firstWithImg = articles.findIndex(a => Boolean(a.image));
        if (firstWithImg > 0) {
            const [hero] = articles.splice(firstWithImg, 1);
            articles.unshift(hero);
        }
    }

    const hasUyghur = (s) => /[\u0621-\u06FF]/.test(s || '');
    const translatedCount = articles.filter(a => hasUyghur(a.titleUg)).length;

    const body = JSON.stringify({
        status: 'ok',
        category,
        updatedAt: Date.now(),
        translated: translatedCount > 0,
        articles
    });

    const response = new Response(body, {
        status: 200,
        headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': translatedCount > 0 ? 'public, max-age=900, stale-while-revalidate=600' : 'no-store',
            'X-Cache': 'MISS'
        }
    });

    if (translatedCount > 0) {
        context.waitUntil(cache.put(cacheKey, response.clone()));
    }
    return response;
}
