import fs from 'node:fs';
import path from 'node:path';
import {execFileSync} from 'node:child_process';
import {SEO_PAGES} from '../src/data/seoPages.js';

const SITE = 'https://bgpic.vercel.app';
const before = process.env.GITHUB_EVENT_BEFORE || '';
const after = process.env.GITHUB_SHA || 'HEAD';

if (!before || /^0+$/.test(before)) {
  console.log('No previous commit is available; skipping initial IndexNow submission.');
  process.exit(0);
}

const changedFiles = execFileSync('git', ['diff', '--name-only', `${before}...${after}`], {encoding: 'utf8'})
  .split('\n')
  .map((item) => item.trim())
  .filter(Boolean);

const publicRoutes = Object.entries(SEO_PAGES)
  .filter(([, page]) => !page.noindex)
  .map(([route]) => route);

const routes = new Set();
const addAll = () => publicRoutes.forEach((route) => routes.add(route));
const addTools = () => publicRoutes.filter((route) => route.startsWith('/tools/')).forEach((route) => routes.add(route));

for (const file of changedFiles) {
  if ([
    'src/data/seoPages.js',
    'src/context/StudioContext.tsx',
    'src/App.tsx',
    'scripts/prerender-routes.mjs',
    'src/components/ToolSeoContent.tsx',
    'index.html',
    'public/sitemap.xml',
    'public/robots.txt',
  ].includes(file)) {
    addAll();
  } else if (file === 'src/pages/HomePage.tsx') {
    routes.add('/');
  } else if (file === 'src/pages/ToolsDirectoryPage.tsx') {
    routes.add('/tools');
  } else if (file === 'src/pages/HistoryAndInfoPages.tsx') {
    ['/about', '/privacy', '/terms', '/faq', '/contact'].forEach((route) => routes.add(route));
  } else if (file === 'src/pages/PassportMakerPage.tsx') {
    routes.add('/tools/passport-photo-maker');
  } else if (file === 'src/pages/BulkProcessorPage.tsx') {
    routes.add('/tools/bulk-image-editor');
  } else if (file === 'src/pages/SocialMediaPage.tsx') {
    routes.add('/tools/social-media-image-maker');
  } else if (file === 'src/pages/PdfToolsPage.tsx') {
    ['/tools/image-to-pdf', '/tools/pdf-to-jpg'].forEach((route) => routes.add(route));
  } else if (file === 'src/pages/OcrMetadataUtilitiesPage.tsx') {
    ['/tools/image-to-text', '/tools/image-metadata-viewer', '/tools/image-color-tools'].forEach((route) => routes.add(route));
  } else if (/^src\/(components\/UniversalEditor|components\/editor\/|engine\/)/.test(file)) {
    addTools();
  }
}

const currentSitemapPath = path.resolve('public/sitemap.xml');
if (fs.existsSync(currentSitemapPath)) {
  const currentXml = fs.readFileSync(currentSitemapPath, 'utf8');
  const currentUrls = [...currentXml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1].trim());
  for (const url of currentUrls) {
    if (routes.has(new URL(url).pathname)) routes.add(new URL(url).pathname);
  }
  try {
    const previousXml = execFileSync('git', ['show', `${before}:public/sitemap.xml`], {encoding: 'utf8'});
    const previousUrls = [...previousXml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1].trim());
    const currentSet = new Set(currentUrls);
    for (const url of previousUrls) {
      if (!currentSet.has(url)) {
        console.log(`Sitemap URL removed: ${url}`);
        routes.add(new URL(url).pathname);
      }
    }
  } catch {
    // A missing previous sitemap is not fatal for route-specific submissions.
  }
}

const urls = [...routes].map((route) => `${SITE}${route === '/' ? '/' : route}`);
if (urls.length === 0) {
  console.log('No indexable URLs changed; skipping IndexNow.');
  process.exit(0);
}

const keyFiles = fs.readdirSync(path.resolve('public'))
  .filter((name) => /^[a-f0-9]{32}\.txt$/i.test(name));
const validKeyFile = keyFiles.find((name) => {
  const key = name.slice(0, -4);
  return fs.readFileSync(path.resolve('public', name), 'utf8').trim() === key;
});

if (!validKeyFile) {
  throw new Error('A valid IndexNow key file was not found in public/.');
}

const key = validKeyFile.slice(0, -4);
const payload = {
  host: new URL(SITE).host,
  key,
  keyLocation: `${SITE}/${validKeyFile}`,
  urlList: urls,
};

const response = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: {'Content-Type': 'application/json; charset=utf-8'},
  body: JSON.stringify(payload),
});

if (!response.ok) {
  const body = await response.text();
  throw new Error(`IndexNow submission failed (${response.status}): ${body}`);
}

console.log(`IndexNow accepted ${urls.length} changed URL(s):`);
for (const url of urls) console.log(`- ${url}`);
