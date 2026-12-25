/* ============================================================
   rooms.js: the windows of the Tastings and Paintings pages.

   A <dialog data-for="slug"> opens from any [data-open="slug"] link and from
   the address (/tastings/#muscadet, /paintings/#muscadet), so every window can
   be shared, and Back closes it. Also: the chapter buttons on Paintings and
   the three details of a painting.
   ============================================================ */
(function () {
  'use strict';
  const all = [...document.querySelectorAll('dialog[data-for]')];
  if (!all.length) return;
  const here = () => { try { return decodeURIComponent(location.hash.slice(1)); } catch (e) { return ''; } };

  function sync() {
    const id = here();
    all.forEach(d => { if (d.open && d.dataset.for !== id) { d.dataset.quiet = '1'; d.close(); } });
    const d = all.find(x => x.dataset.for === id);
    if (!d || d.open) return;
    const row = document.getElementById(id);          // a filter may hide its tile
    if (row && row.getClientRects().length === 0) {
      const every = document.querySelector('.chip[data-tag=""], [data-f=""]');
      if (every) every.click();
    }
    d.showModal();
    d.scrollTop = 0;
    const h = d.querySelector('h2');
    if (h) h.focus({ preventScroll: true });
  }

  document.addEventListener('click', e => {
    const a = e.target.closest('[data-open]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    history.pushState({ room: 1 }, '', '#' + a.dataset.open);
    sync();
  });
  // the sign-up form opens on its own: the window makes room first
  document.addEventListener('click', e => {
    const b = e.target.closest('dialog[data-for] .signup-btn, dialog[data-for] .avail-btn');
    if (b) b.closest('dialog').close();
  }, true);

  all.forEach(d => {
    d.addEventListener('click', e => { if (e.target === d || e.target.closest('[data-close]')) d.close(); });
    d.addEventListener('close', () => {
      if (d.dataset.quiet) { delete d.dataset.quiet; return; }
      if (here() !== d.dataset.for) return;
      if (history.state && history.state.room) history.back();
      else history.replaceState(null, '', location.pathname + location.search);
    });
  });
  window.addEventListener('popstate', sync);
  window.addEventListener('hashchange', sync);
  sync();

  // ── Paintings: one chapter at a time ──────────────────────
  const buttons = [...document.querySelectorAll('[data-f]')];
  buttons.forEach(b => b.addEventListener('click', () => {
    buttons.forEach(x => x.setAttribute('aria-pressed', x === b));
    document.querySelectorAll('.rm').forEach(r => { r.hidden = !!b.dataset.f && r.dataset.room !== b.dataset.f; });
  }));

  // ── Paintings: look closer, the picture moves to the detail ──
  document.querySelectorAll('.dt').forEach(dt => {
    const pic = dt.parentNode.querySelector('.lk div'), text = dt.querySelector('p');
    const bs = [...dt.querySelectorAll('button')];
    bs.forEach(b => b.addEventListener('click', () => {
      const off = b.getAttribute('aria-pressed') === 'true';
      bs.forEach(x => x.setAttribute('aria-pressed', !off && x === b));
      if (off) { pic.style.transform = ''; text.textContent = ''; return; }
      const { x, w, y, t } = b.dataset, s = Math.min(5, 78 / w);
      const c = q => Math.max(100 - 100 * s, Math.min(0, 50 - q * s));
      pic.style.transform = `translate(${c(+x + w / 2)}%,${c(+y)}%) scale(${s})`;
      text.textContent = t;
    }));
  });
})();
