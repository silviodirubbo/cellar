#!/usr/bin/env node
'use strict';

// Checks that the site's data and the files it points to agree. Run by
// the Check workflow on every push, or locally:
//
//   cd scripts && npm install && node validate-data.js
//
// Errors (exit 1): a broken reference that shows on the site or would
// break a build, a page or a sync. Warnings: worth a look, never fail.
//
//   - slugs: unique, lowercase words joined by hyphens
//   - chapter: one of _chapters/*.md when present; a slot whose theme is
//     not decided yet carries no chapter (see README, "Theme-less slots")
//   - tags: each one listed in _data/tags.yml
//   - wine images: the file exists under assets/tastings/
//   - decks: _tastings/<slug>.html exists when slides: true, and every
//     deck file matches a tasting slug; a deck without slides: true (staged
//     for review before activation) is a warning. A deck whose front
//     matter has unlisted: true is a standalone deck reached by direct URL
//     only: it needs no tasting, and must not share a slug with one
//   - availability: every key in _data/availability.yml is a tasting
//   - tastings_only: true when present (an evening shown on the Tastings page
//     alone); it has no chapter, places or cost, and no entry in the files
//     that would put it elsewhere on the site
//   - capacity: a whole number above 0 when present; an upcoming tasting
//     without one gets a warning (the site then assumes 6)
//   - start_time, end_time: "HH:MM" in quotes when present
//   - force_fully_booked: true when present (a display override)
//   - night_after.yml: slugs, line names and bottle numbers
//   - painting_stories.yml and atlas.yml: slugs, wines, regions, a source for
//     every story that shows
//   - Story pages: tasting_slug, tasting_slug_a and tasting_slug_b point
//     to existing tastings
//   - status: a dated tasting in the past still marked upcoming (the daily
//     sync fixes it) is a warning

const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');

const REPO = path.join(__dirname, '..');
const rel = (...p) => path.join(REPO, ...p);
const load = (f) => yaml.load(fs.readFileSync(rel(f), 'utf8')) || {};

const errors = [];
const warnings = [];
const err = (m) => errors.push(m);
const warn = (m) => warnings.push(m);

const tastings = load('_data/tastings.yml');
const tags = new Set(load('_data/tags.yml').map((t) => t.name));
const availability = load('_data/availability.yml');
const chapters = new Set(fs.readdirSync(rel('_chapters')).filter((f) => f.endsWith('.md')).map((f) => f.slice(0, -3)));
const decks = new Set(fs.readdirSync(rel('_tastings')).filter((f) => f.endsWith('.html')).map((f) => f.slice(0, -5)));

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Zurich' }).format(new Date());
const iso = (d) => (d instanceof Date ? d.toISOString().slice(0, 10) : d ? String(d) : null);

const slugs = new Set();
for (const t of tastings) {
  const s = t.slug;
  const where = `tastings.yml ${s || '(no slug)'}`;
  if (!s || !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(s)) err(`${where}: slug must be lowercase words joined by hyphens`);
  if (slugs.has(s)) err(`${where}: duplicate slug`);
  slugs.add(s);

  if (t.chapter !== undefined && !chapters.has(t.chapter)) err(`${where}: chapter "${t.chapter}" has no _chapters/${t.chapter}.md`);
  for (const tag of t.tags || []) if (!tags.has(tag)) err(`${where}: tag "${tag}" is not in _data/tags.yml`);

  (t.wines || []).forEach((w, i) => {
    if (w.image && !fs.existsSync(rel('assets/tastings', w.image))) err(`${where}: wine ${i + 1} image not found: assets/tastings/${w.image}`);
  });

  if (t.slides === true && !decks.has(s)) err(`${where}: slides: true but _tastings/${s}.html does not exist`);
  if (t.slides !== true && decks.has(s)) warn(`${where}: _tastings/${s}.html exists but slides is not true (a deck staged for review, unlinked until activated)`);

  if (decks.has(s)) {
    const hidden = /^sitemap: false\s*$/m.test(fs.readFileSync(rel('_tastings', `${s}.html`), 'utf8').split('\n---')[0]);
    if (t.slides === true && hidden && !t.tastings_only) warn(`${where}: slides: true but _tastings/${s}.html still has sitemap: false (delete that line)`);
    if (t.slides !== true && !hidden) warn(`${where}: _tastings/${s}.html is not ready but is listed in the sitemap (add sitemap: false)`);
  }

  if (t.capacity !== undefined && !(Number.isInteger(t.capacity) && t.capacity > 0)) err(`${where}: capacity must be a whole number above 0`);
  if (t.force_fully_booked !== undefined && t.force_fully_booked !== true) err(`${where}: force_fully_booked must be true when present (delete the line to turn it off)`);
  if (t.status === 'upcoming' && t.capacity === undefined && !t.tastings_only) warn(`${where}: upcoming without capacity (the site assumes 6)`);

  if (t.tastings_only !== undefined && t.tastings_only !== true) err(`${where}: tastings_only must be true when present (delete the line to turn it off)`);
  if (t.tastings_only) for (const k of ['chapter', 'chapter_order', 'capacity', 'cost_estimate', 'force_fully_booked']) if (t[k] !== undefined) err(`${where}: tastings_only, so it takes no ${k}`);

  for (const k of ['start_time', 'end_time']) {
    if (t[k] !== undefined && !/^([01]\d|2[0-3]):[0-5]\d$/.test(t[k])) err(`${where}: ${k} must be "HH:MM", in quotes`);
  }

  const d = iso(t.date);
  if (t.status === 'upcoming' && !t.date_tbd && d && d < today) warn(`${where}: dated ${d} but still upcoming (the daily sync will mark it past)`);
}

const deckMeta = (d) => {
  const fm = (fs.readFileSync(rel('_tastings', `${d}.html`), 'utf8').match(/^---\n([\s\S]*?)\n---/) || [])[1];
  return fm ? yaml.load(fm) || {} : {};
};
for (const d of decks) {
  const unlisted = deckMeta(d).unlisted === true;
  if (unlisted && slugs.has(d)) err(`_tastings/${d}.html: unlisted: true but tastings.yml has a tasting with this slug (an unlisted deck stays out of the data)`);
  if (!unlisted && !slugs.has(d)) err(`_tastings/${d}.html: no tasting with slug "${d}" (deck filename and slug must match)`);
}
for (const k of Object.keys(availability)) if (!slugs.has(k)) err(`availability.yml: key "${k}" has no tasting`);

// The night after: numbers and lines must be usable, and a half-written
// block (its page stays hidden) is worth a warning
const nights = load('_data/night_after.yml');
for (const [slug, n] of Object.entries(nights)) {
  const where = `night_after.yml ${slug}`;
  const t = tastings.find((x) => x.slug === slug);
  if (!t) { err(`${where}: no tasting with this slug`); continue; }
  const keys = ['remember_1', 'remember_2', 'remember_3', 'bottle', 'try_next'];
  for (const k of Object.keys(n || {})) if (!keys.includes(k)) err(`${where}: unknown line "${k}"`);
  const empty = keys.filter((k) => !n || n[k] === null || n[k] === undefined || String(n[k]).trim() === '');
  if (n && n.bottle && !(Number.isInteger(n.bottle) && n.bottle >= 1 && n.bottle <= (t.wines || []).length)) err(`${where}: bottle must be a number from 1 to ${(t.wines || []).length}`);
  if (empty.length && empty.length < keys.length) warn(`${where}: ${empty.join(', ')} still empty, so the page stays hidden`);
  if (!empty.length && t.status !== 'past') err(`${where}: written, but the evening has not been held yet`);
}

// The pages around the evenings: maps, paintings, grapes, your words
const places = load('_data/places.yml');
const paintings = load('_data/paintings.yml');
const words = load('_data/your_words.yml');
const grapes = new Set(fs.readdirSync(rel('_grapes')).map((f) => f.replace(/\.md$/, '')));
for (const t of tastings) {
  if (t.tastings_only) continue; // on no map
  for (const w of t.wines || []) if (!places.regions[w.region]) err(`tastings.yml ${t.slug}: region "${w.region}" has no place on the map (add it to _data/places.yml)`);
  if (['rhone', 'loire'].includes(t.chapter) && (t.wines || []).length && !places.evenings[t.slug] && !(places.unplaced || []).includes(t.slug)) warn(`places.yml: ${t.slug} has no number on its chapter map`);
}
for (const s of Object.keys(places.evenings)) if (!slugs.has(s)) err(`places.yml: evening "${s}" has no tasting`);
for (const [s, p] of Object.entries(paintings)) {
  if (!slugs.has(s)) err(`paintings.yml: "${s}" has no tasting`);
  if (!fs.existsSync(rel('_look', `${s}.md`))) err(`paintings.yml: ${s} has no page (_look/${s}.md)`);
  if (!p.title || !p.artist || (p.details || []).length !== 3) err(`paintings.yml ${s}: needs a title, an artist and three details`);
}
for (const f of fs.readdirSync(rel('_look'))) if (!paintings[f.replace(/\.md$/, '')]) err(`_look/${f}: not in paintings.yml`);
for (const s of Object.keys(words.grapes || {})) if (!grapes.has(s)) err(`your_words.yml: grape "${s}" has no page`);
for (const s of Object.keys(words.chapters || {})) if (!chapters.has(s)) err(`your_words.yml: chapter "${s}" does not exist`);
for (const s of Object.keys(words.paintings || {})) if (!paintings[s]) err(`your_words.yml: painting "${s}" is not in paintings.yml`);

// The stories of the paintings and the Atlas
const stories = load('_data/painting_stories.yml');
const atlas = load('_data/atlas.yml');
for (const s of Object.keys(paintings)) if (!stories[s]) err(`painting_stories.yml: no entry for "${s}" (it is in paintings.yml)`);
for (const [s, p] of Object.entries(stories)) {
  const where = `painting_stories.yml ${s}`;
  if (!slugs.has(s)) err(`${where}: no tasting with this slug`);
  if (!p.title) err(`${where}: needs a title`);
  const yes = (v) => v === true || v === 'yes';   // this reader takes yes and no as words
  for (const k of ['opened', 'checked']) if (![undefined, true, false, 'yes', 'no'].includes(p[k])) err(`${where}: "${k}" must be yes or no`);
  if ((yes(p.opened) || yes(p.checked)) && p.story && !(p.sources || []).length) err(`${where}: a story that shows needs its source`);
  if (p.pin && !(p.pin.lon && p.pin.lat && p.pin.name)) err(`${where}: a pin needs lon, lat and name`);
  if (paintings[s] && p.title !== paintings[s].title) warn(`${where}: the title differs from paintings.yml`);
}
const wineNames = new Set(tastings.flatMap((t) => (t.wines || []).map((w) => w.name)));
for (const w of Object.keys(atlas.plots)) if (!wineNames.has(w)) err(`atlas.yml plots: no wine is called "${w}"`);
for (const v of atlas.villages) if (!wineNames.has(v.wine)) err(`atlas.yml villages: no wine is called "${v.wine}"`);
for (const r of Object.keys(atlas.chapters)) if (!places.regions[r]) err(`atlas.yml chapters: region "${r}" is not in places.yml`);

// A tastings_only evening is on the Tastings page alone
for (const t of tastings.filter((x) => x.tastings_only)) {
  for (const [file, keys] of Object.entries({ 'availability.yml': availability, 'night_after.yml': nights, 'paintings.yml': paintings, 'painting_stories.yml': stories, 'places.yml evenings': places.evenings })) {
    if (t.slug in keys) err(`${file}: "${t.slug}" is tastings_only, so it takes no entry here`);
  }
}

const storyDir = rel('assets/social/instagram/stories/src');
if (fs.existsSync(storyDir)) {
  for (const f of fs.readdirSync(storyDir).filter((x) => x.endsWith('.html'))) {
    const fm = (fs.readFileSync(path.join(storyDir, f), 'utf8').match(/^---\n([\s\S]*?)\n---/) || [])[1];
    if (!fm) continue;
    const meta = yaml.load(fm) || {};
    for (const key of ['tasting_slug', 'tasting_slug_a', 'tasting_slug_b']) {
      if (meta[key] && !slugs.has(meta[key])) err(`stories/src/${f}: ${key} "${meta[key]}" has no tasting`);
    }
  }
}

for (const w of warnings) console.log(`warning: ${w}`);
for (const e of errors) console.log(`error: ${e}`);
console.log(`${tastings.length} tastings checked: ${errors.length} error(s), ${warnings.length} warning(s)`);
process.exit(errors.length ? 1 : 0);
