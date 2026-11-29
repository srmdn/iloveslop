'use strict';

// Collapses the docs header into a Menu panel below 720px.
// The markup stays usable without this file: the button is hidden until
// data-nav-ready is set, so a failed script falls back to wrapped links.
(() => {
  const nav = document.querySelector('.nav');
  if (!nav) return;
  const toggle = nav.querySelector('.nav-toggle');
  const links = nav.querySelector('.nav-links');
  if (!toggle || !links) return;

  nav.dataset.navReady = 'true';

  const setOpen = (open) => {
    if (open) nav.dataset.navOpen = 'true';
    else delete nav.dataset.navOpen;
    toggle.setAttribute('aria-expanded', String(open));
  };

  toggle.addEventListener('click', () => {
    setOpen(!nav.hasAttribute('data-nav-open'));
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && nav.hasAttribute('data-nav-open')) {
      setOpen(false);
      toggle.focus();
    }
  });

  document.addEventListener('click', (event) => {
    if (!nav.contains(event.target)) setOpen(false);
  });

  window.addEventListener('resize', () => {
    if (window.innerWidth > 720) setOpen(false);
  });
})();
