// DOM-Interaktionstest ohne Netzwerk/Browser; Layoutprüfung wird nicht simuliert.
const { JSDOM } = require('jsdom');
const fs = require('node:fs');
const assert = require('node:assert/strict');
const script = fs.readFileSync('script.js', 'utf8');
let checks = 0;
function check(value, label) { assert.ok(value, label); checks++; }
function load(file, { reduced = false, dark = false, blocked = false, saved = null, js = true } = {}) {
  const dom = new JSDOM(fs.readFileSync(file, 'utf8'), { url: 'https://portfolio.test/' + file, runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.matchMedia = query => ({ matches: query.includes('reduced-motion') ? reduced : dark, addEventListener() {} });
  w.setInterval = () => 1;
  w.clearInterval = () => {};
  w.Image = class { async decode() {} };
  w.HTMLDialogElement.prototype.showModal = function () { this.open = true; };
  w.HTMLDialogElement.prototype.close = function () { this.open = false; this.dispatchEvent(new w.Event('close')); };
  if (saved) w.localStorage.setItem('portfolio-theme', saved);
  if (blocked) Object.defineProperty(w, 'localStorage', { get() { throw new Error('storage blocked'); } });
  if (js) {
    for (const head of w.document.querySelectorAll('head script:not([src])')) w.eval(head.textContent);
    w.eval(script);
  }
  return dom;
}
(async () => {
  let dom = load('index.html', { reduced: true });
  let d = dom.window.document;
  check(d.querySelectorAll('.catalog-card').length === 48, 'Alle 48 Karten');
  for (const button of d.querySelectorAll('[data-filter]')) {
    button.click();
    const shown = [...d.querySelectorAll('.catalog-card')].filter(c => !c.hidden);
    check(shown.length === Number(button.textContent.match(/\((\d+)\)/)[1]), 'Chip-Anzahlen stimmen');
    check(shown.every(c => button.dataset.filter === 'all' || c.dataset.category === button.dataset.filter), 'Passende Kategorie');
  }
  let toggle = d.querySelector('.theme-toggle');
  toggle.click(); check(d.documentElement.dataset.theme === 'dark', 'Dunkelmodus manuell');
  check(dom.window.localStorage.getItem('portfolio-theme') === 'dark', 'Wahl gespeichert');
  toggle.click(); check(d.documentElement.dataset.theme === 'light', 'Hellmodus manuell');
  d.querySelector('.portrait-cycle').click();
  await new Promise(resolve => setImmediate(resolve));
  check(d.querySelector('.portrait-cycle img').src.endsWith('portrait-green.jpg'), 'Foto manuell bei reduzierter Bewegung');
  check(d.querySelector('.portrait-overlay').hidden && d.querySelector('.portrait-pause').hidden, 'Keine Animation bei reduzierter Bewegung');
  const image = d.querySelector('[data-lightbox]'); image.click();
  check(d.querySelector('.lightbox').open, 'Großansicht geöffnet');
  d.querySelector('[data-close]').click(); check(!d.querySelector('.lightbox').open, 'Großansicht geschlossen');
  dom.window.close();

  dom = load('index.html'); d = dom.window.document;
  d.querySelector('.portrait-pause').click(); check(d.querySelector('.portrait-pause').textContent === 'Fortsetzen', 'Animation pausierbar');
  dom.window.close();

  dom = load('projekte/speechvalet/index.html'); d = dom.window.document;
  let gallery = d.querySelector('.project-gallery');
  const visible = () => [...gallery.querySelectorAll('.gallery-slide')].findIndex(s => !s.hidden);
  check(visible() === 0, 'Erstes Galeriebild');
  gallery.querySelector('[data-gallery-next]').click(); check(visible() === 1, 'Galeriepfeil');
  gallery.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })); check(visible() === 0, 'Tastatur links');
  gallery.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })); check(visible() === 3, 'Galerie umlaufend');
  gallery.querySelector('[data-slide="1"]').click(); check(visible() === 1, 'Punktnavigation');
  for (const [type, x] of [['touchstart', 200], ['touchend', 80]]) {
    const event = new dom.window.Event(type);
    Object.defineProperty(event, type === 'touchstart' ? 'touches' : 'changedTouches', { value: [{ clientX: x, clientY: 10 }] });
    gallery.dispatchEvent(event);
  }
  check(visible() === 2, 'Wischgeste');
  gallery.querySelector('.gallery-slide:not([hidden])').click();
  check(d.querySelector('.lightbox figure img').src.endsWith('/3.jpg'), 'Großansicht zeigt gewähltes Galeriebild');
  d.querySelector('.lightbox').dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
  check(d.querySelector('.lightbox figure img').src.endsWith('/4.jpg'), 'Großansicht Tastatur');
  dom.window.close();

  for (const file of ['index.html', 'projekte/speechvalet/index.html']) {
    dom = load(file, { js: false }); d = dom.window.document;
    check([...d.querySelectorAll('.catalog-card,.gallery-slide')].every(c => !c.hidden), 'Ohne JS alles sichtbar');
    check(d.querySelector('.theme-toggle').hidden, 'Ohne JS keine inaktiven Theme-Controls');
    dom.window.close();
  }
  dom = load('datenschutz.html', { dark: true, blocked: true }); d = dom.window.document;
  check(d.querySelector('.theme-toggle').getAttribute('aria-label') === 'Hellmodus einschalten', 'Systemmodus bei blockiertem Speicher');
  d.querySelector('.theme-toggle').click(); check(d.documentElement.dataset.theme === 'light', 'Umschalter trotz blockiertem Speicher');
  dom.window.close();
  dom = load('index.html', { saved: 'dark' });
  check(dom.window.document.documentElement.dataset.theme === 'dark', 'Gespeicherte Wahl beim Laden');
  dom.window.close();
  console.log(`DOM-Prüfung: ${checks} Prüfungen bestanden (Filter, Theme, Foto, Galerie, Großansicht, No-JS).`);
})().catch(error => { console.error(error); process.exitCode = 1; });
