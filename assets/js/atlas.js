/* ============================================================
   atlas.js: the map on /atlas/. One drawing; the viewBox moves and the names
   keep their size. The page (atlas/index.html) carries the wines, evenings and
   paintings; the shapes come from assets/atlas/: base.json first, then one file
   per region when it is opened. outlines.json holds the whole outline of every
   French wine region, drawn in grey under everything else: colour is only for
   the appellations of our bottles.

   A state of the map: r region, a appellation, then c village, v pinned village
   or pl named vineyard; or pt painting; or q a region not poured yet. g grape and e evening keep only the
   wines of that grape or evening lit. The state is in the address.
   ============================================================ */
(async () => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const D = JSON.parse($('#atlasData').textContent), stage = $('#amap'), pan = $('.ah__p');
  const still = () => matchMedia('(prefers-reduced-motion:reduce)').matches, phone = () => innerWidth <= 760;
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const slug = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const nh = () => document.documentElement.style.setProperty('--nh', $('.nav').offsetHeight + 'px');
  nh(); addEventListener('resize', nh);
  const get = async f => { const r = await fetch(`${D.at}${f}?v=${D.v}`); if (!r.ok) throw new Error(f); return r.json(); };
  // the list of regions is for browsers without JavaScript: its ids would pull the page down
  $$('section', pan).forEach(s => s.removeAttribute('id'));
  if (location.hash && !Popup.back) { scrollTo(0, 0); addEventListener('load', () => scrollTo({ top: 0, behavior: 'instant' }), { once: true }); }
  let B;
  try { B = await get('base.json'); } catch (e) { return; }      // the list of regions stays on the page
  let OUT = {}, PALE = {};      // PALE: the ones a tap answers with "Not poured yet"
  const outlines = get('outlines.json').then(o => { OUT = o; PALE = Object.fromEntries(Object.entries(o).filter(([, x]) => x.p)); }, () => {});      // the map works without it
  const K = 68.8, X = l => l * K, Y = l => -l * 100;

  /* ---- the data ---- */
  const VIEW = { Champagne: [3.1, 4.95, 47.9, 49.5], Piedmont: [6.8, 9.2, 44, 45.6], Tuscany: [10, 13, 42.4, 44.2], Campania: [13.5, 16, 40, 41.7], 'Alto Adige': [10.3, 12.4, 45.8, 47.1], Friuli: [12.3, 14.2, 45.4, 46.7], Valais: [6.1, 8.4, 45.8, 46.9], 'Castilla y León': [-7, -3.5, 40.5, 42.9] };
  const Ao = Object.fromEntries(B.areas.map(a => [a.k, a])), byName = Object.fromEntries(B.areas.map(a => [a.n.toLowerCase(), a.k]));
  const areaOf = w => {
    const x = D.cfg.areas.find(x => (w.n + ' ' + w.o).includes(x.has));
    if (x) return x.area;
    return byName[(w.o || '').split(' AOC')[0].toLowerCase().replace('premier cru', '1er cru').trim()] || null;
  };
  // jura.yml gives the villages in percent of the Jura map of the decks
  const jura = n => { const p = D.jura[n]; return p && [5.219 + p.x * .00805, 46.9864 - p.y * .004647]; };
  const pinOf = w => {
    const v = D.cfg.villages.find(v => v.wine === w.n);
    if (v) return { n: v.name, k: v.kind, p: [v.lon, v.lat] };
    const j = (D.notes[w.s] || []).find(n => n[0] === w.n);
    return j && jura(j[1]) ? { n: j[1], k: j[2], p: jura(j[1]) } : null;
  };
  const W = [], seen = {};
  for (const w of D.wines) {
    if (seen[w.k]) { seen[w.k].ev.push(w.s); if (!seen[w.k].at) seen[w.k].at = pinOf(w); continue; }
    const x = seen[w.k] = { ...w, ev: [w.s], a: areaOf(w), at: pinOf(w), plot: D.cfg.plots[w.n] || null };
    if (x.a && Ao[x.a].r !== x.r) x.a = null;
    W.push(x);
  }
  const inGrape = (w, g) => { const t = D.grapes[g]; let b = w.b || ''; if (!/Blanc/.test(t)) b = b.replaceAll('Grenache Blanc', ''); return b.includes(t); };
  const REG = Object.entries(D.places).map(([k, r]) => {
    const ch = D.cfg.chapters[k], deep = !!B.regions[k], l = W.filter(w => w.r === k);
    const ev = Object.keys(D.ev).filter(s => (ch && ch !== 'rhone' && D.ev[s].c === ch) || l.some(w => w.ev.includes(s)));
    return { k, s: slug(k), ...r, deep, col: D.cfg.region_colours[k] || D.col[ch || 'grape-studies'], b: deep ? B.regions[k].b : VIEW[k], n: l.length, un: !l.some(w => !w.u), ev };
  }).filter(r => r.n || r.ev.length);
  const Rg = Object.fromEntries(REG.map(r => [r.k, r]));
  const grey = k => D.cfg.region_outlines[k] || D.cfg.outline;
  // an appellation is coming while all its wines are ahead of us, and so is a region without any poured
  const coming = a => { const l = W.filter(w => w.a === a.k); return l.length ? l.every(w => w.u) : Rg[a.r].un; };
  const RD = {}, load = r => RD[r] ? Promise.resolve() : get(Rg[r].s + '.json').then(d => { RD[r] = d; });
  const LAB = { 'cotes-du-jura': [5.42, 46.47], beaujolais: [4.53, 45.93], saumur: [-.2, 47.06] };

  let st = {}; const lay = { w: true, p: true };
  const lit = s => s.g ? w => inGrape(w, s.g) : s.e ? w => w.ev.includes(s.e) : null;
  const ws = (s, f) => { const l = lit(s); return W.filter(w => (!l || l(w)) && f(w)); };
  const keep = s => s.g ? { g: s.g } : s.e ? { e: s.e } : {};
  const count = l => { const u = l.filter(w => w.u).length, p = l.length - u; return [p ? `${p} poured` : '', u ? `${u} to come` : ''].filter(Boolean).join(', '); };

  /* ---- the address ---- */
  const toHash = s => {
    if (s.pt) return 'painting/' + s.pt;
    if (s.q) return 'not-poured/' + slug(s.q);
    const h = s.g ? ['grape', s.g] : s.e ? ['wines', s.e] : [];
    if (s.r) h.push(Rg[s.r].s);
    if (s.a) h.push(s.a);
    const last = s.pl || (s.v && s.v.n) || (s.c && RD[s.r].villages[s.c].n);
    if (last) h.push(slug(last));
    return h.join('/');
  };
  const fromHash = async () => {
    let p; try { p = decodeURIComponent(location.hash.slice(1)).split('/').filter(Boolean); } catch (e) { return {}; }
    if (p[0] === 'painting') return D.art[p[1]] && D.art[p[1]].pin ? { pt: p[1] } : {};
    if (p[0] === 'not-poured') { await outlines; const q = Object.keys(PALE).find(n => slug(n) === p[1]); return q ? { q } : {}; }
    const s = {};
    if (p[0] === 'grape' && D.grapes[p[1]]) { s.g = p[1]; p = p.slice(2); }
    else if (p[0] === 'wines' && D.ev[p[1]]) { if (W.some(w => w.ev.includes(p[1]))) s.e = p[1]; p = p.slice(2); }
    const r = REG.find(r => r.s === p[0]);
    if (!r) return s;
    s.r = r.k;
    if (!r.deep || !p[1]) return s;
    const w = W.find(w => w.r === r.k && w.a && slug(w.o) === p[1]);      // an appellation as the Wines page writes it
    const a = Ao[p[1]] && Ao[p[1]].r === r.k ? p[1] : w && w.a;
    if (!a) return s;
    s.a = a;
    try { await load(r.k); } catch (e) { return { ...keep(s), r: r.k }; }
    if (!p[2]) return s;
    const pl = Object.keys(RD[r.k].plots).find(n => slug(n) === p[2]);
    if (pl && W.some(w => w.a === a && w.plot === pl)) return { ...s, pl };
    const v = pins(s).find(x => slug(x.at.n) === p[2]);
    if (v) return { ...s, v: v.at };
    const c = RD[r.k].areas[a].v.find(c => slug(RD[r.k].villages[c].n) === p[2]);
    return c ? { ...s, c } : s;
  };
  /* Each step of the map is a step in the browser history, and each step keeps
     exactly what was on the screen: the zoom, the layers, the scroll. Close, Esc,
     a tap on the empty map and Back are the same: one step back. */
  const mark = () => { if (am.cur) history.replaceState({ ...history.state, at: am.run ? am.want : am.edges(), lay: { ...lay }, y: Math.round(scrollY) }, ''); };
  const write = push => {
    const h = toHash(st), u = h ? '#' + h : location.pathname;
    if (location.hash.slice(1) !== h) history[push ? 'pushState' : 'replaceState']({ visit: history.state.visit, step: push || history.state.step }, '', u);
    mark();
  };
  const back = () => { if (history.state && history.state.step) history.back(); else go({}); };

  /* ---- drawing ---- */
  const pad = (b, f, min = .035) => { const [x0, x1, y0, y1] = b, w = Math.max(x1 - x0, min / .688) * (1 + f), h = Math.max(y1 - y0, min) * (1 + f), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; return [cx - w / 2, cx + w / 2, cy - h / 2, cy + h / 2]; };
  class Stage {
    constructor(el) { this.el = el; this.svg = $('svg', el); this.m = $('.m', el); this.ov = $('.ov', el); this.items = []; new ResizeObserver(() => { if (this.want) { this.draw(this.fit(this.want)); this.tidy(); } }).observe(el); }
    fit([a, b, c, d]) { const w = this.el.clientWidth || 1, h = this.el.clientHeight || 1, x0 = X(a), x1 = X(b), y0 = Y(d), y1 = Y(c), k = Math.max((x1 - x0) / w, (y1 - y0) / h), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; return [cx - w * k / 2, cy - h * k / 2, w * k, h * k]; }
    draw(v) { this.cur = v; this.svg.setAttribute('viewBox', v.map(n => n.toFixed(4)).join(' ')); const k = this.el.clientWidth / v[2]; for (const i of this.items) i.e.style.transform = `translate(${((i.x - v[0]) * k + (i.dx || 0)).toFixed(1)}px,${((i.y - v[1]) * k + (i.dy || 0)).toFixed(1)}px)`; }
    edges() { const v = this.cur; return [v[0] / K, (v[0] + v[2]) / K, -(v[1] + v[3]) / 100, -v[1] / 100]; }
    set(items) {
      this.ov.textContent = '';
      this.items = items.map(o => {
        const e = document.createElement(o.on ? 'button' : 'div');
        if (o.on) { e.type = 'button'; e.onclick = () => { if (!this.moved) o.on(); }; e.setAttribute('aria-label', o.al || o.n); }
        e.className = 'o ' + (o.c || '');
        e.innerHTML = `${o.h || `<i>${o.i || ''}</i>`}<span>${esc(o.n)}${o.sub ? `<small>${o.sub}</small>` : ''}</span>`;
        if (o.s) e.style.setProperty('--s', o.s + 'px');
        if (o.k) e.style.setProperty('--k', o.k);
        this.ov.append(e);
        return { ...o, e, x: X(o.p[0]), y: Y(o.p[1]), t: e.lastChild, r: (o.s || 8) / 2 };
      });
      if (this.cur) this.draw(this.cur);
    }
    /* no two names on top of each other: the first in the list wins */
    tidy(v = this.cur) {
      if (!v) return;
      const k = this.el.clientWidth / v[2], W = this.el.clientWidth, H = this.el.clientHeight, box = [];
      for (const i of this.items) { const x = (i.x - v[0]) * k + (i.dx || 0), y = (i.y - v[1]) * k + (i.dy || 0); i.q = [x, y]; const r = /pin/.test(i.c) ? 13 : /pt/.test(i.c) ? (phone() ? 17 : 26) : i.r; if (!i.soft) box.push([x - r, y - r, x + r, y + r, i]); }
      const size = this.items.map(i => [i.t.offsetWidth, i.t.offsetHeight]);
      this.items.forEach((i, n) => {
        if (/\bpt\b/.test(i.c)) return;
        const pin = /\bpin\b/.test(i.c);      // a village pin always keeps its name
        const [x, y] = i.q, [w, h] = size[n], r = (/pin/.test(i.c) ? 13 : i.r) + 5, all = { c: [x - w / 2, y - h / 2], r: [x + r, y - h / 2], l: [x - r - w, y - h / 2], u: [x - w / 2, y - r - h + 2], b: [x - w / 2, y + r - 2] };
        let ok = null;
        for (const s of [...new Set([i.side || 'r', 'r', 'l', 'u', 'b'])]) {
          const [a, b] = all[s], q = [a - 2, b, a + w + 2, b + h];
          if (q[0] < 2 || q[2] > W - 2 || q[1] < 2 || q[3] > H - 2 || box.some(z => z[4] !== i && !(pin && z[4] && !/pin/.test(z[4].c) && z[2] - z[0] < 14) && q[0] < z[2] && q[2] > z[0] && q[1] < z[3] && q[3] > z[1])) continue;
          ok = [a - x, b - y]; box.push([...q, i]); break;
        }
        if (!ok && pin) ok = [r, -h / 2];
        if (!ok && /qt on/.test(i.c)) { ok = [Math.max(4 - x, Math.min(W - 4 - w - x, -w / 2)), -h / 2]; box.push([x + ok[0], y - h / 2, x + ok[0] + w, y + h / 2, i]); }
        i.e.classList.toggle('n', !ok);
        if (ok) { i.t.style.left = ok[0] + 'px'; i.t.style.top = ok[1] + 'px'; }
        if (!i.on && !/pin|gva/.test(i.c)) i.e.style.visibility = ok ? '' : 'hidden';
      });
    }
    go(view) {
      this.want = view; const to = this.fit(view); this.tidy(to); cancelAnimationFrame(this.f); this.run = false;
      if (!this.cur || still() || this.cur.every((n, i) => Math.abs(n - to[i]) < 1e-4)) return this.draw(to);
      const from = this.cur, ms = phone() ? 850 : 1400, t0 = performance.now(), z0 = Math.log(from[2]), z1 = Math.log(to[2]), c = v => [v[0] + v[2] / 2, v[1] + v[3] / 2], [ax, ay] = c(from), [bx, by] = c(to), ar = to[3] / to[2];
      this.run = true;
      const step = t => { const p = Math.max(0, Math.min(1, (t - t0) / ms)), e = p < .5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2, w = Math.exp(z0 + (z1 - z0) * e), m = Math.abs(from[2] - to[2]) < from[2] * .02 ? e : (w - from[2]) / (to[2] - from[2]), x = ax + (bx - ax) * m, y = ay + (by - ay) * m; this.draw(p < 1 ? [x - w / 2, y - w * ar / 2, w, w * ar] : to); if (p < 1) this.f = requestAnimationFrame(step); else this.run = false; };
      this.f = requestAnimationFrame(step);
    }
  }
  const S = (t, a, p) => { const e = document.createElementNS('http://www.w3.org/2000/svg', t); for (const k in a) e.setAttribute(k, a[k]); if (p) p.append(e); return e; };
  const geo = $('.geo', stage);
  S('path', { class: 'ld', d: B.land }, geo); S('path', { class: 'fr', d: B.france }, geo); const under = S('g', { class: 'pale', transform: 'scale(.001)' }, geo); S('path', { class: 'rv rough', d: B.rivers }, geo);
  const relief = (g, file, b) => S('image', { href: `${D.at}relief/${file}.webp?v=${D.v}`, x: X(b[0]), y: Y(b[3]), width: X(b[1]) - X(b[0]), height: Y(b[2]) - Y(b[3]), preserveAspectRatio: 'none' }, g);
  const am = new Stage(stage);
  // stays on the screen where it is: the tap only names the region
  const quiet = q => go({ q }, true, am.run ? am.want : am.edges());
  const paint = s => {
    const R = s.r && Rg[s.r].deep && RD[s.r];
    stage.classList.toggle('in', !!R || !lay.w); $$('path', under).forEach(p => p.classList.toggle('on', p._q === s.q)); $('.lgd').hidden = !!s.a || !!s.pt || !lay.w || (!!s.r && !Rg[s.r].deep);
    const l = lit(s), on = l && new Set(W.filter(l).map(w => w.a));
    am.m.textContent = ''; stage.classList.toggle('deep', !!R); stage.classList.toggle('sel', !!s.a);
    if (R) { relief(am.m, Rg[s.r].s, R.relief['']); if (s.a) relief(am.m, `${Rg[s.r].s}--${s.a}`, R.relief[s.a]); }
    const g = S('g', { transform: 'scale(.001)' }, am.m);
    if (R && lay.w) for (const k in R.outline) S('path', { class: 'pa own', d: R.outline[k], style: '--o:' + grey(k) }, g);
    if (R) S('path', { class: 'wa', d: R.water }, g);
    if (!lay.w) return;
    for (const r of REG.filter(r => r.deep)) {
      if (R && r.k === s.r) continue;
      if (s.r && !(r.k === s.r)) continue;
      const p = S('path', { class: 'ao' + (r.un ? ' new' : '') + (l ? ws(s, w => w.r === r.k).length ? ' hi' : ' dim' : ''), d: B.regions[r.k].d, style: '--k:' + r.col }, g);
      const open = p.onclick = () => { if (!am.moved) go({ ...keep(st), r: r.k }); };
      // some of its appellations still to come: the lighter tint, on a clean ground
      if (!r.un) for (const a of B.areas.filter(a => a.r === r.k && coming(a))) { S('path', { class: 'ground', d: a.d }, g); S('path', { class: 'ao new' + (l ? on.has(a.k) ? ' hi' : ' dim' : ''), d: a.d, style: '--k:' + r.col }, g).onclick = open; }
    }
    if (!R) return;
    const mixed = !Rg[s.r].un && B.areas.some(a => a.r === s.r && coming(a));      // then full colour means poured, whatever the size
    for (const a of B.areas.filter(a => a.r === s.r).sort((a, b) => b.ha - a.ha)) {
      const up = coming(a);
      if (up && !Rg[s.r].un) S('path', { class: 'ground', d: R.areas[a.k].d }, g);
      const p = S('path', { class: 'ao' + (a.ha > 11000 && !mixed ? ' big' : '') + (s.a === a.k ? ' on' : '') + (up ? ' new' : '') + (on ? on.has(a.k) ? ' hi' : ' dim' : ''), d: R.areas[a.k].d, style: '--k:' + Rg[s.r].col }, g);
      p._a = a.k; p.onclick = () => { if (!am.moved) go({ ...keep(st), r: s.r, a: a.k }); };
    }
    if (s.a) for (const c of R.areas[s.a].v) { const p = S('path', { class: 'co' + (s.c === c ? ' on' : ''), d: R.villages[c].d }, g); p._c = c; p.onclick = () => { if (!am.moved) go({ ...keep(st), r: s.r, a: s.a, c }); }; }
    if (s.pl) S('path', { class: 'pl', d: R.plots[s.pl].d }, g);
  };

  /* ---- names and pins ---- */
  const inV = (p, b) => p[0] > b[0] && p[0] < b[1] && p[1] > b[2] && p[1] < b[3];
  const FR = () => phone() ? [-4.6, 9.7, 41.2, 50.2] : [-6.6, 16.2, 40.4, 49.9];
  const P = k => { const p = D.art[k].pin; return [p.lon, p.lat]; };
  // room below a region (degrees), so the legend does not cover its southern end
  const ROOM = { Bordeaux: .08 };
  const view = s => {
    if (s.pt) { const p = P(s.pt); return pad([p[0] - .9, p[0] + .9, p[1] - .62, p[1] + .62], 0); }
    if (s.pl) return pad(RD[s.r].plots[s.pl].b, 1.6, .012);
    if (s.v) return pad([s.v.p[0] - .03, s.v.p[0] + .03, s.v.p[1] - .02, s.v.p[1] + .02], 0);
    if (s.c) return pad(RD[s.r].villages[s.c].b, .3, .03);
    if (s.a) return pad(Ao[s.a].b, .4, .03);
    if (s.r) { const b = Rg[s.r].b; return pad([b[0], b[1], b[2] - (ROOM[s.r] || 0), b[3]], .18); }
    if (lit(s)) { const r = REG.filter(r => ws(s, w => w.r === r.k).length); if (r.length) { const f = FR(), b = r.map(r => r.deep ? r.b : [r.lon, r.lon, r.lat, r.lat]); const q = [Math.min(...b.map(b => b[0])), Math.max(...b.map(b => b[1])), Math.min(...b.map(b => b[2])), Math.max(...b.map(b => b[3]))]; return r.length === 1 ? pad(q, 1.2, 1) : q[1] - q[0] > f[1] - f[0] ? pad(q, .25) : pad(q, .45, 3); } }
    return FR();
  };
  const pins = s => { const m = {}; ws(s, w => w.at && w.r === s.r && (!s.a || w.a === s.a)).forEach(w => { (m[w.at.n] = m[w.at.n] || { at: w.at, l: [] }).l.push(w); }); return Object.values(m); };
  // pictures stand a little off their place where a region's circle is close by
  const OFF = { 'pinot-noir-across-regions': [[2, 44], [18, 36]], muscadet: [[-34, 16], [-6, 24]], 'savennieres-bonnezeaux': [[14, -34], [0, -26]], 'gsm-across-regions': [[-8, 44], [-4, 26]], 'northern-rhone-whites': [[34, 14], [20, 14]], 'jura-reds': [[34, -20], [30, -14]] };
  const n_ = l => `${l.length} ${l.length > 1 ? 'wines' : 'wine'}`;
  const items = s => {
    const o = [], k0 = keep(s), GVA = { p: [6.146, 46.202], n: 'Geneva', c: 'gva', s: 11 };
    if (lay.p && !lit(s)) for (const k in D.art) {
      const x = D.art[k]; if (!x.pin || s.a || (s.r && !inV(P(k), view(s)))) continue;
      const f = s.r || s.pt ? [0, -34] : (OFF[k] || [[0, 0], [0, 0]])[phone() ? 1 : 0];
      o.push({ p: P(k), n: x.t, al: `${x.t}, ${x.pin.name}`, c: 'pt' + (s.pt === k ? ' on' : ''), h: `<u><img src="${x.i.replace('.mid.', '.thumb.')}" alt="" loading="lazy"></u>`, dx: f[0], dy: f[1], on: () => go({ pt: k }), s: 50 });
    }
    if (s.pt) { o.push({ p: P(s.pt), n: D.art[s.pt].pin.name, c: 'ap', s: 9, dy: 34, soft: 1 }); o.push(GVA); return o; }
    if (!s.r) {
      if (lay.w) REG.map(r => ({ r, l: ws(s, w => w.r === r.k) })).filter(x => x.l.length || !lit(s)).sort((a, b) => b.l.length - a.l.length).forEach(({ r, l }) => o.push({ p: [r.lon, r.lat], n: r.k, side: r.side, c: 'reg' + (l.some(w => !w.u) ? '' : ' un'), k: r.col, s: Math.round(9 + (phone() ? 2.6 : 3.8) * Math.sqrt(l.filter(w => !w.u).length || 3)), on: () => go({ ...k0, r: r.k }), al: `${r.k}, ${count(l) || 'to come'}` }));
      o.push(GVA);
      // a region that already has its name on a circle does not get it twice
      if (lay.w) for (const q in PALE) if (s.q === q || !PALE[q].in) o.push({ p: PALE[q].p, n: Rg[q] ? 'Not poured yet' : q, side: 'c', c: 'qt' + (s.q === q ? ' on' : ''), h: '<b></b>', sub: s.q === q && !Rg[q] ? 'Not poured yet' : '', soft: 1, s: 2, on: () => quiet(q), al: `${q}, not poured yet` });
      if (s.q) o.sort((a, b) => / on$/.test(b.c) - / on$/.test(a.c));
      return o;
    }
    const r = Rg[s.r];
    if (!r.deep) { o.push({ p: [r.lon, r.lat], n: r.at, sub: 'town', c: 'ap', k: r.col, s: 14 }); return o; }
    if (!lay.w) return o;
    if (!s.a) { B.areas.filter(a => a.r === s.r).map(a => ({ a, n: ws(s, w => w.a === a.k).length })).sort((x, y) => y.n - x.n || y.a.ha - x.a.ha).forEach(({ a, n }) => o.push({ p: LAB[a.k] || [(a.b[0] + a.b[1]) / 2, (a.b[2] + a.b[3]) / 2], n: a.n, c: 'ap' + (lit(s) && !n ? ' off' : ''), s: 7, k: '#1A1814', on: () => go({ ...k0, r: s.r, a: a.k }) })); return o; }
    const Q = pins(s), V = RD[s.r].villages;
    for (const p of Q) o.push({ p: p.at.p, n: p.at.n, sub: 'village', c: 'pin', i: p.l.length, on: () => go({ ...k0, r: s.r, a: s.a, v: p.at }), al: `${p.at.n}, village: ${n_(p.l)}` });
    if (s.pl) o.unshift({ p: RD[s.r].plots[s.pl].p, n: s.pl, c: 'ap', s: 6 });
    for (const c of RD[s.r].areas[s.a].v) if (!Q.some(p => p.at.n === V[c].n)) o.push({ p: V[c].p, n: V[c].n, c: s.c === c ? 'ap' : '', s: 6, on: () => go({ ...k0, r: s.r, a: s.a, c }) });
    if (s.c) o.sort((a, b) => (b.n === V[s.c].n) - (a.n === V[s.c].n));
    return o;
  };

  /* ---- the panel ---- */
  const at = f => `data-go="${esc(JSON.stringify(f))}"`;
  const bottles = l => `<div class="bt">${l.map(w => `<div>${w.i ? `<i><img src="${w.i}" alt="" loading="lazy"></i>` : ''}${esc(w.p)}<small>${esc(w.n)}${w.y ? ' ' + esc(w.y) : ''}${w.u ? '<br>To come' : ''}</small></div>`).join('')}</div>`;
  const evenings = l => `<ul class="ls">${l.filter(s => D.ev[s]).map(s => `<li><a href="${D.home}tastings/#${s}"><b style="--k:${D.col[D.ev[s].c]}"><i></i>${esc(D.ev[s].t)}</b><span>${D.ev[s].d}</span></a></li>`).join('')}</ul>`;
  const picture = k => { const x = D.art[k]; return `<a class="pp" href="${D.home}paintings/#${k}"><img src="${x.i}" alt="${esc(x.t)}"></a><p class="cap">${esc(x.t)}${x.a ? ', ' + esc(x.a) : ''}</p><p>${x.line ? esc(x.line) + ' ' : ''}<a class="lnk" href="${D.home}paintings/#${k}">${x.ok ? 'Read the story' : 'Look closer'}</a></p>`; };
  const line = (b, f, t, k) => `<li><button type="button" ${at(f)}><b${k ? ` style="--k:${k}"` : ''}>${k ? '<i></i>' : ''}${esc(b)}</b><span>${t || ''}</span></button></li>`;
  // appellations poured in a region that have no shape yet (undrawn in atlas.yml)
  const nameOf = w => (w.o || '').split(/ AOC|,/)[0], bare = (k, w) => (D.cfg.undrawn[k] || []).includes(nameOf(w));
  const only = s => s.g ? `<p class="only">Only ${esc(D.grapes[s.g])}. <button type="button" class="lnk" ${at({ ...s, g: undefined })}>Show every wine</button></p>` : s.e ? `<p class="only">Only the wines of ${esc(D.ev[s.e].t)}. <button type="button" class="lnk" ${at({ ...s, e: undefined })}>Show every wine</button></p>` : '';
  const regions = s => REG.map(r => ({ r, l: ws(s, w => w.r === r.k) })).filter(x => x.l.length || !lit(s)).sort((a, b) => b.l.length - a.l.length);
  const panel = s => {
    const k0 = keep(s), R = s.r && RD[s.r]; let h;
    if (s.pt) {
      const x = D.art[s.pt], r = [...new Set(W.filter(w => w.ev.includes(s.pt)).map(w => w.r))];
      h = `<h2 tabindex="-1">${esc(x.pin.name)}</h2>${x.place ? `<p>${esc(x.place)}</p>` : ''}${picture(s.pt)}<h3>The evening it was for</h3>${evenings([s.pt])}<p>${r.map(r => `<button type="button" class="lnk" ${at({ e: s.pt, r })}>Its wines: ${esc(r)}</button>`).join(' ')}</p>`;
    } else if (s.q) {
      const p = PALE[s.q], as = (p.areas || []).map(k => ({ a: Ao[k], l: W.filter(w => w.a === k) })).filter(x => x.l.length), old = as.filter(x => x.l.some(w => !w.u)).map(x => x.a.n).concat((D.cfg.undrawn[s.q] || []).filter(n => W.some(w => !w.u && w.r === s.q && nameOf(w) === n))), n = l => esc(l.join(' and '));
      h = `<h2 tabindex="-1">${esc(s.q)}</h2><p>Not poured yet${old.length ? `, apart from ${n(old)}` : ''}.</p>${as.length ? `<ul class="ls">${as.map(x => line(x.a.n, { r: x.a.r, a: x.a.k }, count(x.l), Rg[x.a.r].col)).join('')}</ul>` : ''}`;
    } else if (!s.r && lit(s)) {
      const l = ws(s, () => true);
      h = `<h2 tabindex="-1">${s.g ? esc(D.grapes[s.g]) : esc(D.ev[s.e].t)}</h2><p>${count(l)}. ${s.g ? 'The places lit on the map are where our bottles come from.' : 'The places lit on the map are where its wines come from.'}</p>${only(s)}${regions(s).map(({ r, l }) => { const as = B.areas.filter(a => a.r === r.k && l.some(w => w.a === a.k)); return `<ul class="ls">${line(r.k, { ...k0, r: r.k }, count(l), r.col)}</ul>${as.length ? `<div class="cs">${as.map(a => `<button type="button" ${at({ ...k0, r: r.k, a: a.k })}>${esc(a.n)}</button>`).join('')}</div>` : ''}`; }).join('')}<p>${s.g ? `<a class="lnk" href="${D.home}wines/grapes/${s.g}/">All our ${esc(D.grapes[s.g])}</a>` : `<a class="lnk" href="${D.home}tastings/#${s.e}">The full evening</a>`}</p>`;
    } else if (!s.r) {
      const a = Object.keys(D.art), pinned = a.filter(k => D.art[k].pin);
      h = `<h2 tabindex="-1">Where it all comes from</h2><p>${lay.w && lay.p ? 'Circles are wines, pictures are paintings. ' : ''}Choose a place to go closer.<span class="touch"> Two fingers move and zoom the map.</span></p>${lay.w ? `<h3>Wines</h3><ul class="ls">${regions(s).map(({ r, l }) => line(r.k, { r: r.k }, count(l) || 'Evenings to come', r.col)).join('')}</ul><p class="cap">Each circle sits on one town at the heart of our bottles from that region.</p>${Object.keys(PALE).length ? `<h3>Not poured yet</h3><div class="cs">${Object.keys(PALE).sort((a, b) => a.localeCompare(b)).map(q => `<button type="button" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>` : ''}` : ''}${lay.p ? `<h3>Paintings</h3><ul class="ls">${pinned.map(k => line(D.art[k].t, { pt: k }, esc(D.art[k].pin.name))).join('')}</ul><p class="cap"><a class="lnk" href="${D.home}paintings/">See all ${a.length} paintings</a></p>` : ''}`;
    } else if (!s.a) {
      const r = Rg[s.r], l = ws(s, w => w.r === s.r), nd = l.filter(w => !w.a && bare(s.r, w)), o = l.filter(w => !w.a && !nd.includes(w)), as = B.areas.filter(a => a.r === s.r).map(a => ({ a, l: l.filter(w => w.a === a.k) })).filter(x => x.l.length || !lit(s)).sort((x, y) => y.l.length - x.l.length);
      const pic = lay.p && !lit(s) && r.ev.filter(e => D.art[e]).sort((a, b) => (D.ev[a].c === D.cfg.chapters[s.r] ? 0 : 1) - (D.ev[b].c === D.cfg.chapters[s.r] ? 0 : 1) || D.art[b].ok - D.art[a].ok)[0];
      h = `<h2 tabindex="-1">${esc(r.k)}</h2><p>${count(l) || 'Evenings to come'}</p>${only(s)}${as.length ? `<h3>Appellations</h3><ul class="ls">${as.map(x => line(x.a.n, { ...k0, r: s.r, a: x.a.k }, count(x.l), r.col)).join('')}</ul>` : ''}${r.deep ? '' : '<p class="open">The map stops at the region here. We do not have its appellations and villages yet.</p>'}${o.length ? `<h3>${r.deep ? 'From a wider area' : 'Bottles'}</h3>${r.deep ? `<p class="cap">${esc([...new Set(o.map(w => (w.o || '').split(/ AOC|,/)[0]))].join(', '))}</p>` : ''}${bottles(o)}` : ''}${nd.length ? `<h3>Not drawn on the map yet</h3><p class="cap">${esc([...new Set(nd.map(nameOf))].join(', '))}</p>${bottles(nd)}` : ''}${pic ? `<h3>A painting from these evenings</h3>${picture(pic)}` : ''}<h3>Evenings</h3>${evenings(lit(s) ? r.ev.filter(e => l.some(w => w.ev.includes(e))) : r.ev)}<p><a class="lnk" href="${D.home}wines/?region=${encodeURIComponent(s.r)}">Its bottles in the cellar book</a></p>`;
    } else {
      const a = Ao[s.a], V = R.villages, vs = R.areas[s.a].v, l = ws(s, w => w.a === a.k), Q = pins(s), pl = [...new Set(l.filter(w => w.plot).map(w => w.plot))];
      if (s.c || s.v || s.pl) {
        const n = s.pl || (s.v ? s.v.n : V[s.c].n), here = s.pl ? l.filter(w => w.plot === s.pl) : l.filter(w => w.at && w.at.n === n), lone = vs.length === 1 && !here.length && !s.pl;
        h = `<h2 tabindex="-1">${esc(n)}</h2><p>${s.pl ? 'A place with its own outline in' : 'A village in'} ${esc(a.n)}</p>${here.length || lone ? `${here.length && !s.pl ? `<p class="note">The pin is the village, not the vineyard. ${esc([...new Set(here.map(w => w.at.k))].join('. '))}.</p>` : ''}<h3>${(lone ? l : here).length > 1 ? 'Bottles' : 'Bottle'}</h3>${bottles(lone ? l : here)}` : `${l.length ? `<p>None of our bottles names this village. These come from the same appellation.</p>${bottles(l)}` : ''}`}<p><button type="button" class="lnk" ${at({ ...k0, r: s.r, a: s.a })}>Back to ${esc(a.n)}</button></p>`;
      } else h = `<h2 tabindex="-1">${esc(a.n)}</h2><p>${esc(s.r)}. ${count(l) || 'Not poured yet'}</p>${only(s)}${l.length ? `<h3>${l.length > 1 ? 'Bottles' : 'Bottle'}</h3>${bottles(l)}` : ''}${pl.length || Q.length ? `<h3>Closer still</h3><div class="cs">${pl.map(p => `<button type="button" ${at({ ...k0, r: s.r, a: s.a, pl: p })}>${esc(p)}, outline</button>`).join('')}${Q.map(p => `<button type="button" ${at({ ...k0, r: s.r, a: s.a, v: p.at })}>${esc(p.at.n)}, village, ${n_(p.l)}</button>`).join('')}</div>` : ''}<h3>${vs.length > 1 ? 'Villages' : 'Village'}</h3><div class="cs">${vs.slice(0, 14).map(c => `<button type="button" ${at({ ...k0, r: s.r, a: s.a, c })}>${esc(V[c].n)}</button>`).join('')}</div>${vs.length > 14 ? `<p class="cap">And ${vs.length - 14} more on the map.</p>` : ''}${l.length ? `<h3>Evenings</h3>${evenings([...new Set(l.flatMap(w => w.ev))])}` : ''}`;
    }
    pan.innerHTML = (toHash(s) ? '<button type="button" class="x" data-shut>Close</button>' : '') + h; pan.style.setProperty('--c', s.r ? Rg[s.r].col : s.pt ? D.col[D.ev[s.pt].c] : 'var(--ink)'); pan.scrollTop = 0;
  };
  const crumbs = s => {
    const k0 = keep(s), c = [['Whole map', {}]];
    if (s.g) c.push([D.grapes[s.g], k0]); if (s.e) c.push([D.ev[s.e].t, k0]);
    if (s.q) c.push([s.q, s]); if (s.pt) c.push([D.art[s.pt].pin.name, s]); if (s.r) c.push([s.r, { ...k0, r: s.r }]); if (s.a) c.push([Ao[s.a].n, { ...k0, r: s.r, a: s.a }]);
    if (s.c || s.v || s.pl) c.push([s.pl || (s.v ? s.v.n : RD[s.r].villages[s.c].n), s]);
    $('.cr').innerHTML = c.map(([n, f], i) => `<button type="button" ${at(f)}${i === c.length - 1 ? ' aria-current="true"' : ''}>${esc(n)}</button>`).join('');
    $('.cr').scrollLeft = 9999;
    $('.key').hidden = !(s.a && pins(s).length);
  };

  /* ---- moving ---- */
  const show = (s, move, exact) => { st = s; paint(s); am.set(items(s)); crumbs(s); panel(s); if (move) am.go(exact || view(s)); else am.tidy(); };
  let turn = 0;
  const go = async (s, push = true, exact) => {
    if (push) mark();
    const mine = ++turn, r = s.r && Rg[s.r].deep && !RD[s.r] && s.r;
    for (const k in s) if (s[k] === undefined) delete s[k];
    if (r) { if (!s.a) show(s, 1, exact); try { await load(r); } catch (e) { if (s.a) s = { ...keep(s), r }; } if (mine !== turn) return; if (!RD[r]) { show(s, 1); return; } if (s.a) show(s, 1, exact); else { st = s; paint(s); } }
    else show(s, 1, exact);
    write(push);
    if (phone() && s.r && push) { const y = $('.ah').getBoundingClientRect().top + scrollY - $('.nav').offsetHeight; if (scrollY > y + 60) scrollTo({ top: y, behavior: still() ? 'auto' : 'smooth' }); }
  };
  /* free zoom: the wheel, two fingers, a drag or the buttons. Where you land sets the level */
  const settle = () => {
    const v = am.cur; am.want = am.edges(); am.run = false; mark();
    const cx = v[0] + v[2] / 2, cy = v[1] + v[3] / 2, pt = new DOMPoint(cx * 1000, cy * 1000), wide = (s, f) => v[2] > am.fit(view(s))[2] * f, k0 = keep(st);
    let s = { ...st };
    if (s.pt && wide(s, 1.6)) s = {};
    if ((s.c || s.v || s.pl) && wide(s, 2.2)) s = { ...k0, r: s.r, a: s.a };
    if (s.a && !s.c && !s.v && !s.pl && wide(s, 2)) s = { ...k0, r: s.r };
    if (s.r && !s.a && wide(s, 1.9)) s = { ...k0 };
    const c = [cx / K, -cy / 100];
    if (!s.pt && !s.r) { const f = REG.filter(r => r.deep && inV(c, pad(r.b, .25)) && !wide({ r: r.k }, 1.05)).sort((a, b) => (a.b[1] - a.b[0]) - (b.b[1] - b.b[0]))[0]; if (f) s = { ...k0, r: f.k }; }
    const hit = cl => $$(cl, am.m).filter(p => { try { return p.isPointInFill(pt); } catch (e) { return 0; } }).pop();
    if (s.r && !s.a && st.r === s.r) { const p = hit('.ao'); if (p && p._a && !wide({ r: s.r, a: p._a }, 1.15)) s = { ...s, a: p._a }; }
    else if (s.a && !s.c && !s.v && !s.pl && st.a === s.a) { const p = hit('.co'); if (p && !wide({ ...s, c: p._c }, 1.15)) s = { ...s, c: p._c }; }
    if (JSON.stringify(s) === JSON.stringify(st)) return am.tidy();
    const mine = ++turn;
    const land = () => { if (mine === turn) { show(s, 0); write(false); } };
    if (s.r && Rg[s.r].deep && !RD[s.r]) load(s.r).then(land, () => {}); else land();
  };
  const zoomAt = (f, px, py) => { cancelAnimationFrame(am.f); am.run = false; const v = am.cur, w = Math.min(3400, Math.max(1.1, v[2] * f)), k = w / v[2]; am.draw([v[0] + v[2] * (px / stage.clientWidth) * (1 - k), v[1] + v[3] * (py / stage.clientHeight) * (1 - k), w, v[3] * k]); };
  let tm; const later = () => { clearTimeout(tm); tm = setTimeout(settle, 220); };
  stage.addEventListener('wheel', e => { e.preventDefault(); const r = stage.getBoundingClientRect(); zoomAt(Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * .004), e.clientX - r.left, e.clientY - r.top); later(); }, { passive: false });
  // two fingers belong to the map, one finger scrolls the page
  stage.addEventListener('touchmove', e => { if (e.touches.length > 1 && e.cancelable) e.preventDefault(); }, { passive: false });
  stage.addEventListener('gesturestart', e => e.preventDefault());
  const F = new Map(); let last = null, sx = 0;
  const mid = () => { const a = [...F.values()]; return a.length > 1 ? [(a[0][0] + a[1][0]) / 2, (a[0][1] + a[1][1]) / 2, Math.hypot(a[0][0] - a[1][0], a[0][1] - a[1][1])] : [...a[0], 0]; };
  stage.addEventListener('pointerdown', e => { if (e.button > 0) return; F.set(e.pointerId, [e.clientX, e.clientY]); last = mid(); if (F.size === 1) { am.moved = false; sx = 0; } });
  addEventListener('pointermove', e => {
    if (!F.has(e.pointerId)) return; F.set(e.pointerId, [e.clientX, e.clientY]);
    if (e.pointerType === 'touch' && F.size < 2) return;
    const m = mid(), r = stage.getBoundingClientRect(); sx += Math.abs(m[0] - last[0]) + Math.abs(m[1] - last[1]) + Math.abs(m[2] - last[2]);
    if (sx < 5) return;
    am.moved = true; stage.classList.add('drag'); cancelAnimationFrame(am.f); am.run = false;
    const v = am.cur, k = v[2] / stage.clientWidth; am.draw([v[0] - (m[0] - last[0]) * k, v[1] - (m[1] - last[1]) * k, v[2], v[3]]);
    if (m[2] && last[2]) zoomAt(last[2] / m[2], m[0] - r.left, m[1] - r.top); last = m;
  });
  const end = e => { if (!F.delete(e.pointerId)) return; stage.classList.remove('drag'); if (F.size) last = mid(); else if (am.moved) { settle(); setTimeout(() => { am.moved = false; }, 0); } };
  addEventListener('pointerup', end); addEventListener('pointercancel', end);

  document.addEventListener('click', e => {
    const t = e.target.closest('[data-go],[data-q],[data-l],[data-z],[data-shut]'); if (!t) return; const d = t.dataset;
    if ('shut' in d) return back();
    if (d.q) return void quiet(d.q).then(() => { const h = $('h2', pan); if (h) h.focus({ preventScroll: true }); });
    if (d.go) {
      const s = JSON.parse(d.go), key = document.activeElement === t && t.closest('.ah__p');
      go(s).then(() => { if (key) { const h = $('h2', pan); if (h) h.focus({ preventScroll: true }); } });
    } else if (d.l) {
      lay[d.l] = !lay[d.l]; if (!lay.w && !lay.p) lay[d.l === 'w' ? 'p' : 'w'] = true;
      $$('[data-l]').forEach(b => b.setAttribute('aria-pressed', lay[b.dataset.l]));
      if (!lay.w && (st.r || lit(st))) go({}); else { show(st, 0); mark(); }
    } else {
      const f = d.z > 0 ? .55 : 1.8, w = stage.clientWidth / 2, h = stage.clientHeight / 2;
      if (still()) { zoomAt(f, w, h); settle(); } else { let i = 0; const step = () => { zoomAt(Math.pow(f, 1 / 12), w, h); if (++i < 12) requestAnimationFrame(step); else settle(); }; step(); }
    }
  });
  const shut = () => { if (toHash(st) && !Popup.now) back(); };
  addEventListener('keydown', e => { if (e.key === 'Escape') shut(); });
  stage.addEventListener('click', e => { if (!am.moved && !e.target.closest('button,.ao,.co,.pa')) shut(); });

  let touched = false;
  ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach(t => addEventListener(t, () => { touched = true; }, { passive: true }));
  const arrive = async () => {
    const h = history.state || {}, s = await fromHash();
    if (h.lay) Object.assign(lay, h.lay); else if (s.pt) lay.p = true; else if (s.r || lit(s)) lay.w = true;
    $$('[data-l]').forEach(b => b.setAttribute('aria-pressed', lay[b.dataset.l]));
    await go(s, false, h.at);
    history.scrollRestoration = 'manual';      // the panel's height differs from step to step
    if (h.y == null) return;
    const mine = turn, y = () => { if (mine === turn && !touched) scrollTo({ top: h.y, behavior: 'instant' }); };
    touched = false; y();
    $$('img', pan).filter(i => !i.complete).forEach(i => i.addEventListener('load', y, { once: true }));
  };
  addEventListener('popstate', arrive);
  addEventListener('pagehide', mark);
  // a direct link to a place or a painting: the whole map goes underneath
  if (!history.state.at && location.hash && !Popup.followed) {
    const u = location.hash, visit = history.state.visit;
    history.replaceState({ visit }, '', location.pathname);
    history.pushState({ visit, step: true }, '', u);
  }
  outlines.then(() => {
    for (const q in OUT) { const p = S('path', { class: 'pa', d: OUT[q].d, style: '--o:' + grey(q) }, under); p._q = q; p.onclick = () => { if (!am.moved && !stage.classList.contains('in')) { if (PALE[q]) quiet(q); else go({ ...keep(st), r: q }); } }; }
    if (am.cur && !st.r && !st.pt) { const y = pan.scrollTop, f = pan.contains(document.activeElement); paint(st); am.set(items(st)); am.tidy(am.run ? am.fit(am.want) : am.cur); if (!f && !lit(st)) { panel(st); pan.scrollTop = y; } }
  });
  await arrive();
  document.documentElement.classList.add('atlas-ready');
  window.CellarAtlas = { get state() { return st; }, get view() { return am.cur; }, wines: W };
})();
