/* ============================================================
   forms.js: the sign-up, availability and proposal dialogs. Markup lives
   in _includes/forms-modals.html, included on the Tastings page (all three
   dialogs) and on the home page (where only the proposal dialog has an
   opener: the green Propose card).

   A .js-open-propose element opens the proposal dialog in place. When it
   is a link (the home card), its href is kept as the no-JavaScript
   fallback and the navigation is cancelled here.

   Deep links (from chapter pages and old shared links):
     /tastings/#propose        opens the proposal dialog
     /tastings/#join-<slug>    opens the sign-up dialog for that evening,
                               or the availability dialog if it has no date;
                               for a past evening it opens its details
   ============================================================ */
(function () {
  'use strict';

  const signupOverlay  = document.getElementById('signup-overlay');
  const availOverlay   = document.getElementById('avail-overlay');
  const proposeOverlay = document.getElementById('propose-overlay');
  const overlays = [signupOverlay, availOverlay, proposeOverlay].filter(Boolean);
  if (!overlays.length) return;

  // ── Dialog helpers: focus and scroll lock. popup.js opens and closes ──
  let trigger = null;       // what the visitor pressed, to give the focus back

  function showModal(overlay) {
    overlay.hidden = false;
    document.body.classList.add('modal-open');
    const target = overlay.querySelector('[data-autofocus]') || overlay.querySelector('.form-input') || overlay.querySelector('.avail-close');
    if (target) target.focus({ preventScroll: true });
  }

  function hideModal(overlay) {
    overlay.hidden = true;
    document.body.classList.remove('modal-open');
    if (trigger && !Popup.now && trigger.getClientRects().length) trigger.focus({ preventScroll: true });
    trigger = null;
  }

  // Focus trap: while a dialog is open, Tab and Shift+Tab cycle through
  // its own controls only (the honeypot field is hidden, so it is skipped).
  const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), ' +
                    'select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

  function trapTab(e, overlay) {
    const items = [...overlay.querySelectorAll(FOCUSABLE)]
      .filter(el => !el.hidden && el.getClientRects().length > 0 && el.tabIndex !== -1);
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    const inside = overlay.contains(document.activeElement);
    if (e.shiftKey && (document.activeElement === first || !inside)) {
      e.preventDefault(); last.focus();
    } else if (!e.shiftKey && (document.activeElement === last || !inside)) {
      e.preventDefault(); first.focus();
    }
  }

  document.addEventListener('keydown', e => {
    const open = overlays.find(o => !o.hidden);
    if (open && e.key === 'Tab') trapTab(e, open);
  });

  overlays.forEach(o => {
    o.addEventListener('click', e => { if (Popup.outside(e, o)) Popup.close(); });
    const close = o.querySelector('.avail-close');
    if (close) close.addEventListener('click', Popup.close);
  });

  // ── Form submit: shows a clear error on a failed or offline
  //    submission instead of doing nothing ────────────────────
  async function submitForm(form, successId, errorId, onSuccess) {
    const errorEl = document.getElementById(errorId);
    if (errorEl) errorEl.hidden = true;
    try {
      const res = await fetch(form.action, {
        method: 'POST',
        body: new FormData(form),
        headers: { 'Accept': 'application/json' }
      });
      if (!res.ok) throw new Error('Form submission failed: ' + res.status);
      form.reset();
      syncBottleDetails();
      document.getElementById(successId).hidden = false;
      if (onSuccess) onSuccess();
    } catch (err) {
      if (errorEl) errorEl.hidden = false;
    }
  }

  // ── Bottle choice (evenings where the guests bring the wines) ─
  // Shown when the "I'm coming" button carries data-bring. While hidden,
  // the fieldset stays disabled, so its required radios neither block the
  // submit nor get sent. The wine details and price fields appear only
  // for "I bring a bottle".
  const bottleSet     = document.getElementById('signup-bottle');
  const bottleDetails = document.getElementById('signup-bottle-details');

  function syncBottleDetails() {
    if (!bottleSet || !bottleDetails) return;
    const picked = bottleSet.querySelector('input[name="bottle"]:checked');
    bottleDetails.hidden = !picked || picked.value !== 'I bring a bottle';
  }

  function setBottleChoice(on) {
    if (!bottleSet) return;
    bottleSet.hidden = !on;
    bottleSet.disabled = !on;
    syncBottleDetails();
  }

  if (bottleSet) bottleSet.addEventListener('change', syncBottleDetails);

  // ── Openers ────────────────────────────────────────────────
  // avail: { available, capacity } from the button's data-available and
  // data-capacity (set from _data/availability.yml), or null when the
  // tasting has no availability entry. The dialog then shows
  // "N places available out of C" ("1 place available out of C" for
  // exactly 1), plus the fully booked note at 0.
  // The "I'm coming" button carries the evening's data-* attributes
  // (_includes/evening-attrs.html): title, when, location, cost, places.
  const byId = id => document.getElementById(id);
  let evening = null;       // the button whose evening the dialog shows

  function setFact(id, text) {
    byId(id).textContent = text;
    byId(id).parentElement.hidden = !text;
  }

  // sent: false shows the form, true the "Request received" panel
  function showSignup(sent) {
    byId('signup-ask').hidden = sent;
    byId('signup-success').hidden = !sent;
    byId('signup-next').hidden = !sent;
  }

  function openSignup(btn) {
    evening = btn;
    const { title, when, location, cost } = btn.dataset;
    const avail = signupAvail(btn);
    showSignup(false);
    byId('signup-error').hidden = true;
    setFact('signup-when', when || '');
    setFact('signup-where', location ? location + ', Geneva' : '');
    setFact('signup-cost', cost ? 'About ' + cost + ', wine and food' : '');
    const availLine = document.getElementById('signup-avail');
    const fullNote = document.getElementById('signup-full');
    if (availLine) {
      availLine.hidden = !avail;
      availLine.textContent = avail
        ? avail.available + (avail.available === '1' ? ' place' : ' places') + ' available out of ' + avail.capacity
        : '';
    }
    if (fullNote) fullNote.hidden = !avail || avail.available !== '0';
    document.getElementById('signup-tasting-name').textContent = title;
    document.getElementById('signup-tasting-field').value = title;
    setBottleChoice('bring' in btn.dataset);
    showModal(signupOverlay);
  }

  function signupAvail(btn) {
    const d = btn.dataset;
    return d.available !== undefined && d.capacity !== undefined
      ? { available: d.available, capacity: d.capacity }
      : null;
  }

  // After a request is sent. It is a request, not a place: the invite
  // confirms it. A fully booked evening gets no calendar buttons.
  function showReceived() {
    const ev = Cellar.evening(evening);
    const full = evening.dataset.available === '0';
    byId('signup-done-text').textContent = full
      ? 'Thank you. This evening is fully booked for now. If a place opens up, my invite will reach you by email.'
      : 'Thank you. Your place is not confirmed yet: my invite, with the details, will follow by email.';
    byId('signup-save').hidden = full;
    byId('signup-google').href = Cellar.googleUrl(ev);
    byId('signup-deck').href = '/tastings/' + ev.slug + '/';
    byId('signup-deck').hidden = evening.dataset.slides !== 'true';
    showSignup(true);
    signupOverlay.querySelector('.avail-modal').scrollTop = 0;
    byId('signup-done-title').focus();
  }

  if (byId('signup-ics')) {
    byId('signup-ics').addEventListener('click', e => {
      Cellar.saveIcs(Cellar.evening(evening));
      Cellar.flash(e.currentTarget, 'Saved ✓');
    });
    byId('signup-share').addEventListener('click', e => Cellar.share(Cellar.link(Cellar.evening(evening)), e.currentTarget));
  }

  function openAvail(title) {
    document.getElementById('avail-success').hidden = true;
    document.getElementById('avail-tasting-name').textContent = title + ' · availability';
    document.getElementById('avail-tasting-field').value = title;
    showModal(availOverlay);
  }

  function openPropose() {
    document.getElementById('propose-success').hidden = true;
    showModal(proposeOverlay);
  }

  const button = (cls, slug) => [...document.querySelectorAll(cls)].find(b => b.dataset.slug === slug);
  if (signupOverlay) Popup.on('signup', {
    show(slug) { const b = button('.signup-btn', slug); if (!b) return false; openSignup(b); },
    hide() { hideModal(signupOverlay); }
  });
  if (availOverlay) Popup.on('avail', {
    show(slug) { const b = button('.avail-btn', slug); if (!b) return false; openAvail(b.dataset.title); },
    hide() { hideModal(availOverlay); }
  });
  if (proposeOverlay) Popup.on('propose', {
    hash: h => h === 'propose' && 'propose:',
    show: openPropose,
    hide() { hideModal(proposeOverlay); }
  });
  Popup.on('join', {        // the address only: it opens one of the others
    hash(h) {
      if (h.indexOf('join-') !== 0) return null;
      const slug = h.slice(5);
      if (button('.signup-btn', slug)) return 'signup:' + slug;
      if (button('.avail-btn', slug)) return 'avail:' + slug;
      // it has already happened: open its details
      return document.querySelector('dialog[data-for="' + CSS.escape(slug) + '"]') ? 'room:' + slug : null;
    }
  });

  const press = (b, key) => b.addEventListener('click', e => {
    if (b.tagName === 'A') e.preventDefault();   // stay on this page
    trigger = b;
    Popup.open(key);
  });
  document.querySelectorAll('.signup-btn').forEach(b => press(b, 'signup:' + b.dataset.slug));
  document.querySelectorAll('.avail-btn').forEach(b => press(b, 'avail:' + b.dataset.slug));
  document.querySelectorAll('.js-open-propose').forEach(b => press(b, 'propose:'));

  // ── Submits ────────────────────────────────────────────────
  const signupForm = document.getElementById('signup-form');
  if (signupForm) signupForm.addEventListener('submit', e => {
    e.preventDefault();
    submitForm(e.target, 'signup-success', 'signup-error', showReceived);
  });

  const availForm = document.getElementById('avail-form');
  if (availForm) availForm.addEventListener('submit', e => {
    e.preventDefault();
    submitForm(e.target, 'avail-success', 'avail-error', () => {
      setTimeout(() => { if (!availOverlay.hidden) Popup.close(); }, 2500);
    });
  });

  const proposeForm = document.getElementById('propose-form');
  if (proposeForm) proposeForm.addEventListener('submit', e => {
    e.preventDefault();
    submitForm(e.target, 'propose-success', 'propose-error');
  });

})();
