#!/usr/bin/env node
'use strict';

// Makes the small copies of the tasting covers and bottle pictures that the
// Home, Tastings and Wines pages show, so those pages do not download the
// full files. The originals are never touched: decks and stories keep them.
//
//   node scripts/small-images.js          write missing or outdated copies
//   node scripts/small-images.js --check  exit 1 if any is missing or outdated
//
// Run it after adding or replacing a cover or a bottle image. The Check
// workflow runs the --check form on every push.
//
// For an original assets/tastings/<path> it writes WebP files:
//   assets/small/<path>.webp        a bottle, or a cover for the schedule cards
//                                   and "The night after" pages
//   assets/small/<path>.mid.webp    a cover for tiles and phones, without side bands
//   assets/small/<path>.thumb.webp  a cover for the archive list
//   assets/small/<slug>/look-1.webp  the details of a painting, cut out as
//                                   _data/paintings.yml says (look-0: the whole
//                                   picture, when the cover has side bands)
// and lists the original in _data/small_images.yml with a fingerprint of its
// contents, which --check compares and the pages add to the address (?v=).
// An image that is not in that file yet is shown at full size, so
// forgetting to run this costs speed, never a missing picture.

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const yaml = require('js-yaml');

const REPO = path.join(__dirname, '..');
const ASSETS = path.join(REPO, 'assets', 'tastings');
const SMALL = path.join(REPO, 'assets', 'small');
const OUT = path.join(REPO, '_data', 'small_images.yml');

// longest sides in real pixels: about twice the size on the page, for sharp screens
const COVER = { width: 1400 };
const MID = { width: 700 };
const THUMB = { width: 160, height: 160, fit: 'cover' };
const BOTTLE = { width: 600, height: 700, fit: 'inside' };

function originals() {
  const keys = new Set();
  for (const dir of fs.readdirSync(ASSETS)) {
    const full = path.join(ASSETS, dir);
    if (!fs.statSync(full).isDirectory()) continue;
    for (const f of fs.readdirSync(full)) if (f.startsWith('cover')) keys.add(`${dir}/${f}`);
  }
  const tastings = yaml.load(fs.readFileSync(path.join(REPO, '_data', 'tastings.yml'), 'utf8'));
  for (const t of tastings) for (const w of t.wines || []) if (w.image) keys.add(w.image);
  const found = [...keys].filter((k) => fs.existsSync(path.join(ASSETS, k)));
  return found.concat(Object.keys(paintings).map((s) => `${s}/look`)).sort();
}

// "Look closer": one entry per painting, "<slug>/look"
const paintings = yaml.load(fs.readFileSync(path.join(REPO, '_data', 'paintings.yml'), 'utf8')) || {};
const isLook = (key) => key.endsWith('/look');
const lookSource = (key) => {
  const dir = path.join(ASSETS, path.dirname(key));
  const f = fs.readdirSync(dir).filter((x) => x.startsWith('cover')).sort()[0];
  return path.join(dir, f);
};
async function writeLook(sharp, key, dest) {
  const p = paintings[path.dirname(key)];
  const src = lookSource(key);
  const { width: W, height: H } = await sharp(src).metadata();
  const [t0, t1] = p.trim || [0, 100];
  const left = Math.round(W * t0 / 100), w = Math.round(W * (t1 - t0) / 100);
  if (p.trim) await sharp(src).extract({ left, top: 0, width: w, height: H }).resize({ width: 1600, withoutEnlargement: true }).webp({ quality: 82 }).toFile(dest(`${path.dirname(key)}/look-0.webp`));
  for (const [i, d] of p.details.entries()) {
    const [x, y, bw] = d.box;
    const cw = Math.round(w * bw / 100), ch = Math.round(cw * 0.72);
    const cx = Math.min(left + Math.round(w * x / 100), left + w - cw), cy = Math.max(0, Math.min(Math.round(H * y / 100), H - ch));
    await sharp(src).extract({ left: cx, top: cy, width: cw, height: ch }).resize({ width: 800 }).webp({ quality: 80 }).toFile(dest(`${path.dirname(key)}/look-${i + 1}.webp`));
  }
}

const isCover = (key) => path.basename(key).startsWith('cover');
const outputs = (key) => isLook(key) ? (paintings[path.dirname(key)] ? [...(paintings[path.dirname(key)].trim ? [0] : []), 1, 2, 3].map((n) => `${key}-${n}.webp`) : [0, 1, 2, 3].map((n) => `${key}-${n}.webp`)) : isCover(key) ? [`${key}.webp`, `${key}.mid.webp`, `${key}.thumb.webp`] : [`${key}.webp`];
const fingerprint = (key) =>
  isLook(key)
    ? crypto.createHash('sha256').update(fs.readFileSync(lookSource(key))).update(JSON.stringify([paintings[path.dirname(key)].trim, paintings[path.dirname(key)].details.map((d) => d.box)])).digest('hex').slice(0, 8)
    : crypto.createHash('sha256').update(fs.readFileSync(path.join(ASSETS, key))).digest('hex').slice(0, 8);

async function main() {
  const known = fs.existsSync(OUT) ? yaml.load(fs.readFileSync(OUT, 'utf8')) || {} : {};
  const keys = originals();
  const prints = Object.fromEntries(keys.map((k) => [k, fingerprint(k)]));
  const stale = keys.filter((k) => known[k] !== prints[k] || outputs(k).some((f) => !fs.existsSync(path.join(SMALL, f))));
  const gone = Object.keys(known).filter((k) => !(k in prints));

  if (process.argv.includes('--check')) {
    if (stale.length || gone.length) {
      console.error(`small images out of date (${stale.concat(gone).join(', ')}): run node scripts/small-images.js`);
      process.exit(1);
    }
    console.log(`small images are up to date (${keys.length})`);
    return;
  }

  const sharp = stale.length ? require('sharp') : null;
  for (const key of stale) {
    const src = path.join(ASSETS, key);
    const dest = (f) => path.join(SMALL, f);
    fs.mkdirSync(path.dirname(dest(key)), { recursive: true });
    if (isLook(key)) {
      await writeLook(sharp, key, dest);
    } else if (isCover(key)) {
      await sharp(src).rotate().resize({ ...COVER, withoutEnlargement: true }).webp({ quality: 80 }).toFile(dest(`${key}.webp`));
      const trim = (paintings[path.dirname(key)] || {}).trim;
      const m = await sharp(src).metadata();
      const cut = trim ? { left: Math.round(m.width * trim[0] / 100), top: 0, width: Math.round(m.width * (trim[1] - trim[0]) / 100), height: m.height } : null;
      await (cut ? sharp(src).extract(cut) : sharp(src).rotate()).resize({ ...MID, withoutEnlargement: true }).webp({ quality: 76 }).toFile(dest(`${key}.mid.webp`));
      await sharp(src).rotate().resize(THUMB).webp({ quality: 78 }).toFile(dest(`${key}.thumb.webp`));
    } else {
      await sharp(src).rotate().resize({ ...BOTTLE, withoutEnlargement: true }).webp({ quality: 84, alphaQuality: 95 }).toFile(dest(`${key}.webp`));
    }
  }
  for (const key of gone) for (const f of outputs(key)) fs.rmSync(path.join(SMALL, f), { force: true });

  fs.writeFileSync(OUT,
    '# _data/small_images.yml: written by scripts/small-images.js, do not edit by hand.\n' +
    '# Covers and bottle images that have small copies under assets/small/, each\n' +
    '# with a fingerprint of the original file.\n' +
    keys.map((k) => `"${k}": "${prints[k]}"\n`).join(''), 'utf8');
  console.log(`small images: ${stale.length} written, ${gone.length} removed, ${keys.length} in total`);
}

main().catch((e) => { console.error(e); process.exit(1); });
