import fs from 'node:fs';
import path from 'node:path';
import {SEO_PAGES} from '../src/data/seoPages.js';

const root = process.cwd();
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');
const failures = [];

function captureAll(source, pattern) {
  return [...source.matchAll(pattern)].map((match) => match[1]);
}

function compareSets(label, expected, actual) {
  const actualSet = new Set(actual);
  for (const value of expected) {
    if (!actualSet.has(value)) failures.push(`${label}: missing ${value}`);
  }
  const expectedSet = new Set(expected);
  for (const value of actualSet) {
    if (!expectedSet.has(value)) failures.push(`${label}: unexpected ${value}`);
  }
}

const appSource = read('src/App.tsx');
const contextSource = read('src/context/StudioContext.tsx');
const prerenderSource = read('scripts/prerender-routes.mjs');
const seoContentSource = read('src/components/ToolSeoContent.tsx');
const sitemapSource = read('public/sitemap.xml');
const vercelConfig = JSON.parse(read('vercel.json'));

const appRoutes = captureAll(appSource, /case\s+['"]([^'"]+)['"]\s*:/g);
const metaRoutes = Object.keys(SEO_PAGES);
const toolContentBlock = seoContentSource.match(/const CONTENT:[\s\S]*?=\s*\{([\s\S]*?)\n\};/)?.[1] || '';
const prerenderRoutes = captureAll(prerenderSource, /\{\s*path:\s*'([^']+)'/g).filter((route) => route !== '/404.html');
const sitemapRoutes = captureAll(sitemapSource, /<loc>[^<]*?(https?:\/\/[^<]+)<\/loc>/g)
  .map((url) => new URL(url).pathname || '/');
const toolSeoRoutes = captureAll(toolContentBlock, /^\s*['"]([^'"]+)['"]\s*:/gm);
const redirects = vercelConfig.redirects || [];
const redirectSources = redirects.map((item) => item.source);
const redirectTargets = redirects.map((item) => item.destination);

if (new Set(appRoutes).size !== appRoutes.length) failures.push('App.tsx contains duplicate route cases.');
if (new Set(metaRoutes).size !== metaRoutes.length) failures.push('src/data/seoPages.js contains duplicate route metadata.');
if (new Set(prerenderRoutes).size !== prerenderRoutes.length) failures.push('Prerender configuration contains duplicate routes.');

compareSets('Route metadata', appRoutes, metaRoutes);
compareSets('Prerender output', appRoutes, prerenderRoutes);
compareSets('Sitemap', appRoutes.filter((route) => route !== '/history'), sitemapRoutes);
compareSets(
  'Tool SEO content',
  appRoutes.filter((route) => route.startsWith('/tools/') && route !== '/tools'),
  toolSeoRoutes
);

for (const destination of redirectTargets) {
  if (!appRoutes.includes(destination)) failures.push(`Vercel redirect destination is not an application route: ${destination}`);
}

function walk(directory) {
  const entries = fs.readdirSync(directory, {withFileTypes: true});
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...walk(fullPath));
    else if (/\.(tsx?|jsx?)$/.test(entry.name)) files.push(fullPath);
  }
  return files;
}

const knownNavigationTargets = new Set([...appRoutes, ...redirectSources, ...redirectTargets]);
for (const file of walk(path.join(root, 'src'))) {
  const source = fs.readFileSync(file, 'utf8');
  const targets = [...source.matchAll(/(['"`])(\/tools\/[a-z0-9/_-]+)\1/g)].map((match) => match[2]);
  for (const target of targets) {
    if (!knownNavigationTargets.has(target)) {
      failures.push(`${path.relative(root, file)}: navigation points to an unknown tool route ${target}`);
    }
  }
}

if (failures.length) {
  console.error('Route consistency audit failed:');
  for (const failure of failures) console.error(`- ${failure}`);
  process.exitCode = 1;
} else {
  console.log(`Route consistency audit passed for ${appRoutes.length} application routes, sitemap, prerender output, SEO content and internal tool links.`);
}
