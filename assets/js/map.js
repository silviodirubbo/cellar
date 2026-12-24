/* The map page: one region's panel at a time, chosen on the map or with the
   region buttons built below it. The region is in the address (#loire), so it
   can be shared. Without JavaScript every panel shows, one after another. */
(function () {
  'use strict';
  const box = document.getElementById('regionPanels');
  if (!box) return;
  const panels = [...box.querySelectorAll('.rp')];
  const circles = [...document.querySelectorAll('.map--big .map-r')];

  const list = document.createElement('div');
  list.className = 'mapp__r';
  const chips = panels.map(p => {
    const a = document.createElement('a');
    a.className = 'chip';
    a.href = '#' + p.id;
    a.textContent = p.dataset.region;
    list.appendChild(a);
    return a;
  });
  box.parentNode.after(list);
  document.documentElement.classList.add('map-ready');

  function show() {
    let id = '';
    try { id = decodeURIComponent(location.hash.slice(1)); } catch (e) {}
    const on = panels.find(p => p.id === id) || panels[0];
    panels.forEach((p, i) => {
      p.hidden = p !== on;
      chips[i].classList.toggle('chip--active', p === on);
      if (p === on) chips[i].setAttribute('aria-current', 'true'); else chips[i].removeAttribute('aria-current');
    });
    circles.forEach(c => c.classList.toggle('on', c.dataset.region === on.dataset.region));
  }

  // Choosing a region keeps the page where it is, instead of jumping to the panel
  document.addEventListener('click', e => {
    const a = e.target.closest('.mapp a[href*="#"]');
    if (!a) return;
    const id = a.getAttribute('href').split('#')[1];
    if (!panels.some(p => p.id === id)) return;
    e.preventDefault();
    history.replaceState(null, '', '#' + id);
    show();
    if (a.classList.contains('chip') && innerWidth < 700) box.parentNode.scrollIntoView({ block: 'start' });
  });
  window.addEventListener('hashchange', show);
  show();
})();
