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
//                                   (evenings to come only: past ones show the thumb)
//   assets/small/<path>.thumb.webp  a cover for the archive list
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
  return [...keys].filter((k) => fs.existsSync(path.join(ASSETS, k))).sort();
}

const past = new Set(yaml.load(fs.readFileSync(path.join(REPO, '_data', 'tastings.yml'), 'utf8'))
  .filter((t) => t.status === 'past').map((t) => t.slug));
const isCover = (key) => path.basename(key).startsWith('cover');
const needsCard = (key) => !past.has(key.split('/')[0]);
const outputs = (key) => !isCover(key) ? [`${key}.webp`]
  : needsCard(key) ? [`${key}.webp`, `${key}.thumb.webp`] : [`${key}.thumb.webp`];
const fingerprint = (key) =>
  crypto.createHash('sha256').update(fs.readFileSync(path.join(ASSETS, key))).digest('hex').slice(0, 8);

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
    if (isCover(key)) {
      if (needsCard(key)) await sharp(src).rotate().resize({ ...COVER, withoutEnlargement: true }).webp({ quality: 80 }).toFile(dest(`${key}.webp`));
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
