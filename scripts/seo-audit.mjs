import fs from 'node:fs';
import path from 'node:path';

const SITE = 'https://bgpic.vercel.app';
const dist = path.resolve('dist');
const sitemapPath = path.join(dist, 'sitemap.xml');
if (!fs.existsSync(sitemapPath)) throw new Error('dist/sitemap.xml is missing.');

const sitemap = fs.readFileSync(sitemapPath, 'utf8');
const urls = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1].trim());
const routes = [];
const failures = [];
const titles = new Map();

if (urls.length === 0) failures.push('sitemap.xml contains no URLs.');
if (new Set(urls).size !== urls.length) failures.push('sitemap.xml contains duplicate URLs.');

for (const url of urls) {
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    failures.push(`Invalid sitemap URL: ${url}`);
    continue;
  }
  if (parsed.origin !== SITE) {
    failures.push(`Unexpected sitemap origin: ${url}`);
    continue;
  }
  const route = parsed.pathname || '/';
  routes.push(route);
  if (route === '/history') failures.push('/history must not be included in sitemap because it is noindex.');
}

const countScriptMatches = (html, needle) => [...html.matchAll(new RegExp(needle, 'gi'))].length;

for (const route of routes) {
  const relative = route === '/' ? 'index.html' : path.join(route.slice(1), 'index.html');
  const file = path.join(dist, relative);
  if (!fs.existsSync(file)) {
    failures.push(`${route}: prerendered HTML missing (${relative})`);
    continue;
  }

  const html = fs.readFileSync(file, 'utf8');
  const title = html.match(/<title>([^<]+)<\/title>/i)?.[1] || '';
  const description = html.match(/<meta name="description" content="([^"]*)"/i)?.[1] || '';
  const robots = html.match(/<meta name="robots" content="([^"]*)"/i)?.[1] || '';
  const canonical = html.match(/<link rel="canonical" href="([^"]+)"/i)?.[1] || '';
  const h1 = html.match(/<h1>([^<]+)<\/h1>/i)?.[1] || '';

  if (!title) failures.push(`${route}: missing title`);
  if (!description) failures.push(`${route}: missing meta description`);
  if (robots !== 'index, follow') failures.push(`${route}: expected index, follow but found "${robots}"`);
  if (canonical !== `${SITE}${route === '/' ? '/' : route}`) failures.push(`${route}: missing or incorrect canonical`);
  if (!h1) failures.push(`${route}: missing prerendered H1`);
  if (!html.includes('application/ld+json')) failures.push(`${route}: missing JSON-LD structured data`);
  const jsonLdBlocks = [...html.matchAll(/<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)];
  if (jsonLdBlocks.length === 0) failures.push(`${route}: missing parseable JSON-LD block`);
  for (const block of jsonLdBlocks) {
    try {
      const structuredData = JSON.parse(block[1]);
      if (!structuredData || typeof structuredData !== 'object' || !structuredData['@type']) failures.push(`${route}: JSON-LD must contain a schema @type`);
    } catch {
      failures.push(`${route}: invalid JSON-LD syntax`);
    }
  }
  if (route.startsWith('/tools/') || ['/about', '/privacy', '/terms', '/faq', '/contact'].includes(route)) {
    if (!html.includes('class="guide-details"')) failures.push(`${route}: missing prerendered detailed guide or policy content`);
    const guideSections = [...html.matchAll(/<section\b/g)].length;
    if (guideSections < 2) failures.push(`${route}: expected at least two detailed content sections`);
    const visibleText = html.replace(/<script[\s\S]*?<\/script>/gi, ' ').replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    if (visibleText.length < 650) failures.push(`${route}: prerendered page content is too short (${visibleText.length} characters)`);
  }
  if (!/property="og:title"/i.test(html) || !/property="og:description"/i.test(html)) failures.push(`${route}: missing Open Graph title or description`);
  if (!/name="twitter:card"/i.test(html)) failures.push(`${route}: missing Twitter card metadata`);
  if (countScriptMatches(html, 'pagead2\\.googlesyndication\\.com/pagead/js/adsbygoogle\\.js') > 1) {
    failures.push(`${route}: duplicate AdSense verification script detected`);
  }
  if (/ca-pub-XXXXXXXXXXXXXXXX/i.test(html) || /G-XXXXXXXXXX/.test(html) || /support@example\.com/i.test(html)) {
    failures.push(`${route}: leaked placeholder AdSense, GA4, or email value detected in built HTML`);
  }
  if (countScriptMatches(html, 'googletagmanager\\.com/(?:gtag|gtm)\\.js') > 1) {
    failures.push(`${route}: duplicate Google tag/GTM script detected`);
  }

  if (titles.has(title)) failures.push(`${route}: duplicate title with ${titles.get(title)}`);
  titles.set(title, route);

  for (const image of html.matchAll(/<img\b[^>]*>/gi)) {
    if (!/\balt\s*=/.test(image[0])) failures.push(`${route}: image missing alt text`);
  }
}

const historyFile = path.join(dist, 'history', 'index.html');
if (!fs.existsSync(historyFile)) {
  failures.push('/history: prerendered HTML missing.');
} else {
  const historyHtml = fs.readFileSync(historyFile, 'utf8');
  if (!/name="robots" content="noindex, nofollow"/i.test(historyHtml)) {
    failures.push('/history: must be noindex, nofollow.');
  }
  if (countScriptMatches(historyHtml, 'pagead2\\.googlesyndication\\.com/pagead/js/adsbygoogle\\.js') > 0) {
    failures.push('/history: must not contain AdSense verification script.');
  }
  if (countScriptMatches(historyHtml, 'googletagmanager\\.com/(?:gtag|gtm)\\.js') > 0) {
    failures.push('/history: must not contain Google Analytics or GTM tracking script.');
  }
  if (routes.includes('/history')) failures.push('/history: must stay out of sitemap.');
}

const notFoundFile = path.join(dist, '404.html');
if (!fs.existsSync(notFoundFile)) {
  failures.push('dist/404.html is missing.');
} else {
  const notFoundHtml = fs.readFileSync(notFoundFile, 'utf8');
  if (!/<title>Page Not Found \| BGPic<\/title>/i.test(notFoundHtml)) failures.push('404.html: incorrect title.');
  if (!/name="robots" content="noindex, nofollow"/i.test(notFoundHtml)) failures.push('404.html: must be noindex, nofollow.');
  if (!/<h1>Page not found<\/h1>/i.test(notFoundHtml)) failures.push('404.html: missing 404 heading.');
  if (/<link[^>]+rel=["']canonical["']/i.test(notFoundHtml)) failures.push('404.html: must not declare a canonical URL.');
  if (countScriptMatches(notFoundHtml, 'pagead2\\.googlesyndication\\.com/pagead/js/adsbygoogle\\.js') > 0) {
    failures.push('404.html: must not contain AdSense verification script.');
  }
  if (countScriptMatches(notFoundHtml, 'googletagmanager\\.com/(?:gtag|gtm)\\.js') > 0) {
    failures.push('404.html: must not contain Google Analytics or GTM tracking script.');
  }
  if (!notFoundHtml.includes('id="root"')) failures.push('404.html: missing application root.');
}

const adsTxtFile = path.join(dist, 'ads.txt');
if (!fs.existsSync(adsTxtFile)) {
  failures.push('dist/ads.txt is missing.');
} else {
  const adsTxt = fs.readFileSync(adsTxtFile, 'utf8');
  if (/<html/i.test(adsTxt)) failures.push('dist/ads.txt must be plain text, not HTML.');
  if (/pub-X+|pub-0{16}/i.test(adsTxt)) failures.push('dist/ads.txt contains a placeholder publisher ID.');
  if (!/^google\.com,\s*pub-\d{16},\s*(DIRECT|RESELLER),\s*f08c47fec0942fa0/im.test(adsTxt)) {
    failures.push('dist/ads.txt must contain a valid Google AdSense seller line (google.com, pub-..., DIRECT/RESELLER, f08c47fec0942fa0).');
  }
}

const robotsTxtFile = path.join(dist, 'robots.txt');
if (!fs.existsSync(robotsTxtFile)) {
  failures.push('dist/robots.txt is missing.');
} else {
  const robotsTxt = fs.readFileSync(robotsTxtFile, 'utf8');
  if (!robotsTxt.includes(`${SITE}/sitemap.xml`)) failures.push('dist/robots.txt must reference the canonical sitemap URL.');
}

const swFile = path.join(dist, 'sw.js');
if (fs.existsSync(swFile)) {
  const swContent = fs.readFileSync(swFile, 'utf8');
  if (!swContent.includes('denylist')) {
    failures.push('dist/sw.js: NavigationRoute must configure denylist to exclude ads.txt, robots.txt, and sitemap.xml.');
  }
}

if (failures.length) {
  console.error('SEO and route audit failed:');
  for (const failure of failures) console.error(`- ${failure}`);
  process.exitCode = 1;
} else {
  console.log(`SEO and route audit passed for ${routes.length} sitemap routes, ads.txt, robots.txt, /history noindex, and custom 404 page.`);
}
