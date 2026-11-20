/**
 * Generates public/sitemap.xml from the public Supabase data.
 * Run manually after publishing content, or from CI before a deployment:
 *
 *   npm run sitemap
 *
 * SITE_URL overrides VITE_SITE_URL, which is used as the canonical origin.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

function readDotEnv() {
  try {
    const raw = readFileSync(resolve(root, '.env'), 'utf8').replace(/^\uFEFF/, '');
    return Object.fromEntries(
      raw
        .split(/\r?\n/)
        .filter((line) => line.trim() && !line.trim().startsWith('#'))
        .map((line) => {
          const index = line.indexOf('=');
          return [line.slice(0, index).trim(), line.slice(index + 1).trim().replace(/^["']|["']$/g, '')];
        })
    );
  } catch {
    return {};
  }
}

const env = readDotEnv();
const supabaseUrl = (process.env.VITE_SUPABASE_URL || env.VITE_SUPABASE_URL || '').replace(/\/+$/, '');
const anonKey = process.env.VITE_SUPABASE_ANON_KEY || env.VITE_SUPABASE_ANON_KEY || '';
const siteUrl = (process.env.SITE_URL || env.VITE_SITE_URL || 'https://dz-marine-project-alphawisky1990-3260s-projects.vercel.app').replace(/\/+$/, '');

if (!supabaseUrl || !anonKey) {
  console.error('Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY in .env');
  process.exit(1);
}

const headers = { apikey: anonKey, Authorization: `Bearer ${anonKey}` };

async function fetchRows(path) {
  const response = await fetch(`${supabaseUrl}/rest/v1/${path}`, { headers });
  if (!response.ok) {
    throw new Error(`Supabase request failed (${response.status}): ${path}`);
  }
  return response.json();
}

function escapeXml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function urlEntry(loc, lastmod, changefreq, priority) {
  return [
    '  <url>',
    `    <loc>${escapeXml(loc)}</loc>`,
    ...(lastmod ? [`    <lastmod>${escapeXml(lastmod)}</lastmod>`] : []),
    `    <changefreq>${changefreq}</changefreq>`,
    `    <priority>${priority}</priority>`,
    '  </url>',
  ].join('\n');
}

const staticPages = [
  { path: '/', changefreq: 'daily', priority: '1.0' },
  { path: '/listings', changefreq: 'daily', priority: '0.9' },
  { path: '/stores', changefreq: 'weekly', priority: '0.8' },
  { path: '/directory', changefreq: 'monthly', priority: '0.7' },
  { path: '/privacy', changefreq: 'yearly', priority: '0.2' },
  { path: '/terms', changefreq: 'yearly', priority: '0.2' },
];

const [listings, stores] = await Promise.all([
  fetchRows('listings?select=id,created_at&status=eq.approved&order=created_at.desc&limit=5000'),
  fetchRows('stores?select=slug,created_at&order=created_at.desc&limit=2000'),
]);

const entries = [
  ...staticPages.map((page) => urlEntry(`${siteUrl}${page.path}`, null, page.changefreq, page.priority)),
  ...listings.map((listing) =>
    urlEntry(
      `${siteUrl}/listings/${listing.id}`,
      typeof listing.created_at === 'string' ? listing.created_at.slice(0, 10) : null,
      'weekly',
      '0.8'
    )
  ),
  ...stores.map((store) =>
    urlEntry(
      `${siteUrl}/stores/${store.slug}`,
      typeof store.created_at === 'string' ? store.created_at.slice(0, 10) : null,
      'weekly',
      '0.7'
    )
  ),
];

const xml = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ...entries,
  '</urlset>',
  '',
].join('\n');

writeFileSync(resolve(root, 'public/sitemap.xml'), xml, 'utf8');
console.log(`sitemap.xml written: ${listings.length} listings, ${stores.length} stores, ${siteUrl}`);
