#!/usr/bin/env node
'use strict';

// Crawls a built copy of the site for broken internal links and missing
// assets: every href, src, srcset and CSS url() in the HTML and CSS must
// resolve to a file, and every #anchor on a page of this site must match
// an id there. External links are not fetched. Run by the Check workflow:
//
//   node scripts/check-links.js _site
//
// The site lives at the root of its own domain (baseurl is empty), so
// root-relative paths are resolved against the build folder.

const fs = require('fs');
const path = require('path');

const root = path.resolve(process.argv[2] || '_site');
const SITE = 'https://cellargeneve.com';
// fragments handled by JavaScript (forms.js), not by an element id
const SCRIPT_ANCHORS = /^(join-|propose$)/;
// addresses inside the Atlas (assets/js/atlas.js): a painting, a grape, an
// evening's wines, or a region with an appellation; the parts must exist
const yaml = require('js-yaml');
const data = (f) => yaml.load(fs.readFileSync(path.join(__dirname, '..', '_data', f), 'utf8'));
const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const regions = new Set(Object.keys(data('places.yml').regions).map(slug));
const evenings = new Set(data('tastings.yml').filter((t) => !t.tastings_only).map((t) => t.slug));
const stories = data('painting_stories.yml');
const grapes = new Set(fs.readdirSync(path.join(__dirname, '..', '_grapes')).map((f) => f.replace(/\.md$/, '')));
function onAtlas(hash) {
  const [a, b, c] = hash.split('/');
  if (a === 'painting') return !!(stories[b] && stories[b].pin);
  if (a === 'grape') return grapes.has(b) && (!c || regions.has(c));
  if (a === 'wines') return evenings.has(b);
  return regions.has(a);
}

const files = [];
(function walk(dir) {
  for (const f of fs.readdirSync(dir)) {
    const p = path.join(dir, f);
    if (fs.statSync(p).isDirectory()) walk(p); else files.push(p);
  }
})(root);

const problems = [];
const anchors = [];

function resolve(from, url) {
  url = url.trim();
  if (!url || /^(mailto:|tel:|data:|webcal:|javascript:|#)/.test(url)) return null;
  if (url === SITE || url.startsWith(SITE + '/')) url = url.slice(SITE.length) || '/';
  if (/^(https?:)?\/\//.test(url)) return null; // external
  const [p, hash] = url.split('#');
  const clean = decodeURIComponent(p.split('?')[0]);
  if (!clean) return null;
  let abs;
  if (clean.startsWith('/')) {
    abs = path.join(root, clean);
  } else {
    abs = path.join(path.dirname(from), clean);
  }
  if (fs.existsSync(abs) && fs.statSync(abs).isDirectory()) abs = path.join(abs, 'index.html');
  return { abs, hash };
}

function check(from, url) {
  const r = resolve(from, url);
  if (!r) return;
  const page = path.relative(root, from);
  if (!fs.existsSync(r.abs)) { problems.push(`${page}: ${url} (not found)`); return; }
  if (r.hash && r.abs === path.join(root, 'atlas', 'index.html')) {
    if (!onAtlas(decodeURIComponent(r.hash))) problems.push(`${page}: ${url} (not a place on the Atlas)`);
    return;
  }
  if (r.hash && r.abs.endsWith('.html') && !SCRIPT_ANCHORS.test(r.hash)) anchors.push([page, url, r.abs, r.hash]);
}

for (const f of files) {
  if (f.endsWith('.html')) {
    const s = fs.readFileSync(f, 'utf8').replace(/<!--[\s\S]*?-->/g, '');
    for (const m of s.matchAll(/\s(?:href|src|poster)\s*=\s*["']([^"']+)["']/g)) check(f, m[1]);
    // link preview images (og:image, twitter:image)
    for (const m of s.matchAll(/<meta\s[^>]*:image"\s+content="([^"]+)"/g)) check(f, m[1]);
    for (const m of s.matchAll(/\ssrcset\s*=\s*["']([^"']+)["']/g)) m[1].split(',').forEach((x) => check(f, x.trim().split(/\s+/)[0]));
    for (const m of s.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)) check(f, m[1]);
  } else if (f.endsWith('.css')) {
    const s = fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const m of s.matchAll(/url\(\s*['"]?([^'")]+)['"]?\s*\)/g)) check(f, m[1]);
  }
}

const idCache = new Map();
for (const [page, url, abs, hash] of anchors) {
  if (!idCache.has(abs)) idCache.set(abs, new Set([...fs.readFileSync(abs, 'utf8').matchAll(/\sid=["']([^"']+)["']/g)].map((m) => m[1])));
  if (!idCache.get(abs).has(decodeURIComponent(hash))) problems.push(`${page}: ${url} (no element with id "${hash}")`);
}

const pages = files.filter((f) => f.endsWith('.html')).length;
for (const p of [...new Set(problems)]) console.log(`error: ${p}`);
console.log(`${pages} pages crawled: ${problems.length} broken link(s) or missing asset(s)`);
process.exit(problems.length ? 1 : 0);
