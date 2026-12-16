# BGPic SEO, Indexing and Performance Operations

## Build output and route rendering
- The production build runs Vite and then scripts/prerender-routes.mjs.
- The prerender script writes a route-specific index.html for every public URL in the sitemap.
- Every generated route includes its own title, meta description, canonical URL, robots directive, Open Graph and Twitter tags, readable HTML body content, and JSON-LD.
- The history route is intentionally noindex and is not included in the sitemap.
- Run npm run seo:check after a production build to validate the generated route files.

## Structured data
- Public pages receive WebPage and BreadcrumbList JSON-LD.
- Tool pages receive SoftwareApplication JSON-LD.
- Tool pages with visible FAQ content receive matching FAQPage JSON-LD.
- Structured data must always describe content that is visible to visitors. Do not add ratings, reviews, prices, author identities or organization details unless they are real and visible.
- Validate representative URLs with Google's Rich Results Test and Schema.org Validator after deployment. Structured data does not guarantee a rich result.

## Image SEO
- Give every meaningful image a descriptive, accurate alt attribute. Use alt="" only for decorative images.
- Use descriptive file names where assets are newly created; do not rename existing referenced assets without updating code.
- Prefer modern compressed formats and responsive dimensions. Avoid shipping oversized images to small mobile viewports.
- Set width and height or aspect ratio to reduce layout shifts.
- Social preview images should be publicly fetchable over HTTPS and should not require cookies or authentication.
- The Open Graph image currently references the existing Pixel Studio showcase asset. Verify that URL after deployment.

## Core Web Vitals
The app collects LCP, INP, CLS, FCP and TTFB using the web-vitals library. Values are stored in the page's in-memory window.__BGPIC_WEB_VITALS__ object and emitted as the bgpic:web-vitals browser event. No analytics vendor receives these values by default.

Targets for the 75th percentile of real-user page visits:
- LCP: 2.5 seconds or less.
- INP: 200 milliseconds or less.
- CLS: 0.1 or less.

Use PageSpeed Insights and Chrome Lighthouse on mobile and desktop after every production deployment. Use Search Console's Core Web Vitals report when enough field data exists. Lab scores are diagnostic and are not a substitute for field data.

## Google Search Console setup (owner action required)
1. Open Google Search Console and add the exact production property: https://bgpic.vercel.app/
2. Complete the verification method offered by Google. Do not share your Google password or verification tokens in chat.
3. Submit https://bgpic.vercel.app/sitemap.xml.
4. Use URL Inspection on the home page and important tool routes. Request indexing only after the production deployment is live and returns the correct HTML.
5. Monitor Pages, Sitemaps, Core Web Vitals, HTTPS and Manual Actions reports.
6. Recheck important URLs after meaningful content or route changes.

A Search Console property cannot be verified or submitted by this repository change alone. The site owner must complete the Google account verification.

## Bing Webmaster Tools
1. Add https://bgpic.vercel.app/ to Bing Webmaster Tools.
2. Verify site ownership.
3. Submit https://bgpic.vercel.app/sitemap.xml.
4. Review crawl and indexing diagnostics.

## Domain and Vercel
The current canonical domain is bgpic.vercel.app. If a custom domain is added later, update SITE_URL in scripts/prerender-routes.mjs, the sitemap, robots.txt, route metadata and redirects together. Configure the custom domain in Vercel and use permanent redirects from the old host only after the new domain is verified and serving production.

The repository's SEO branch does not prove that a Vercel project is connected or deployed. Confirm the production build and deployment URL in the Vercel project dashboard.

## AdSense readiness
- Apply only after the site is live, has useful original content, working navigation, accurate privacy disclosures and no broken public routes.
- Do not enable ad slots until Google approves the site and real publisher and ad-unit IDs are configured.
- Add the exact publisher seller record supplied by AdSense to the root ads.txt file after approval. Never invent a publisher ID.
- Review consent requirements for visitors in applicable regions before loading personalized ads.
- Ads must not obstruct core tool controls or be placed where users could mistake them for download buttons.

## Social and AI discovery
- Create official social profiles only when the owner controls them; then link them from the website and use consistent branding.
- Keep llms.txt and ai-tool-documentation.md accurate. These files are discovery aids, not a guarantee of AI citations or recommendations.
- Publish useful, original tool guides and examples. Avoid keyword stuffing, fabricated testimonials and unsupported performance claims.
