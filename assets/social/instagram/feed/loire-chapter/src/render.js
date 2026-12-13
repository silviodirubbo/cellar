// Renders each slide HTML to PNG: viewport 1080x1350, device scale factor 2.
// Based on christmas-night-2026/src/render.js (itself from rhone-chapter):
// before each screenshot it checks that Cormorant Garamond and DM Mono
// loaded and that every image decoded, and stops without writing that PNG
// if not. Added here: every text line and image must sit at least 60px
// inside the slide edges, or the PNG is not written (images marked
// data-bleed are exempt).
// The slide list comes from slides.json, written by build.py.
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
// HTML sources live in src/, PNGs are written one level up.
const SRC = __dirname;
const OUT = path.join(__dirname, '..');
const SLIDES = JSON.parse(fs.readFileSync(path.join(SRC, 'slides.json'), 'utf8'));
const REQUIRED = ['Cormorant Garamond', 'DM Mono'];
const SAFE = 60;
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ['--no-sandbox'] });
  const page = await browser.newPage({ viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 2 });
  for (const name of SLIDES) {
    await page.goto('file://' + path.join(SRC, name + '.html'), { waitUntil: 'load' });
    await page.evaluate(() => document.fonts.ready);
    const loaded = await page.evaluate(() => [...document.fonts].filter(f => f.status === 'loaded').map(f => f.family.replace(/["']/g, '') + ' ' + f.weight + ' ' + f.style));
    const failed = await page.evaluate(() => [...document.fonts].filter(f => f.status === 'error').length);
    const missing = REQUIRED.filter(fam => !loaded.some(l => l.startsWith(fam)));
    const badImgs = await page.evaluate(() => [...document.images].filter(i => !(i.complete && i.naturalWidth > 0)).length);
    // Bounding boxes of every rendered text run and image.
    const near = await page.evaluate((safe) => {
      const out = [];
      const check = (r, what) => {
        if (r.width === 0 || r.height === 0) return;
        // fully outside the slide (the other half of the map panorama): not shown
        if (r.right <= 0 || r.left >= 1080 || r.bottom <= 0 || r.top >= 1350) return;
        if (r.left < safe || r.top < safe || r.right > 1080 - safe || r.bottom > 1350 - safe)
          out.push(`${what} [${Math.round(r.left)},${Math.round(r.top)},${Math.round(r.right)},${Math.round(r.bottom)}]`);
      };
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const n = walker.currentNode; if (!n.textContent.trim()) continue;
        const rg = document.createRange(); rg.selectNodeContents(n);
        for (const r of rg.getClientRects()) check(r, JSON.stringify(n.textContent.trim().slice(0, 30)));
      }
      // Images marked data-bleed (the map) run edge to edge on purpose.
      for (const i of document.images) if (!i.hasAttribute('data-bleed')) check(i.getBoundingClientRect(), 'img ' + i.alt);
      return out;
    }, SAFE);
    if (missing.length || failed || badImgs || near.length) {
      await browser.close();
      throw new Error(`${name}: not written (fonts missing: ${missing.join(', ') || 'none'}, fonts failed: ${failed}, images not loaded: ${badImgs}, within ${SAFE}px of an edge: ${near.join('; ') || 'none'})`);
    }
    await page.screenshot({ path: path.join(OUT, name + '.png'), clip: { x: 0, y: 0, width: 1080, height: 1350 } });
    console.log(name, 'fonts loaded:', loaded.join(', '));
  }
  await browser.close();
})();
