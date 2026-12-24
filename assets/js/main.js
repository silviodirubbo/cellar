/* ============================================================
   main.js: Global JavaScript
   ============================================================ */

// ── Calendar entries and share links ────────────────────────
// Shared by the schedule cards (below) and the sign-up dialog (forms.js).
// An evening is { slug, title, start, end, location }, with start and end
// as "2027-01-09T20:00", always Geneva time (Europe/Zurich), wherever the
// visitor is.
window.Cellar = (() => {
  const BASE  = 'https://cellargeneve.com';
  const stamp = s => s.replace(/[-:]/g, '') + '00';
  const place = ev => ev.location ? ev.location + ', Geneva' : 'Geneva';
  const link  = ev => BASE + '/tastings/#' + ev.slug;
  const note  = 'Your place is confirmed once the invite from Cellar arrives.';

  // The evening's data-* attributes, see _includes/evening-attrs.html
  const evening = el => {
    const { slug, title, start, end, location } = el.dataset;
    return { slug, title, start, end, location };
  };

  // RFC 5545: a line longer than 75 bytes continues on the next one
  // after a space. 60 characters leave room for accents.
  const fold = line => line.replace(/(.{60})(?=.)/gu, '$1\r\n ');

  function ics(ev) {
    const esc = s => (s || '').replace(/[\\;,]/g, m => '\\' + m);
    const now = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
    return [
      'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Cellar//Tastings//EN',
      'BEGIN:VTIMEZONE', 'TZID:Europe/Zurich',
      'BEGIN:DAYLIGHT', 'TZOFFSETFROM:+0100', 'TZOFFSETTO:+0200', 'TZNAME:CEST',
      'DTSTART:19700329T020000', 'RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU', 'END:DAYLIGHT',
      'BEGIN:STANDARD', 'TZOFFSETFROM:+0200', 'TZOFFSETTO:+0100', 'TZNAME:CET',
      'DTSTART:19701025T030000', 'RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU', 'END:STANDARD',
      'END:VTIMEZONE',
      'BEGIN:VEVENT',
      'UID:' + ev.start.slice(0, 10) + '-' + ev.slug + '@cellargeneve.com',
      'DTSTAMP:' + now,
      'DTSTART;TZID=Europe/Zurich:' + stamp(ev.start),
      'DTEND;TZID=Europe/Zurich:' + stamp(ev.end),
      'SUMMARY:' + esc('Wine tasting: ' + ev.title),
      'LOCATION:' + esc(place(ev)),
      'DESCRIPTION:' + esc(note) + '\\n' + link(ev),
      'URL:' + link(ev),
      'BEGIN:VALARM', 'ACTION:DISPLAY', 'TRIGGER:-P1D',
      'DESCRIPTION:' + esc('Tomorrow: ' + ev.title), 'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR', ''
    ].map(fold).join('\r\n');
  }

  function saveIcs(ev) {
    const a = document.createElement('a');
    a.href = 'data:text/calendar;charset=utf-8,' + encodeURIComponent(ics(ev));
    a.download = 'cellar-' + ev.slug + '.ics';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  // A plain link: Google Calendar opens with the evening filled in
  const googleUrl = ev => 'https://calendar.google.com/calendar/render?' + new URLSearchParams({
    action: 'TEMPLATE',
    text: 'Wine tasting: ' + ev.title,
    dates: stamp(ev.start) + '/' + stamp(ev.end),
    ctz: 'Europe/Zurich',
    location: place(ev),
    details: note + '\n' + link(ev)
  });

  // The button says what happened for two seconds, then goes back
  function flash(btn, text) {
    if (btn.dataset.busy) return;
    const original = btn.textContent;
    btn.dataset.busy = '1';
    btn.textContent = text;
    setTimeout(() => { btn.textContent = original; delete btn.dataset.busy; }, 2000);
  }

  async function share(url, btn) {
    if (navigator.share) {
      try { await navigator.share({ url }); } catch (e) {}
    } else {
      try { await navigator.clipboard.writeText(url); flash(btn, 'Copied'); } catch (e) {}
    }
  }

  return { BASE, evening, ics, saveIcs, googleUrl, link, share, flash };
})();

document.addEventListener('DOMContentLoaded', () => {

  // ── Hamburger nav ─────────────────────────────────────────
  const burger   = document.getElementById('nav-burger');
  const navLinks = document.getElementById('nav-links');
  if (burger && navLinks) {
    burger.addEventListener('click', () => {
      const open = navLinks.classList.toggle('nav__links--open');
      burger.setAttribute('aria-expanded', open);
      burger.classList.toggle('nav__burger--open', open);
    });
    navLinks.querySelectorAll('a').forEach(a => {
      a.addEventListener('click', () => {
        navLinks.classList.remove('nav__links--open');
        burger.classList.remove('nav__burger--open');
        burger.setAttribute('aria-expanded', false);
      });
    });
  }

  // ── Nav scroll state ──────────────────────────────────────
  const nav = document.querySelector('.nav');
  if (nav) {
    const onScroll = () => {
      nav.style.borderBottomColor = window.scrollY > 20
        ? 'var(--rule)' : 'transparent';
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }

  // ── Share buttons ─────────────────────────────────────────
  // An upcoming evening (button marked data-upcoming, with no date yet or
  // a date of today or later in the visitor's calendar) shares its card on
  // the Tastings page, /tastings/#<slug>. Anything else keeps the deck link
  // when there is a deck, else the Tastings page.
  const isoToday = () => {
    const t = new Date();
    return t.getFullYear() + '-' + String(t.getMonth() + 1).padStart(2, '0') + '-' + String(t.getDate()).padStart(2, '0');
  };
  document.querySelectorAll('.share-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const slug   = btn.dataset.slug;
      const slides = btn.dataset.slides === 'true';
      const base   = Cellar.BASE;
      const date   = btn.dataset.date;
      const upcoming = 'upcoming' in btn.dataset && (!date || date >= isoToday());
      const url    = upcoming ? `${base}/tastings/#${slug}`
                   : slides   ? `${base}/tastings/${slug}/` : `${base}/tastings/`;
      Cellar.share(url, btn);
    });
  });

  // ── Tastings: live "today" marker ─────────────────────────
  document.querySelectorAll('.js-today').forEach(el => {
    el.textContent = new Date().toLocaleDateString('en-GB', {
      weekday: 'long', day: 'numeric', month: 'long', year: 'numeric'
    });
  });

  // ── Tastings: "in N days" countdown ───────────────────────
  document.querySelectorAll('.js-countdown[data-date]').forEach(el => {
    const target = new Date(el.dataset.date + 'T00:00:00');
    if (isNaN(target)) return;
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const days = Math.round((target - today) / 86400000);
    if (days < 0) return;
    el.textContent = days === 0 ? 'tonight'
                   : days === 1 ? 'tomorrow'
                   : 'in ' + days + ' days';
  });

  // ── Tastings: add to calendar (.ics download) ─────────────
  document.querySelectorAll('.js-ics').forEach(btn => {
    btn.addEventListener('click', () => {
      const ev = Cellar.evening(btn);
      if (!ev.start || !ev.title) return;
      Cellar.saveIcs(ev);
      Cellar.flash(btn, 'Saved ✓');
    });
  });

  // ── Copy an address (the calendar of all evenings) ────────
  document.querySelectorAll('.js-copy').forEach(btn => {
    btn.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(btn.dataset.copy); Cellar.flash(btn, 'Copied'); }
      catch (e) { window.prompt('Copy this address', btn.dataset.copy); }
    });
  });
  const sub = document.getElementById('subscribe');
  if (sub) {
    const openSub = () => { if (location.hash === '#subscribe') sub.open = true; };
    window.addEventListener('hashchange', openSub);
    openSub();
  }

  // ── Phones: the "next evening" bar ────────────────────────
  // (_includes/next-bar.html, on Home and Tastings.) It shows only while no
  // other way to join that evening ([data-join-next]) and no footer is on
  // screen, so there is never a second button for the same thing.
  const bar = document.getElementById('nextBar');
  if (bar && 'IntersectionObserver' in window) {
    const onScreen = new Set();
    const watch = new IntersectionObserver(entries => {
      entries.forEach(e => { e.isIntersecting ? onScreen.add(e.target) : onScreen.delete(e.target); });
      bar.hidden = onScreen.size > 0;
    });
    document.querySelectorAll('[data-join-next], .footer').forEach(el => watch.observe(el));
  }

  // ── Tastings: one-tap tag/chapter chips ───────────────────
  const chipbar = document.getElementById('chipbar');
  if (chipbar) {
    const rows = document.querySelectorAll('[data-tags], [data-chapter]');
    const allChip = chipbar.querySelector('.chip[data-tag=""]');

    chipbar.querySelectorAll('.chip').forEach(chip => {
      chip.addEventListener('click', () => {
        // tapping the active chip resets to All
        const isActive = chip.classList.contains('chip--active');
        const target = isActive ? allChip : chip;
        const chapterSlug = target.dataset.chapter;
        const tag = target.dataset.tag;

        chipbar.querySelectorAll('.chip').forEach(c => {
          const active = c === target;
          c.classList.toggle('chip--active', active);
          c.setAttribute('aria-pressed', active);
        });

        rows.forEach(row => {
          let match = true;
          if (chapterSlug) {
            match = row.dataset.chapter === chapterSlug;
          } else if (tag) {
            const tags = (row.dataset.tags || '').split(',').map(t => t.trim());
            match = tags.includes(tag);
          }
          row.style.display = match ? '' : 'none';
        });

        const anyUp = [...document.querySelectorAll('.tl-row--upcoming')]
          .some(r => r.style.display !== 'none');
        const anyPast = [...document.querySelectorAll('.tl-row--past')]
          .some(r => r.style.display !== 'none');
        const eu = document.querySelector('.filter-empty--upcoming');
        const ep = document.querySelector('.filter-empty--past');
        if (eu) eu.hidden = anyUp;
        if (ep) ep.hidden = anyPast;
      });
    });
  }

  // ── Tastings: filter panel toggle ─────────────────────────
  const filterToggle = document.getElementById('filterToggle');
  const filterPanel  = document.getElementById('filterPanel');
  if (filterToggle && filterPanel) {
    const labelEl  = filterToggle.querySelector('.filter-toggle__label');
    const closeBtn = document.getElementById('filterClose');

    const openPanel = () => {
      filterPanel.hidden = false;
      filterToggle.setAttribute('aria-expanded', 'true');
      filterToggle.classList.add('filter-toggle--open');
      document.body.classList.add('filter-open');
    };
    const closePanel = () => {
      filterPanel.hidden = true;
      filterToggle.setAttribute('aria-expanded', 'false');
      filterToggle.classList.remove('filter-toggle--open');
      document.body.classList.remove('filter-open');
    };

    filterToggle.addEventListener('click', (e) => {
      e.stopPropagation();
      filterPanel.hidden ? openPanel() : closePanel();
    });
    if (closeBtn) closeBtn.addEventListener('click', closePanel);

    // click outside the panel closes it (desktop dropdown)
    document.addEventListener('click', (e) => {
      if (filterPanel.hidden) return;
      if (!filterPanel.contains(e.target) && !filterToggle.contains(e.target)) closePanel();
    });
    // Esc closes it
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && !filterPanel.hidden) closePanel();
    });

    // reflect the active filter on the button, so it reads even when closed
    filterPanel.addEventListener('click', (e) => {
      if (!e.target.closest('.chip')) return;
      const active = filterPanel.querySelector('.chip.chip--active');
      const tag = active ? active.dataset.tag : '';
      if (labelEl) labelEl.textContent = tag ? 'Filter · ' + tag : 'Filter';
      filterToggle.classList.toggle('filter-toggle--active', !!tag);
    });
  }

  // ── Tastings: #<slug> opens on that evening ───────────────
  // When the address ends in the id of a tasting row (its slug, as in a
  // shared card link): any active filter is reset to All, a past entry is
  // unfolded, the row is scrolled into view below the fixed nav and its
  // card gets a brief hairline outline in its chapter colour. Any other
  // hash (#coming-up, #archive, #join-..., #propose) is left as before.
  const showShared = () => {
    let id;
    try { id = decodeURIComponent(location.hash.slice(1)); } catch (e) { return; }
    if (!id) return;
    const row = document.getElementById(id);
    if (!row || !row.matches('article.tl-row')) return;

    const all = chipbar && chipbar.querySelector('.chip[data-tag=""]');
    const active = chipbar && chipbar.querySelector('.chip.chip--active');
    if (all && active && active !== all) all.click();

    const card = row.querySelector('.tl-card, .past-entry');
    if (card && card.tagName === 'DETAILS') card.open = true;

    // only this row gets the offset, so the browser's own jump to the
    // anchor (which may land after this runs) also clears the nav
    const navEl = document.querySelector('.nav');
    row.style.scrollMarginTop = ((navEl ? navEl.getBoundingClientRect().height : 0) + 24) + 'px';
    row.scrollIntoView({ block: 'start' });

    if (card && !card.classList.contains('is-shared')) {
      card.classList.add('is-shared');
      setTimeout(() => card.classList.remove('is-shared'), 3000);
    }
  };
  showShared();
  window.addEventListener('load', showShared);
  window.addEventListener('hashchange', showShared);

});
