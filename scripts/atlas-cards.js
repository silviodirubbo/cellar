#!/usr/bin/env node
'use strict';

// Draws the small map of each region that the home page shows for the next
// evening: assets/atlas/cards/<region>.webp has the land, the relief and the grey
// outline of the region, from the shapes of the Atlas (assets/atlas/).
// The appellations are not in the picture: their shapes, a little simplified, go
// to _data/atlas_shapes.json, and index.html colours each one poured or coming.
// Pins are placed with the box written to _data/atlas_cards.yml (left, top,
// width, height in map units: x = longitude * 68.8, y = -latitude * 100).
//
//   node scripts/atlas-cards.js
//
// Run it only when the shapes or a colour of an outline change.

const fs = require('fs');
const path = require('path');
const yaml = require('js-yaml');
const sharp = require('sharp');

const REPO = path.join(__dirname, '..');
const DIR = path.join(REPO, 'assets', 'atlas');
const read = (f) => fs.readFileSync(path.join(REPO, f), 'utf8');
const base = JSON.parse(fs.readFileSync(path.join(DIR, 'base.json')));
const cfg = yaml.load(read('_data/atlas.yml'));
const slug = (s) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
// fewer points: skip those closer than `min` to the last one kept (paths are "Mx yl dx dy ...z")
const lighter = (d, min) => d.split('z').filter(Boolean).map((ring) => {
  const [m, l] = ring.slice(1).split('l'), n = (s) => s.match(/-?\d+/g).map(Number);
  let [x, y] = n(m), sx = 0, sy = 0; const p = n(l), out = [];
  for (let i = 0; i < p.length; i += 2) { sx += p[i]; sy += p[i + 1]; if (Math.hypot(sx, sy) >= min) { out.push(sx, sy); sx = sy = 0; } }
  return out.length < 6 ? '' : `M${x} ${y}l${out.join(' ').replace(/ -/g, '-')}z`;
}).join('');
const W = 1400, H = 900;

(async () => {
  fs.mkdirSync(path.join(DIR, 'cards'), { recursive: true });
  let out = '# Written by scripts/atlas-cards.js, do not edit by hand: the box of each map card.\n';
  const shapes = {};
  for (const [name, r] of Object.entries(base.regions)) {
    const s = slug(name), f = JSON.parse(fs.readFileSync(path.join(DIR, `${s}.json`)));
    const [a, b, c, d] = r.b, bw = (b - a) * 68.8, bh = (d - c) * 100;
    const h = Math.max(bh * 1.5, bw * 1.6 * H / W), w = h * W / H, k = 1 / 1000;
    // the region sits right of the middle, the title of the card left of it
    const x = (a + b) / 2 * 68.8 - w * 0.6, y = -(c + d) / 2 * 100 - h * 0.52;
    const rel = fs.readFileSync(path.join(DIR, 'relief', `${s}.webp`));
    const [ra, rb, rc, rd] = f.relief[''];
    const png = (await sharp(rel).png().toBuffer()).toString('base64');
    const own = Object.entries(f.outline).map(([n, d]) => { const c = cfg.region_outlines[n] || cfg.outline; return `<path d="${d}" fill="${c}" fill-opacity=".15" stroke="${c}" stroke-opacity=".5" stroke-width="${w / W * 1300}"/>`; }).join('');
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${W}" height="${H}" viewBox="${x} ${y} ${w} ${h}">
<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="#D7E0E3"/><path d="${base.land}${base.france}" fill="#ECE8DF"/>
<image xlink:href="data:image/png;base64,${png}" x="${ra * 68.8}" y="${-rd * 100}" width="${(rb - ra) * 68.8}" height="${(rd - rc) * 100}" preserveAspectRatio="none" opacity=".55"/>
<g transform="scale(${k})">${own}<path d="${f.water}" fill="#A9BFCA" stroke="#A9BFCA" stroke-width="${w / W * 1500}"/></g></svg>`;
    await sharp(Buffer.from(svg), { unlimited: true }).webp({ quality: 74 }).toFile(path.join(DIR, 'cards', `${s}.webp`));
    shapes[name] = base.areas.filter((z) => z.r === name).sort((p, q) => q.ha - p.ha).map((z) => ({ k: z.k, n: z.n.toLowerCase(), d: lighter(f.areas[z.k].d, w / W * 1600) || f.areas[z.k].d }));
    out += `"${name}": { slug: ${s}, x: ${x.toFixed(2)}, y: ${y.toFixed(2)}, w: ${w.toFixed(2)}, h: ${h.toFixed(2)} }\n`;
  }
  fs.writeFileSync(path.join(REPO, '_data', 'atlas_cards.yml'), out);
  fs.writeFileSync(path.join(REPO, '_data', 'atlas_shapes.json'), JSON.stringify(shapes));
  console.log(out);
})();
