/* ============================================================
   wines.js: filters, search, shuffle and touch behaviour for /wines/.

   Every wine is one <li class="wine"> in a single grid (#wineGrid),
   rendered by wines/index.html with these attributes:
   data-status, data-colour, data-country, data-region, data-chapter,
   data-chapter-title, data-chapter-order, data-blend, data-search.
   Grapes are read from data-blend ("Grenache 65%, Syrah 35%"), so a
   blend is found under each of its grapes.
   Filter groups and their chips are built here from that data, so new
   wines or chapters appear without touching the template. The chips sit
   in a dropdown (a full-screen sheet on phones), the same pattern as the
   Tastings filter; active filters are echoed as tokens beside the count.

   Shuffle reorders every card (visible or filtered out) with a
   Fisher-Yates pass, so the order holds when filters change later, and
   never repeats the current order. Cards on screen travel to their new
   places (FLIP with the Web Animations API), dealt one after another;
   with reduced motion they cross-fade instead of travelling. A click
   during a shuffle interrupts it and starts the next one from where the
   cards are.

   The grid starts in a random order on every page load: the cards are
   shuffled once, synchronously, as soon as this script runs and before
   anything is built or measured, with no animation. A one-line script
   in the template hides the grid (class wines-pending) until this runs,
   so the template order never paints. Without JavaScript the template's
   order stays (poured first, then upcoming).
   ============================================================ */
(function () {
  'use strict';

  const grid = document.getElementById('wineGrid');
  if (!grid) return;

  // Random order on load (Fisher-Yates over every card), moved in one go
  // Coming back to the page, the visitor finds the order they left.
  const dealt = Array.from(grid.querySelectorAll('.wine'));
  const held = Popup.back && Popup.back.wines && Popup.back.wines.order.length === dealt.length ? Popup.back.wines : null;
  let cards = held ? held.order.map(i => dealt[i]) : dealt.slice();
  if (!held) for (let i = cards.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [cards[i], cards[j]] = [cards[j], cards[i]];
  }
  const startFrag = document.createDocumentFragment();
  cards.forEach(c => startFrag.appendChild(c));
  grid.appendChild(startFrag);
  document.documentElement.classList.remove('wines-pending');
  // The first rows may now hold photos that were queued as lazy far down
  // the page: fetch those eagerly so the top of the grid is not late.
  cards.slice(0, 8).forEach(c => {
    const img = c.querySelector('img[loading="lazy"]');
    if (img) img.loading = 'eager';
  });

  const shuffleEl  = document.getElementById('wineShuffle');
  const groupsEl   = document.getElementById('wineFilterGroups');
  const panelEl    = document.getElementById('wineFilterPanel');
  const closeEl    = document.getElementById('wineFilterClose');
  const doneEl     = document.getElementById('wineFilterDone');
  const searchEl   = document.getElementById('wineSearch');
  const toggleEl   = document.getElementById('wineFilterToggle');
  const toggleLbl  = toggleEl.querySelector('.filter-toggle__label');
  const countText  = document.getElementById('wineCountText');
  const activeEl   = document.getElementById('wineActive');
  const activeRow  = document.getElementById('wineActiveRow');
  const resetBtn   = document.getElementById('wineReset');
  const emptyEl    = document.getElementById('wineEmpty');

  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
  // "pepiere" finds "Pépière": compare without accents
  const fold = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  cards.forEach(c => { c.dataset.search = fold(c.dataset.search); });

  // "Grenache 65%, Mourvèdre 20%, autres 15%" -> [Grenache, Mourvèdre].
  // Percentages, bracketed notes and anything after a middle dot
  // ("Marsanne · Vieilles Vignes") are not grapes, nor is "autres".
  const grapesOf = blend => Array.from(new Set(
    (blend || '').replace(/\([^)]*\)/g, '').split(/,| and /)
      .map(part => part.split('·')[0].replace(/[\d.]+\s*%/g, '').trim())
      .filter(name => name && name.toLowerCase() !== 'autres')));
  const grapes = new Map(cards.map(c => [c, grapesOf(c.dataset.blend)]));

  // Which filters exist, and how each one reads and sorts.
  const GROUPS = [
    { key: 'status',  label: 'Status',
      label_for: v => (v === 'poured' ? 'Poured' : 'Coming up'),
      order: ['poured', 'upcoming'] },
    { key: 'colour',  label: 'Colour',
      label_for: cap,
      order: ['red', 'white', 'rosé', 'sparkling'] },
    { key: 'grape',   label: 'Grape',
      label_for: v => v,
      values_of: c => grapes.get(c),   // a wine can have several
      sort: 'count',
      first: 8 },                      // the rest open with a button
    { key: 'country', label: 'Country',
      label_for: v => v },
    { key: 'region',  label: 'Region',
      label_for: v => v,
      sort: 'count' },
    { key: 'chapter', label: 'Chapter',
      label_for: (v, sample) => sample.dataset.chapterTitle || v,
      sort: 'chapter' }
  ];

  const valuesOf = (g, card) => g.values_of ? g.values_of(card) : [card.dataset[g.key]].filter(Boolean);

  const labels = {};   // group key -> value -> chip text
  const state = { q: '' };
  GROUPS.forEach(g => { state[g.key] = null; });

  // ── Matching ────────────────────────────────────────────────
  function matches(card, ignoreKey) {
    if (state.q && card.dataset.search.indexOf(state.q) === -1) return false;
    return GROUPS.every(g => {
      if (g.key === ignoreKey || !state[g.key]) return true;
      return valuesOf(g, card).includes(state[g.key]);
    });
  }

  // ── Build the chips ─────────────────────────────────────────
  const chipsByGroup = {};

  function buildGroups() {
    GROUPS.forEach(g => {
      const seen = new Map();   // value -> first card carrying it
      const totals = {};
      cards.forEach(c => {
        valuesOf(g, c).forEach(v => {
          if (!seen.has(v)) seen.set(v, c);
          totals[v] = (totals[v] || 0) + 1;
        });
      });
      if (seen.size < 2) return;   // a one-option filter filters nothing

      let values = Array.from(seen.keys());
      if (g.order) {
        values.sort((a, b) => {
          const ia = g.order.indexOf(a), ib = g.order.indexOf(b);
          return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
        });
      } else if (g.sort === 'count') {
        values.sort((a, b) => totals[b] - totals[a] || a.localeCompare(b));
      } else if (g.sort === 'chapter') {
        values.sort((a, b) =>
          Number(seen.get(a).dataset.chapterOrder) - Number(seen.get(b).dataset.chapterOrder));
      } else {
        values.sort((a, b) => a.localeCompare(b));
      }

      const wrap = document.createElement('div');
      wrap.className = 'wine-filter';
      const label = document.createElement('span');
      label.className = 'wine-filter__label';
      label.textContent = g.label;
      const items = document.createElement('div');
      items.className = 'wine-filter__items';

      chipsByGroup[g.key] = [];
      labels[g.key] = {};
      values.forEach(v => {
        labels[g.key][v] = g.label_for(v, seen.get(v));
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'chip';
        chip.dataset.group = g.key;
        chip.dataset.value = v;
        chip.setAttribute('aria-pressed', 'false');
        chip.appendChild(document.createTextNode(g.label_for(v, seen.get(v)) + ' '));
        const n = document.createElement('span');
        n.className = 'chip__n';
        chip.appendChild(n);
        items.appendChild(chip);
        chipsByGroup[g.key].push(chip);
      });

      if (g.first && values.length > g.first + 1) {
        const extra = chipsByGroup[g.key].slice(g.first);
        extra.forEach(chip => { chip.hidden = true; });
        const more = document.createElement('button');
        more.type = 'button';
        more.className = 'wine-filter__more';
        more.textContent = 'All ' + values.length + ' ' + g.label.toLowerCase() + 's';
        more.addEventListener('click', e => {
          e.stopPropagation();   // the button goes away: not a click outside the panel
          extra.forEach(chip => { chip.hidden = false; });
          more.remove();
          extra[0].focus();
        });
        items.appendChild(more);
      }

      wrap.appendChild(label);
      wrap.appendChild(items);
      groupsEl.appendChild(wrap);
    });
  }

  // ── Apply ───────────────────────────────────────────────────
  function apply() {
    let shown = 0;
    cards.forEach(c => {
      const ok = matches(c, null);
      c.hidden = !ok;
      if (ok) shown++;
    });

    // Each chip's number is how many wines it would give with the OTHER
    // filters as they are now, so a click never lands on an empty grid.
    Object.keys(chipsByGroup).forEach(key => {
      const group = GROUPS.find(g => g.key === key);
      chipsByGroup[key].forEach(chip => {
        const n = cards.filter(c => matches(c, key) && valuesOf(group, c).includes(chip.dataset.value)).length;
        chip.querySelector('.chip__n').textContent = n;
        const active = state[key] === chip.dataset.value;
        chip.classList.toggle('chip--active', active);
        chip.classList.toggle('chip--empty', n === 0 && !active);
        chip.setAttribute('aria-pressed', active);
      });
    });

    const active = GROUPS.filter(g => state[g.key]);
    const filtered = !!state.q || active.length > 0;
    countText.textContent = filtered
      ? shown + ' of ' + cards.length + ' wines'
      : cards.length + ' wines';
    resetBtn.hidden = !filtered;
    activeRow.hidden = !filtered;
    emptyEl.hidden = shown !== 0;

    // Active filters, readable while the panel is closed
    activeEl.textContent = '';
    active.forEach(g => {
      const tok = document.createElement('button');
      tok.type = 'button';
      tok.className = 'wine-active__tok';
      tok.dataset.group = g.key;
      tok.setAttribute('aria-label', 'Remove filter ' + labels[g.key][state[g.key]]);
      tok.textContent = labels[g.key][state[g.key]];
      activeEl.appendChild(tok);
    });
    toggleLbl.textContent = active.length ? 'Filter · ' + active.length : 'Filter';
    toggleEl.classList.toggle('filter-toggle--active', active.length > 0);
    doneEl.textContent = shown === 1 ? 'Show 1 wine' : 'Show ' + shown + ' wines';
  }

  // ── Events ──────────────────────────────────────────────────
  groupsEl.addEventListener('click', e => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    const key = chip.dataset.group;
    state[key] = state[key] === chip.dataset.value ? null : chip.dataset.value;
    apply();
  });

  searchEl.addEventListener('input', () => {
    state.q = fold(searchEl.value.trim());
    apply();
  });

  activeEl.addEventListener('click', e => {
    const tok = e.target.closest('.wine-active__tok');
    if (!tok) return;
    state[tok.dataset.group] = null;
    apply();
    toggleEl.focus();
  });

  resetBtn.addEventListener('click', () => {
    GROUPS.forEach(g => { state[g.key] = null; });
    state.q = '';
    searchEl.value = '';
    apply();
  });

  // Filters panel: a dropdown on desktop, a full-screen sheet on phones.
  function setPanel(open) {
    panelEl.hidden = !open;
    toggleEl.setAttribute('aria-expanded', open);
    toggleEl.classList.toggle('filter-toggle--open', open);
    document.body.classList.toggle('filter-open', open);
  }
  toggleEl.addEventListener('click', () => { if (panelEl.hidden) Popup.open('filter:'); else Popup.close(); });
  Popup.on('filter', {
    light: true,
    inside: t => panelEl.contains(t) || toggleEl.contains(t),
    show() { setPanel(true); },
    hide() { setPanel(false); if (!Popup.now) toggleEl.focus({ preventScroll: true }); }
  });
  closeEl.addEventListener('click', Popup.close);
  doneEl.addEventListener('click', Popup.close);

  // A bottle's details show on hover; a tap or a click keeps them open, with
  // a button to close them. Links inside work as usual.
  Popup.on('wine', {
    light: true,
    inside: t => !!t.closest('.wine.is-open'),
    show(i) {
      const card = dealt[i];
      if (!card || card.hidden) return false;
      card.classList.remove('is-shut');
      card.classList.add('is-open');
    },
    hide(i) {
      const card = dealt[i];
      card.classList.remove('is-open');
      card.classList.add('is-shut');        // even with the pointer still on it
    }
  });
  dealt.forEach((card, i) => {
    const tile = card.querySelector('.wine__tile'), x = document.createElement('button');
    x.type = 'button';
    x.className = 'x wine__x';
    x.textContent = 'Close';
    x.addEventListener('click', e => { e.stopPropagation(); tile.focus({ preventScroll: true }); Popup.close(); });
    card.querySelector('.wine__more').prepend(x);
    tile.addEventListener('click', e => { if (!e.target.closest('a')) Popup.open('wine:' + i); });
    tile.addEventListener('keydown', e => {
      if (e.target === tile && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); Popup.open('wine:' + i); }
    });
    tile.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') card.classList.remove('is-shut'); });
    tile.addEventListener('focusout', () => card.classList.remove('is-shut'));
  });

  // ── Shuffle ─────────────────────────────────────────────────
  // Every click reorders all cards (shown or filtered out) and always
  // lands on a new order. The grid is brought into view first when it
  // mostly sits below the fold, so the move is seen. Full motion: cards
  // travel to their new places (FLIP, Web Animations API), dealt one after
  // another. Reduced motion: no travel, a short cross-fade instead. A
  // click during a run is accepted: running animations are cancelled and
  // the next run starts from where the cards are at that moment.
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const DURATION    = 700;
  const STAGGER     = 14;   // ms between cards, in their new visual order
  const STAGGER_CAP = 40;   // after this many cards the delay stops growing
  const MARGIN      = 50;   // px around the viewport that still counts as on screen
  const EASE        = 'cubic-bezier(.3,.7,.2,1)';
  const canAnimate  = typeof grid.animate === 'function';
  let run = 0;              // id of the latest shuffle; older runs do not clean up
  let pending = null;       // a reduced-motion reorder still waiting on its fade-out

  function newOrder() {
    const order = cards.slice();
    if (order.length < 2) return order;
    do {
      for (let i = order.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [order[i], order[j]] = [order[j], order[i]];
      }
    } while (order.every((c, i) => c === cards[i]));
    return order;
  }

  // Scroll offset that puts the toolbar just under the fixed nav, or 0 when
  // the grid already fills most of the screen.
  function scrollNeeded() {
    const g = grid.getBoundingClientRect();
    const shown = Math.min(g.bottom, window.innerHeight) - Math.max(g.top, 0);
    if (shown >= window.innerHeight * 0.5) return 0;
    const nav = document.querySelector('.nav');
    const navH = nav ? nav.getBoundingClientRect().height : 0;
    const bar = shuffleEl.getBoundingClientRect().top;
    const max = document.documentElement.scrollHeight - window.innerHeight - window.scrollY;
    return Math.max(0, Math.min(bar - navH - 16, max));
  }

  function stopRunning() {
    cards.forEach(c => c.getAnimations().forEach(a => a.cancel()));
  }

  function finish(id, anims) {
    Promise.all(anims.map(a => a.finished.catch(() => {}))).then(() => {
      if (id === run) grid.classList.remove('is-shuffling');
    });
  }

  function shuffle() {
    const id = ++run;
    // an interrupted cross-fade still applies its order, so no click is lost
    if (pending) { const p = pending; pending = null; p(); }
    const animate = canAnimate;
    const gentle = reduceMotion.matches;

    // Where every visible card is right now, mid-animation included
    const visible = cards.filter(c => !c.hidden);
    const before = new Map();
    visible.forEach(c => before.set(c, { r: c.getBoundingClientRect(), o: +getComputedStyle(c).opacity }));
    stopRunning();

    const shift = animate ? scrollNeeded() : 0;
    const order = newOrder();
    const commit = () => {
      const frag = document.createDocumentFragment();
      order.forEach(c => frag.appendChild(c));
      grid.appendChild(frag);
      cards = order;
    };
    if (!animate) { commit(); return; }

    if (shift) window.scrollBy({ top: shift, behavior: gentle ? 'instant' : 'smooth' });
    // on screen once the scroll above has landed
    const onScreen = r => r.bottom - shift > -MARGIN && r.top - shift < window.innerHeight + MARGIN;
    grid.classList.add('is-shuffling');

    if (gentle) {
      // Reduced motion: fade out, reorder, fade back in. Nothing travels.
      pending = commit;
      const out = visible.filter(c => onScreen(before.get(c).r)).map(c =>
        c.animate([{ opacity: before.get(c).o }, { opacity: 0.2 }],
                  { duration: 120, easing: 'ease-out', fill: 'forwards' }));
      Promise.all(out.map(a => a.finished.catch(() => {}))).then(() => {
        if (id !== run) return;
        out.forEach(a => a.cancel());
        pending = null;
        commit();
        // the instant scroll has landed by now, so measure without the shift
        const inView = c => {
          const r = c.getBoundingClientRect();
          return r.bottom > -MARGIN && r.top < window.innerHeight + MARGIN;
        };
        let n = 0;
        const back = order.filter(c => !c.hidden && inView(c)).map(c =>
          c.animate([{ opacity: 0.2 }, { opacity: 1 }],
                    { duration: 200, delay: Math.min(n++, 20) * 6, easing: 'ease-in', fill: 'backwards' }));
        finish(id, back);
      });
      return;
    }

    commit();

    // FLIP: invert each card that lands on screen back to where it was,
    // then let it play. A card coming from far off screen starts a short
    // way out in the same direction and fades in, so the visible grid
    // refills instead of waiting on long trips. Cards leaving the screen
    // just move.
    const reach = window.innerHeight * 0.4;
    const anims = [];
    let dealt = 0;
    order.forEach(c => {
      if (c.hidden) return;
      const from = before.get(c);
      const to = c.getBoundingClientRect();
      if (!onScreen(to)) return;
      let dx = from.r.left - to.left;
      let dy = from.r.top - to.top;
      if (Math.abs(dx) < 1 && Math.abs(dy) < 1) return;
      let start = from.o;
      if (!onScreen(from.r) || Math.abs(dy) > reach) {
        dy = Math.sign(dy) * Math.min(Math.abs(dy), reach);
        start = 0;
      }
      const delay = Math.min(dealt++, STAGGER_CAP) * STAGGER;
      anims.push(c.animate([
        { transform: `translate(${dx}px, ${dy}px)`, opacity: start },
        { transform: `translate(${dx * 0.5}px, ${dy * 0.5 - 14}px) scale(0.93)`, opacity: 0.55, offset: 0.45 },
        { transform: 'none', opacity: 1 }
      ], { duration: DURATION, delay, easing: EASE, fill: 'backwards' }));
    });

    // Nothing travelled on screen (one card left, say): a lift and settle
    // on the cards in view, so the click still answers.
    if (!anims.length) {
      order.filter(c => !c.hidden && onScreen(c.getBoundingClientRect())).forEach(c => {
        anims.push(c.animate([
          { transform: 'none' },
          { transform: 'translateY(-14px) scale(0.96)', opacity: 0.7, offset: 0.4 },
          { transform: 'none', opacity: 1 }
        ], { duration: 500, easing: EASE }));
      });
    }
    finish(id, anims);
  }
  shuffleEl.addEventListener('click', shuffle);

  buildGroups();
  // Links from the map and the chapters arrive filtered: /wines/?region=Loire
  new URLSearchParams(location.search).forEach((v, k) => {
    if (labels[k] && v in labels[k]) state[k] = v;
  });
  if (held) {
    GROUPS.forEach(g => { state[g.key] = held.state[g.key] in (labels[g.key] || {}) ? held.state[g.key] : null; });
    searchEl.value = held.text;
    state.q = fold(held.text.trim());
  }
  apply();
  Popup.keep(() => ({ wines: { order: cards.map(c => dealt.indexOf(c)), state, text: searchEl.value } }));
})();
