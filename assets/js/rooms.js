/* ============================================================
   rooms.js: the windows of the Tastings and Paintings pages.

   A <dialog data-for="slug"> opens from any link to #slug and from the address
   (/tastings/#muscadet, /paintings/#muscadet). popup.js keeps the history.
   Also: the chapter buttons on Paintings and the details of a painting.
   ============================================================ */
(function () {
  'use strict';
  const all = [...document.querySelectorAll('dialog[data-for]')];
  if (!all.length) return;
  const find = slug => all.find(d => d.dataset.for === slug);
  const at = {};                                     // how far each window was read

  Popup.on('room', {
    hash: h => find(h) && 'room:' + h,
    show(slug) {
      const d = find(slug);
      if (!d) return false;
      d.showModal();
      d.scrollTop = at[slug] || 0;
      const h = d.querySelector('h2');
      if (h) h.focus({ preventScroll: true });
    },
    hide(slug) {
      const d = find(slug), y = scrollY;
      at[slug] = Popup.now ? d.scrollTop : 0;        // a form on top of it: we come back here
      d.close();
      const a = document.querySelector('[data-open="' + slug + '"]');
      if (a && !Popup.now && a.getClientRects().length) a.focus({ preventScroll: true });
      if (scrollY !== y) scrollTo({ top: y, behavior: 'instant' });
    }
  });
  all.forEach(d => {
    const mine = () => Popup.now === 'room:' + d.dataset.for;
    d.addEventListener('click', e => { if (Popup.outside(e, d) || e.target.closest('[data-close]')) Popup.close(); });
    d.addEventListener('cancel', e => { e.preventDefault(); if (mine()) Popup.close(); });
    d.addEventListener('close', () => { if (mine()) Popup.close(); });   // closed by the browser itself
  });

  // ── Paintings: one chapter at a time ──────────────────────
  const buttons = [...document.querySelectorAll('[data-f]')];
  const pick = f => {
    buttons.forEach(x => x.setAttribute('aria-pressed', x.dataset.f === f));
    document.querySelectorAll('.rm').forEach(r => { r.hidden = !!f && r.dataset.room !== f; });
  };
  buttons.forEach(b => b.addEventListener('click', () => pick(b.dataset.f)));
  if (buttons.length) {
    if (Popup.back && Popup.back.f) pick(Popup.back.f);
    Popup.keep(() => ({ f: buttons.find(b => b.getAttribute('aria-pressed') === 'true').dataset.f }));
  }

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
