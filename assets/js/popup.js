/* ============================================================
   popup.js: one way in and out of every popup of the site.

   What is open is written in the browser history (history.state.open, a list
   of names such as "room:muscadet", "signup:jura-iii"), and the screen only
   follows it. So the button, Esc, a tap outside and Back are the same thing,
   one step back, and none of them can leave the page by accident.

     Popup.on(kind, { show, hide, hash, light, inside })
       show(arg), hide(arg)   draw it, and take it away again
       hash(text)             the name of the popup an address (#text) opens
       light, inside(target)  a panel over a page that still scrolls: a tap
                              outside it closes it
     Popup.open("kind:arg", "#address")      Popup.close()
     Popup.back      what the page held when the visitor left it, or null
     Popup.keep(fn)  fn returns more to hold: filters, order

   Loaded in the head, before the scripts that use it.
   ============================================================ */
window.Popup = (() => {
  'use strict';
  const kinds = {}, keepers = [];
  const S = () => history.state || {};
  const top = () => (S().open || []).slice(-1)[0] || null;
  const of = key => kinds[key.split(':')[0]], arg = key => key.split(':').slice(1).join(':');
  const page = () => location.pathname + location.search;
  const words = h => { try { return decodeURIComponent(h.replace(/^#/, '')); } catch (e) { return ''; } };
  const read = k => { try { return JSON.parse(sessionStorage.getItem(k)); } catch (e) { return null; } };
  const write = (k, v) => { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* private mode */ } };
  let now = null, going = 0;

  // every visit of a page has an id; what it held is stored under it
  const back = S().visit ? read('cellar:' + S().visit) : null;
  const followed = read('cellar:to') === location.href;      // a link of our own led here
  write('cellar:to', null);
  if (!S().visit) history.replaceState({ ...S(), visit: Date.now().toString(36) + Math.random().toString(36).slice(2, 6) }, '');

  const named = hash => {
    const h = words(hash);
    if (h) for (const k in kinds) { const key = kinds[k].hash && kinds[k].hash(h); if (key) return key; }
    return null;
  };

  // the screen follows the history: only the last popup of the list shows
  function draw() {
    const key = top(), old = now;
    if (key === old) return;
    now = key;
    if (old) of(old).hide(arg(old));
    if (key && (!of(key) || of(key).show(arg(key)) === false)) { now = null; history.replaceState({ visit: S().visit }, ''); }
    // under a light panel the page scrolls: closing must not pull it back
    if (!now || !of(now).light) history.scrollRestoration = 'auto';
  }

  function open(key, url) {
    if (key === now) return;
    const { visit, from, open: list = [] } = S(), over = now && of(now).light;
    if (of(key).light) history.scrollRestoration = 'manual';
    if (over) history.replaceState({ visit, from, open: [...list.slice(0, -1), key] }, '', url || location.href);
    else history.pushState({ visit, open: [...list, key] }, '', url || location.href);
    draw();
  }

  // with nothing to go back to, the popup gives way to its own page
  const parent = () => { history.replaceState({ visit: S().visit }, '', page()); draw(); };
  function close() {
    if (!now || going) return;
    if (history.length < 2) return parent();
    const key = now;
    going = setTimeout(() => { going = 0; if (now === key) parent(); }, 2000);
    history.back();
  }
  const landed = () => { clearTimeout(going); going = 0; };

  addEventListener('popstate', () => {
    landed();
    if (!S().visit) {                       // an address typed on the same page
      const key = named(location.hash);
      history.replaceState({ visit: Date.now().toString(36), ...(key && { open: [key] }) }, '');
    }
    draw();
  });
  addEventListener('pageshow', e => { if (e.persisted) { landed(); write('cellar:to', null); draw(); } });

  // ── Links ──────────────────────────────────────────────────
  // to a popup of this page: open it here. To another page: remember that the
  // visitor came from here, so closing what it opens brings them back.
  const link = e => {
    const a = e.target.closest('a[href]');
    return a && !e.defaultPrevented && !e.button && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && !a.target && !a.hasAttribute('download') && a.origin === location.origin ? a : null;
  };
  document.addEventListener('click', e => {
    const a = link(e);
    if (!a) return;
    const key = a.hash && a.pathname + a.search === page() && named(a.hash);
    if (key) { e.preventDefault(); open(key, a.hash); } else write('cellar:to', a.href);
  });

  // ── Esc, and a tap outside a light panel ───────────────────
  document.addEventListener('keydown', e => {
    if (e.key === 'Escape' && now && !document.querySelector('dialog[open]')) { e.preventDefault(); close(); }
  });
  let down = null;
  document.addEventListener('pointerdown', e => { down = e.target; }, true);
  document.addEventListener('click', e => {
    const key = now;
    if (!key || !of(key).light || of(key).inside(e.target)) return;
    const a = e.target.closest('a[href]');
    // after the other listeners: they may have opened something else, or left
    setTimeout(() => { if (now === key && !(a && !e.defaultPrevented)) close(); });
  }, true);

  // ── Arriving and leaving ───────────────────────────────────
  let still = true;                         // until the visitor moves the page
  const y = () => { if (back && back.y != null && still) scrollTo({ top: back.y, behavior: 'instant' }); };
  if (back) {
    ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach(t => addEventListener(t, () => { still = false; }, { once: true, passive: true }));
    addEventListener('load', y);
  }
  addEventListener('DOMContentLoaded', () => {
    if (!S().open) {
      const key = named(location.hash), { visit } = S(), hash = location.hash;
      if (key && followed) history.replaceState({ visit, open: [key], from: 1 }, '');
      else if (key) {                       // a direct link: put its page underneath
        const el = document.getElementById(arg(key));
        if (el) el.scrollIntoView({ block: 'center', behavior: 'instant' });
        history.replaceState({ visit }, '', page());
        history.pushState({ visit, open: [key] }, '', hash);
      }
    }
    draw();
    y();
  });
  const leave = () => write('cellar:' + S().visit, Object.assign({ y: Math.round(scrollY) }, ...keepers.map(f => f())));
  addEventListener('pagehide', leave);
  document.addEventListener('visibilitychange', () => { if (document.hidden) leave(); });

  return {
    on: (kind, how) => { kinds[kind] = how; }, open, close, back, followed,
    keep: f => { keepers.push(f); },
    get now() { return now; },
    // a press that began on the backdrop too, not a text selection that ended there
    outside: (e, el) => e.target === el && down === el
  };
})();
