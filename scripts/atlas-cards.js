#!/usr/bin/env node
'use strict';

// Draws the small map of each region that the home page shows for the next
// evening: assets/atlas/cards/<region>.webp, from the shapes of the Atlas
// (assets/atlas/). The pins are not in the picture: index.html places them with
// the box written to _data/atlas_cards.yml (left, top, width, height in map
// units: x = longitude * 68.8, y = -latitude * 100).
//
//   node scripts/atlas-cards.js
//
// A region with no wine poured yet also gets <region>--coming.webp, in the
// lighter tint the Atlas uses for it; index.html picks the right one.
//
// Run it only when the shapes change, or when a new region gets its first wines.

const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const sharp = require('sharp');

const REPO = path.join(__dirname, '..');
const DIR = path.join(REPO, 'assets', 'atlas');
const read = (f) => fs.readFileSync(path.join(REPO, f), 'utf8');
const base = JSON.parse(fs.readFileSync(path.join(DIR, 'base.json')));
const chapters = yaml.load(read('_data/atlas.yml')).chapters;
const colour = (r) => read(`_chapters/${chapters[r] || 'grape-studies'}.md`).match(/^color: "(#\w+)"/m)[1];
const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const nights = yaml.load(read('_data/tastings.yml'));
const poured = (r) => nights.some((t) => t.status === 'past' && (t.wines || []).some((w) => w.region === r));
const W = 1400, H = 900;

(async () => {
  fs.mkdirSync(path.join(DIR, 'cards'), { recursive: true });
  let out = '# Written by scripts/atlas-cards.js, do not edit by hand: the box of each map card.\n';
  for (const [name, r] of Object.entries(base.regions)) {
    const s = slug(name), f = JSON.parse(fs.readFileSync(path.join(DIR, `${s}.json`)));
    const [a, b, c, d] = r.b, bw = (b - a) * 68.8, bh = (d - c) * 100;
    const h = Math.max(bh * 1.5, bw * 1.6 * H / W), w = h * W / H, k = 1 / 1000;
    // the region sits right of the middle, the title of the card left of it
    const x = (a + b) / 2 * 68.8 - w * 0.6, y = -(c + d) / 2 * 100 - h * 0.52;
    const rel = fs.readFileSync(path.join(DIR, 'relief', `${s}.webp`));
    const [ra, rb, rc, rd] = f.relief[''];
    const png = (await sharp(rel).png().toBuffer()).toString('base64');
    const areas = Object.values(f.areas).map((z) => `<path d="${z.d}"/>`).join('');
    const draw = (tint) => `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="${x} ${y} ${w} ${h}">
<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#D7E0E3"/><path d="${base.land}${base.france}" fill="#ECE8DF"/>
<image xlink:href="data:image/png;base64,${png}" x="${ra * 68.8}" y="${-rd * 100}" width="${(rb - ra) * 68.8}" height="${(rd - rc) * 100}" preserveAspectRatio="none" opacity=".55"/>
<g transform="scale(${k})"><path d="${f.water}" fill="#A9BFCA" stroke="#A9BFCA" stroke-width="${w / W * 1500}"/><g fill="${colour(name)}" fill-opacity="${tint}" stroke="${colour(name)}" stroke-width="${w / W * 900}">${areas}</g></g></svg>`;
    const save = (tint, file) => sharp(Buffer.from(draw(tint)), { unlimited: true }).webp({ quality: 74 }).toFile(path.join(DIR, 'cards', `${file}.webp`));
    await save(0.55, s);
    if (!poured(name)) await save(0.3, `${s}--coming`);
    out += `"${name}": { slug: ${s}, x: ${x.toFixed(2)}, y: ${y.toFixed(2)}, w: ${w.toFixed(2)}, h: ${h.toFixed(2)} }\n`;
  }
  fs.writeFileSync(path.join(REPO, '_data', 'atlas_cards.yml'), out);
  console.log(out);
})();
