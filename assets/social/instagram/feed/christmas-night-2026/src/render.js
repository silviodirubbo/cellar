// Renders each slide HTML to PNG: viewport 1080x1350, device scale factor 2.
// Copied from rhone-chapter/src/render.js, with one addition: before each
// screenshot it checks that Cormorant Garamond and DM Mono loaded and that
// every image decoded, and stops without writing that PNG if not.
const { chromium } = require('playwright');
const path = require('path');
// HTML sources live in src/, PNGs are written one level up.
const SRC = __dirname;
const OUT = path.join(__dirname, '..');
const SLIDES = ['slide-2-night', 'slide-3-all-bottles', 'slide-4-order', 'slide-5-pairings',
  'slide-6-maps', 'slide-7-zoom', 'slide-8-merry-christmas', 'slide-9-closing'];
const REQUIRED = ['Cormorant Garamond', 'DM Mono'];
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
    if (missing.length || failed || badImgs) {
      await browser.close();
      throw new Error(`${name}: not written (fonts missing: ${missing.join(', ') || 'none'}, fonts failed: ${failed}, images not loaded: ${badImgs})`);
    }
    await page.screenshot({ path: path.join(OUT, name + '.png'), clip: { x: 0, y: 0, width: 1080, height: 1350 } });
    console.log(name, 'fonts loaded:', loaded.join(', '));
  }
  await browser.close();
})();
