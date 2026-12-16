# BGPic SEO Operations

## Canonical SEO source

`src/data/seoPages.js` is the shared source for route title, description, H1, introductory copy and noindex state. The SPA metadata manager, prerender pipeline and tool guide read from this file. Keep tool-specific steps, FAQs and limitations aligned with the actual UI.

## Publishing checks

1. Run `npm run typecheck` and `npm run build`.
2. Build validation checks sitemap URLs, prerendered HTML, title/description uniqueness, canonical URLs, robots directives, JSON-LD syntax, Open Graph/Twitter metadata, ads.txt, robots.txt and 404 behavior.
3. Inspect production HTML for the homepage and each changed tool route before requesting indexing.
4. Keep `/history` noindex and excluded from the sitemap.
5. Publish only the real AdSense seller declaration in `public/ads.txt`; never use a placeholder publisher ID.

## Search Console and GA4 first-party data

Connect the Google account that owns the BGPic Search Console property and GA4 property in the SEO reporting workspace. Select the exact `https://bgpic.vercel.app/` property. Use Search Console query + page data for keyword mapping and GA4 organic landing pages for engagement analysis. Never send uploaded image content, filenames, email addresses or other personal data to analytics.

## Bing and IndexNow

Verify the site in Bing Webmaster Tools or import it from the matching Google Search Console property. Submit `https://bgpic.vercel.app/sitemap.xml`. Use IndexNow only for URLs that were added, changed, redirected or removed; do not repeatedly submit the entire sitemap. Keep the IndexNow key file at the site root and verify the response in Bing Webmaster Tools.

## Content quality

Tool guides must describe the current UI and supported formats. Explain compression trade-offs honestly: target KB is an optimization goal and some source images/formats cannot reach the requested size without reducing dimensions or quality. Passport and visa photo dimensions must be checked against the issuing authority.
