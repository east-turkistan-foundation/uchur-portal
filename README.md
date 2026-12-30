# Uyghur Key updates | ئەڭ يېڭى مېغىزلىق ئۇچۇرلار

**Open-source, privacy-by-design, multi-script Uyghur international news & information integrity portal.**

Operated by **Stichting East Turkistan Foundation** — a legally registered non-profit public-benefit foundation in the Netherlands (**KvK: 78662168**, **RSIN: 861487485**, **ANBI Registered**).

## Key Features (European Grant & Digital Security Standards)
- **Pan-Uyghur 3-Script Support:** Live, client-side transliteration between **Uyghur Arabic (`ئۇيغۇرچە`, RTL)**, **Uyghur Latin (`Uyghurche`, LTR)**, and **Uyghur Cyrillic (`Уйғурчә`, LTR)**, with privacy-safe automatic Cyrillic default for visitors from Kazakhstan and Kyrgyzstan.
- **Zero-Tracking / GDPR Privacy-by-Design:** No user accounts, no tracking cookies, no third-party analytics, no external web font trackers (`fonts.googleapis.com` removed), and strict `Referrer-Policy: no-referrer` + security headers (`_headers`).
- **EU Copyright & AI Transparency Compliance:** Aggregates public RSS headlines and summaries only from vetted European and international newsrooms (*BBC News, Deutsche Welle, Euronews, The Guardian, France 24, Al Jazeera, Nature News, WHO*), labels every machine translation transparently, displays original headlines, and links directly to the original publisher.
- **Cloudflare Edge Acceleration (`/api/news` & `/api/rss`):** Edge-cached RSS ingestion and translation (`15-minute` edge cache) so readers receive verified multi-source news in milliseconds without exposing their IP to external translation APIs.
- **Information Security & Media Literacy:** Built-in Uyghur-language guide on source verification, disinformation awareness, and safe anonymous reading.

## Deployment (Cloudflare Pages)
Connect this repository to **Cloudflare Pages** with:
- **Build command:** *(none / leave empty)*
- **Build output directory:** `/`

Cloudflare Pages will automatically deploy `index.html`, `_headers`, and the Edge Functions in `functions/api/`.

## License
MIT License — Copyright © 2026 Stichting East Turkistan Foundation.
