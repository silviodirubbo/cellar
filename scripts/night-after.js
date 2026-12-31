#!/usr/bin/env node
'use strict';

// Keeps a place to write ready for every evening that has been held:
//
//   _data/night_after.yml   an empty block of five lines per past evening
//   _night_after/<slug>.md  the page those lines appear on
//
//   node scripts/night-after.js          add what is missing
//   node scripts/night-after.js --check  exit 1 if something is missing
//
// The daily Sync tasting status workflow runs it, so the block of an evening
// is there the morning after. It only ever adds blocks: what is written in
// night_after.yml is never changed. A tastings_only evening gets none. No npm packages, as in
// sync-tasting-status.js, because that workflow installs none.

const fs = require('fs');
const path = require('path');

const REPO = path.join(__dirname, '..');
const DATA = path.join(REPO, '_data', 'tastings.yml');
const LINES = path.join(REPO, '_data', 'night_after.yml');
const PAGES = path.join(REPO, '_night_after');
const MARK = '# ── The evenings, latest first ──';
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

const bare = (v) => {
  if (!v) return '';
  v = v.trim();
  const q = v.match(/^"((?:[^"\\]|\\.)*)"/) || v.match(/^'((?:[^']|'')*)'/);
  return q ? q[1].replace(/\\"/g, '"').replace(/''/g, "'") : v.replace(/\s+#.*$/, '');
};

function pastEvenings() {
  const text = fs.readFileSync(DATA, 'utf8');
  return text.split(/^(?=- slug: )/m).slice(1).map((block) => {
    const field = (n) => bare((block.match(new RegExp(`^ {2}${n}:\\s*(.*)$`, 'm')) || [])[1]);
    const wines = block.split(/^(?= {4}- name:)/m).slice(1).map((w) => ({
      name: bare(w.match(/^ {4}- name:\s*(.*)$/m)[1]),
      producer: bare((w.match(/^ {6}producer:\s*(.*)$/m) || [])[1]),
    }));
    return { slug: bare(block.match(/^- slug: (.*)$/m)[1]), title: field('title'), date: field('date'), status: field('status'), only: field('tastings_only') === 'true', wines };
  }).filter((t) => t.status === 'past' && !t.only && t.wines.length).sort((a, b) => (a.date < b.date ? 1 : -1));
}

const blockOf = (t) => {
  const [y, m, d] = t.date.split('-').map(Number);
  return `# ${d} ${MONTHS[m - 1]} ${y} · ${t.title}\n` +
    t.wines.map((w, i) => `#   ${i + 1}  ${w.name}, ${w.producer}\n`).join('') +
    `${t.slug}:\n  remember_1: ""\n  remember_2: ""\n  remember_3: ""\n  bottle: \n  try_next: ""\n`;
};
const pageOf = (t) => `---\ntitle: "The night after: ${t.title.replace(/"/g, '\\"')}"\n---\n`;

const evenings = pastEvenings();
let lines = fs.readFileSync(LINES, 'utf8');
if (!lines.includes(MARK)) { console.error(`night_after.yml: the line "${MARK}" is missing`); process.exit(1); }
const noBlock = evenings.filter((t) => !new RegExp(`^${t.slug}:`, 'm').test(lines));
const file = (t) => path.join(PAGES, `${t.slug}.md`);
const noPage = evenings.filter((t) => !fs.existsSync(file(t)) || fs.readFileSync(file(t), 'utf8') !== pageOf(t));

if (process.argv.includes('--check')) {
  const missing = [...new Set(noBlock.concat(noPage).map((t) => t.slug))];
  if (missing.length) { console.error(`night after: run node scripts/night-after.js (${missing.join(', ')})`); process.exit(1); }
  console.log(`night after: ${evenings.length} evenings have their block and page`);
} else {
  if (noBlock.length) {
    fs.writeFileSync(LINES, lines.replace(MARK, () => `${MARK}\n\n${noBlock.map(blockOf).join('\n').trimEnd()}`), 'utf8');
  }
  fs.mkdirSync(PAGES, { recursive: true });
  for (const t of noPage) fs.writeFileSync(file(t), pageOf(t), 'utf8');
  console.log(`night after: ${noBlock.length} block(s) and ${noPage.length} page(s) written`);
}
