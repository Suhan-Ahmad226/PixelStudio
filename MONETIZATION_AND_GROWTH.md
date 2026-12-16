# BGPic / Pixel Studio: SEO, publishing and monetization runbook

This repository currently builds a Vite + React single-page application. The route metadata and on-page content in this branch improve the current implementation, but a production SEO review is still required after deployment.

## Important limitations

- No code change can guarantee first place in Google, Bing, social platforms, or AI search.
- Google may render JavaScript pages, but server-side rendering or pre-rendering makes important page content easier for crawlers and other bots to access.
- AdSense approval, publisher IDs, payment details, and Search Console ownership must be completed by the site owner. Do not invent publisher IDs or add placeholder ads.txt records.
- The AdSense component is disabled unless real client and slot IDs are configured. It should only be enabled after AdSense approval and the required consent setup.
- Meta Audience Network is currently positioned primarily for app monetization. It is not a drop-in AdSense replacement for ordinary website display ads. Meta Ads is an advertising platform for buying traffic, not publisher revenue.

## Before enabling Google AdSense

1. Publish the site on the final domain and verify that all public pages work without a login.
2. Make sure the About, Contact, Privacy Policy and Terms pages contain accurate, complete information and working contact details.
3. Review every tool page. Keep only feature claims that match the actual product behavior. Add original instructions, limitations, examples, and useful answers rather than repeated SEO filler.
4. Add a clear privacy/cookie disclosure describing analytics, advertising cookies, third-party providers, and user choices.
5. If serving users in the EEA, UK or Switzerland, configure a Google-certified consent management platform as required by Google's current consent rules.
6. Apply for AdSense using the real website and owner information. Wait for site review and approval.
7. In AdSense, create the actual ad unit and copy the publisher ID (ca-pub-...) and slot ID.
8. Set these Vercel Production environment variables and redeploy:
   - VITE_ADSENSE_CLIENT_ID
   - VITE_ADSENSE_TOOL_SLOT_ID
9. After AdSense supplies the authorized seller record, create public/ads.txt using the exact line supplied in the AdSense account. Never guess the publisher ID or seller record.
10. Check ad rendering, mobile layout, consent behavior, accidental-click risk, and page speed before enabling ads on all pages.

## Google AdSense configuration

The repository includes an optional responsive AdSense slot in the Tool SEO content component. It renders nothing unless both the real client ID and slot ID are configured. Do not add ads to error pages, empty pages, or screens where they interfere with the image editor or cause accidental clicks.

## Google Search and Bing setup

1. Verify the final domain in Google Search Console using a DNS TXT record where possible.
2. Submit https://bgpic.vercel.app/sitemap.xml (or the final custom domain sitemap).
3. Use URL Inspection on the homepage and every important tool route. Review the rendered HTML, selected canonical, indexing status, mobile usability and crawl errors.
4. Verify the site in Bing Webmaster Tools and submit the same sitemap.
5. Monitor Search Console Page Indexing, Crawl Stats, Core Web Vitals, Search Performance, and Manual Actions.
6. Fix discovered 404s, redirect chains, duplicate canonicals, blocked resources and soft-404s.

## Social media and AI discovery

- Add the real Facebook Page, Instagram, YouTube, Pinterest and LinkedIn profile URLs to the site only after the owner supplies them.
- Create a branded 1200x630 Open Graph image and use the same public image URL for og:image and twitter:image.
- Use descriptive page titles, visible page headings, crawlable internal links and useful page-specific content.
- Publish original tutorials and examples that demonstrate each tool. Do not create doorway pages or mass-produce near-duplicate keyword pages.
- Keep Organization and WebApplication structured data accurate and consistent with visible site content.
- AI search crawlers may use accessible public content, but there is no guaranteed AI ranking or special metadata that forces citations.

## Recommended future technical work

The production build now generates route-specific static HTML through `scripts/prerender-routes.mjs`, followed by `scripts/seo-audit.mjs`. Each public sitemap route receives route-specific metadata, canonical directives, social metadata, readable fallback content and structured data. After deployment, verify representative URLs with Google Search Console URL Inspection and the Rich Results Test. The build-time prerender is implemented, but its production deployment and indexing still require owner-side verification.

## Owner-supplied values still required

- Real AdSense publisher ID and ad slot ID.
- Google Search Console verification access / DNS control.
- Bing Webmaster verification.
- Official social profile URLs.
- Final brand name and support email/address to display consistently.
- Any custom domain intended to replace bgpic.vercel.app.
