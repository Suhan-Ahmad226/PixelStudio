import fs from 'node:fs';
import path from 'node:path';

const dist = path.resolve('dist');
const sitemapPath = path.join(dist, 'sitemap.xml');
if (!fs.existsSync(sitemapPath)) throw new Error('dist/sitemap.xml is missing.');
const sitemap = fs.readFileSync(sitemapPath, 'utf8');
const routes = [...sitemap.matchAll(/<loc>https:\/\/bgpic\.vercel\.app([^<]*)<\/loc>/g)].map((match) => match[1] || '/');
const failures = [];
const titles = new Map();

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
  const canonical = html.match(/<link rel="canonical" href="([^"]+)"/i)?.[1] || '';
  const h1 = html.match(/<h1>([^<]+)<\/h1>/i)?.[1] || '';
  if (!title) failures.push(`${route}: missing title`);
  if (!description) failures.push(`${route}: missing meta description`);
  if (!canonical || canonical !== `https://bgpic.vercel.app${route === '/' ? '/' : route}`) failures.push(`${route}: missing or incorrect canonical`);
  if (!h1) failures.push(`${route}: missing prerendered H1`);
  if (!html.includes('application/ld+json')) failures.push(`${route}: missing JSON-LD structured data`);
  if (route === '/history' && !/name="robots" content="noindex, nofollow"/i.test(html)) failures.push('/history: must be noindex');
  if (titles.has(title)) failures.push(`${route}: duplicate title with ${titles.get(title)}`);
  titles.set(title, route);
  for (const image of html.matchAll(/<img\\b[^>]*>/gi)) {
    if (!/\\balt\\s*=/.test(image[0])) failures.push(`${route}: image missing alt text`);
  }
}

if (failures.length) {
  console.error('SEO prerender audit failed:');
  for (const failure of failures) console.error(`- ${failure}`);
  process.exitCode = 1;
} else {
  console.log(`SEO prerender audit passed for ${routes.length} sitemap routes.`);
}
