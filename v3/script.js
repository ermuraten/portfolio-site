'use strict';

// Die Adresse wird erst im Browser zusammengesetzt.
const user = 'rn.murat';
const domain = 'googlemail.com';
for (const slot of document.querySelectorAll('.email-slot')) {
  const link = document.createElement('a');
  link.href = 'mailto:' + user + '@' + domain;
  link.textContent = user + '@' + domain;
  link.className = 'button primary';
  slot.replaceChildren(link);
}

const lightbox = document.querySelector('.lightbox');
if (lightbox && typeof lightbox.showModal === 'function') {
  const links = [...document.querySelectorAll('[data-lightbox]')];
  const picture = lightbox.querySelector('figure img');
  const caption = lightbox.querySelector('figcaption');
  let current = 0;

  function showImage(index) {
    current = (index + links.length) % links.length;
    picture.src = links[current].href;
    picture.alt = links[current].querySelector('img').alt;
    caption.textContent = picture.alt;
  }

  links.forEach((link, index) => {
    link.addEventListener('click', (event) => {
      // Modifizierte Klicks öffnen weiterhin die Bilddatei im Browser.
      if (event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      event.preventDefault();
      showImage(index);
      lightbox.showModal();
      document.body.classList.add('has-lightbox');
      lightbox.querySelector('[data-close]').focus();
    });
  });

  lightbox.querySelector('[data-prev]').addEventListener('click', () => showImage(current - 1));
  lightbox.querySelector('[data-next]').addEventListener('click', () => showImage(current + 1));
  lightbox.querySelector('[data-close]').addEventListener('click', () => lightbox.close());
  lightbox.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      showImage(current + (event.key === 'ArrowRight' ? 1 : -1));
    }
    // Escape und Fokusbegrenzung übernimmt das native Dialogelement.
  });
  lightbox.addEventListener('click', (event) => {
    const bounds = lightbox.getBoundingClientRect();
    if (event.target === lightbox && (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom)) {
      lightbox.close();
    }
  });
  lightbox.addEventListener('close', () => {
    document.body.classList.remove('has-lightbox');
    picture.removeAttribute('src');
  });
}

// Betriebssystem-Vorgabe, bis ausdrücklich eine Auswahl gespeichert wurde.
const scheme = window.matchMedia('(prefers-color-scheme: dark)');
const themeButton = document.querySelector('.theme-toggle');
function isDark() {
  return document.documentElement.dataset.theme ? document.documentElement.dataset.theme === 'dark' : scheme.matches;
}
function updateThemeButton() {
  if (!themeButton) return;
  themeButton.hidden = false;
  themeButton.setAttribute('aria-label', isDark() ? 'Hellmodus einschalten' : 'Dunkelmodus einschalten');
  themeButton.firstElementChild.textContent = isDark() ? '☀' : '☾';
}
updateThemeButton();
scheme.addEventListener('change', updateThemeButton);
if (themeButton) themeButton.addEventListener('click', () => {
  const theme = isDark() ? 'light' : 'dark';
  document.documentElement.dataset.theme = theme;
  try { localStorage.setItem('portfolio-theme', theme); } catch (_) { /* Auswahl gilt für diese Seite. */ }
  updateThemeButton();
});
window.addEventListener('storage', (event) => {
  if (event.key !== 'portfolio-theme') return;
  if (event.newValue === 'dark' || event.newValue === 'light') document.documentElement.dataset.theme = event.newValue;
  else delete document.documentElement.dataset.theme;
  updateThemeButton();
});

const filters = document.querySelector('.filter-chips');
if (filters) {
  const cards = [...document.querySelectorAll('.catalog-card')];
  filters.hidden = false;
  filters.addEventListener('click', (event) => {
    const button = event.target.closest('[data-filter]');
    if (!button) return;
    filters.querySelectorAll('button').forEach(item => item.setAttribute('aria-pressed', String(item === button)));
    cards.forEach(card => { card.hidden = button.dataset.filter !== 'all' && card.dataset.category !== button.dataset.filter; });
    document.querySelector('.filter-result').textContent = `${cards.filter(card => !card.hidden).length} Projekte angezeigt`;
  });
}

for (const gallery of document.querySelectorAll('.project-gallery')) {
  const slides = [...gallery.querySelectorAll('.gallery-slide')];
  const dots = [...gallery.querySelectorAll('[data-slide]')];
  const controls = gallery.querySelector('.gallery-controls');
  let active = 0;
  function select(index) {
    active = (index + slides.length) % slides.length;
    slides.forEach((slide, n) => { slide.hidden = n !== active; });
    dots.forEach((dot, n) => dot.setAttribute('aria-pressed', String(n === active)));
    gallery.querySelector('.gallery-count').textContent = `${active + 1} / ${slides.length}`;
  }
  gallery.classList.add('is-enhanced');
  controls.hidden = slides.length < 2;
  select(0);
  gallery.querySelector('[data-gallery-prev]').addEventListener('click', () => select(active - 1));
  gallery.querySelector('[data-gallery-next]').addEventListener('click', () => select(active + 1));
  dots.forEach((dot, n) => dot.addEventListener('click', () => select(n)));
  gallery.addEventListener('keydown', (event) => {
    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    event.preventDefault();
    select(active + (event.key === 'ArrowRight' ? 1 : -1));
  });
  let start = null;
  gallery.addEventListener('touchstart', event => {
    const touch = event.touches[0];
    start = { x: touch.clientX, y: touch.clientY };
  }, { passive: true });
  gallery.addEventListener('touchend', event => {
    if (!start) return;
    const touch = event.changedTouches[0];
    const x = touch.clientX - start.x;
    const y = touch.clientY - start.y;
    if (Math.abs(x) > 45 && Math.abs(x) > Math.abs(y)) select(active + (x < 0 ? 1 : -1));
    start = null;
  }, { passive: true });
}

const portrait = document.querySelector('.portrait-cycle');
if (portrait) {
  const colors = portrait.dataset.colors.split(',');
  const base = portrait.querySelector('img');
  const overlay = portrait.querySelector('.portrait-overlay');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const pauseButton = document.querySelector('.portrait-pause');
  let index = 0, busy = false, timer, paused = false;
  async function nextColor() {
    if (busy) return;
    busy = true;
    const next = (index + 1) % colors.length;
    const url = `assets/img/portrait-${colors[next]}.jpg`;
    try {
      const preload = new Image();
      preload.src = url;
      await preload.decode();
      if (reduced.matches) base.src = url;
      else {
        overlay.src = url;
        overlay.hidden = false;
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        overlay.classList.add('is-visible');
        await new Promise(resolve => setTimeout(resolve, 820));
        base.src = url;
        overlay.classList.remove('is-visible');
        overlay.hidden = true;
      }
      index = next;
    } catch (_) { /* Vorhandenes Porträt bleibt bei Ladefehlern sichtbar. */ }
    busy = false;
  }
  function schedule() {
    clearInterval(timer);
    if (pauseButton) pauseButton.hidden = reduced.matches;
    if (!paused && !reduced.matches && !document.hidden) timer = setInterval(nextColor, 3000);
  }
  if (pauseButton) pauseButton.addEventListener('click', () => {
    paused = !paused;
    pauseButton.textContent = paused ? 'Fortsetzen' : 'Pause';
    pauseButton.setAttribute('aria-label', paused ? 'Automatischen Farbwechsel fortsetzen' : 'Automatischen Farbwechsel pausieren');
    schedule();
  });
  portrait.addEventListener('click', () => { nextColor(); schedule(); });
  reduced.addEventListener('change', schedule);
  document.addEventListener('visibilitychange', schedule);
  schedule();
}
