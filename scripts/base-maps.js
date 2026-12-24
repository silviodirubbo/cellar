#!/usr/bin/env node
'use strict';

// Draws the empty maps (land, borders, rivers) that the map, grape and
// chapter pages use, and the numbers that place a point on them:
//
//   _includes/maps/<name>.svg   the drawing
//   _data/maps.yml              its size and scale
//
// Only needed to change a map's frame or add one. A new wine region or
// evening needs a line in _data/places.yml instead, not this script.
//
//   npm install --no-save world-atlas topojson-client && node base-maps.js
//
// Land and borders: Natural Earth (public domain), through world-atlas.
// Rivers (rivers.json): World Data Bank II, from GSHHG.
//
// The projection is a plain grid (longitude and latitude straight to x and
// y, narrowed for the map's middle latitude), so Liquid can place points:
//   x = (lon - lon0) * kx      y = (lat1 - lat) * ky

const fs = require('fs');
const path = require('path');
const dir = process.env.GEO_MODULES || path.join(__dirname, 'node_modules');
const topo = require(path.join(dir, 'topojson-client'));
const atlas = (n) => JSON.parse(fs.readFileSync(path.join(dir, 'world-atlas', n), 'utf8'));
const rivers = require('./rivers.json');
const REPO = path.join(__dirname, '..');

const MAPS = {
  europe: { w: 640, lon: [-7, 16.4], lat: [35.6, 53.6], res: '50m', stroke: 1.4 },
  loire: { w: 760, lon: [-2.4, 3.6], lat: [46.55, 48.25], res: '10m', river: 'loire', stroke: 1.6 },
  rhone: { w: 480, lon: [3.75, 6.05], lat: [43.72, 45.86], res: '10m', river: 'rhone', stroke: 1.6 },
  jura: { w: 640, lon: [4.7, 6.6], lat: [46.1, 47.15], res: '10m', stroke: 1.6 },
  alsace: { w: 640, lon: [6.4, 8.5], lat: [47.45, 48.75], res: '10m', river: 'rhine', stroke: 1.6 },
};

const data = ['# Written by scripts/base-maps.js, do not edit by hand.', '# x = (lon - lon0) * kx, y = (lat1 - lat) * ky'];
fs.mkdirSync(path.join(REPO, '_includes', 'maps'), { recursive: true });
for (const [name, m] of Object.entries(MAPS)) {
  const [lon0, lon1] = m.lon, [lat0, lat1] = m.lat;
  const kx = m.w / (lon1 - lon0);
  const ky = kx / Math.cos((lat0 + lat1) / 2 * Math.PI / 180);
  const h = Math.round((lat1 - lat0) * ky);
  const P = 40;   // the coast may run this far outside the frame
  const p = ([x, y]) => [Math.max(-P, Math.min(m.w + P, (x - lon0) * kx)), Math.max(-P, Math.min(h + P, (lat1 - y) * ky))];
  // points closer than 1.3 units to the last one add weight, not detail
  const line = (ring) => {
    let last = [1e9, 1e9];
    return ring.map(p).filter((c) => Math.hypot(c[0] - last[0], c[1] - last[1]) > 1.3 && (last = c)).map((c) => c.map((n) => +n.toFixed(1)).join(' '));
  };
  const near = (ring) => ring.some(([x, y]) => x > lon0 - 1 && x < lon1 + 1 && y > lat0 - 1 && y < lat1 + 1) || ring.length > 200;
  const w = atlas(`countries-${m.res}.json`);
  let land = '';
  for (const f of topo.feature(w, w.objects.countries).features) {
    const g = f.geometry;
    if (!g) continue;
    for (const poly of g.type === 'Polygon' ? [g.coordinates] : g.coordinates) {
      if (!near(poly[0]) || poly[0].some(([x]) => x > 100 || x < -40)) continue;
      for (const ring of poly) { const c = line(ring); if (c.length > 3) land += `M${c.join('L')}Z`; }
    }
  }
  let s = `<rect width="${m.w}" height="${h}" class="map-sea"/><path class="map-land" stroke-width="${m.stroke}" d="${land}"/>`;
  if (m.river) s += `<path class="map-river" d="M${line(rivers[m.river]).join('L')}"/>`;
  fs.writeFileSync(path.join(REPO, '_includes', 'maps', `${name}.svg`), s + '\n');
  data.push(`${name}: { w: ${m.w}, h: ${h}, lon0: ${lon0}, lat1: ${lat1}, kx: ${kx.toFixed(4)}, ky: ${ky.toFixed(4)} }`);
}
data.push('# circle size by number of wines, from 0');
data.push(`radius: [${Array.from({ length: 81 }, (_, n) => (n ? 4 + 3.3 * Math.sqrt(n) : 0).toFixed(1)).join(', ')}]`);
fs.writeFileSync(path.join(REPO, '_data', 'maps.yml'), data.join('\n') + '\n');
console.log(data.slice(2, 7).join('\n'));
