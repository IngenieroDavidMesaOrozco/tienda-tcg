// Punto de entrada: carga datos, maneja las rutas (#/...) y reparte los eventos
import { api } from './api.js';
import { state } from './state.js';
import { GAMES } from './games.js';
import { $, esc, modal } from './utils.js';
import { playIntro } from './intro.js';
import { initCarousels } from './carousel.js';
import { drawChrome } from './chrome.js';
import { shopView, gridHtml } from './views/shop.js';
import { requestsView, submitRequest, gradeView, submitGrade } from './views/requests.js';
import { sellView, onPhoto, submitSell } from './views/sell.js';
import { addToCart, changeQty, openCart, submitOrder, updateBadge } from './views/cart.js';

const GAME_BLOCK_MARKERS = [
  'Tierras, criaturas, hechizos y commander',
  'Pokémon, entrenadores, energías y ex/V'
];

function removeLegacyGameCards() {
  const app = $('#app');
  if (!app) return;

  app.querySelectorAll('a, div, section, article').forEach(el => {
    const txt = (el.textContent || '').trim();
    if (!GAME_BLOCK_MARKERS.some(m => txt.includes(m))) return;

    const target = el.closest('a') || el;
    if (target && target !== app && txt.length < 220) {
      target.remove();
    }
  });
}

function removeFloatingWhatsapp() {
  document.querySelectorAll(
    '.wa-float, .whatsapp-float, [data-wa-float], a[href*="wa.me"][style*="position:fixed"], a[href*="wa.me"][style*="position: fixed"]'
  ).forEach(el => el.remove());
}

async function route() {
  const [, a, b] = (location.hash.slice(1) || '/').split('/');
  if (a === 'encargos' && state.settings.showEncargos !== '0') return requestsView();
  if (a === 'gradear' && state.settings.showGrade !== '0') return gradeView();
  if (a === 'vender') return sellView();
  return shopView(a === 'juego' && GAMES[b] ? b : null);
}

let current = null;
async function navigate() {
  const h = location.hash || '#/', game = /^#\/juego\/(\w+)/.exec(h)?.[1];
  if (h === current) return; current = h;
  const draw = async () => {
    const html = await route();
    $('#app').innerHTML = html;
    removeLegacyGameCards();
    initCarousels();
    drawChrome();
    removeFloatingWhatsapp();
    scrollTo(0, 0);
  };
  if (game && GAMES[game]) await playIntro(game, draw);
  else if (document.startViewTransition) await document.startViewTransition(draw).finished.catch(() => {});
  else await draw();
}

addEventListener('hashchange', navigate);

document.addEventListener('click', e => {
  const el = e.target.closest('[data-a]');
  if (!el) return;
  const [k, v, w] = el.dataset.a.split(':');
  if (k === 'add') addToCart(v);
  else if (k === 'cart') openCart();
  else if (k === 'x') modal.close();
  else if (k === 'q') changeQty(v, +w);
  else if (k === 'req') { state.prefill = state.products.find(p => p.id === v) || {}; location.hash = '#/encargos'; }
});

const refreshGrid = () => {
  const g = $('#grid');
  if (g) g.innerHTML = gridHtml();
};

document.addEventListener('input', e => {
  if (e.target.id === 'q') { state.f.q = e.target.value; refreshGrid(); }
});

document.addEventListener('change', e => {
  if (e.target.dataset.f) { state.f[e.target.dataset.f] = e.target.value; refreshGrid(); }
  if (e.target.id === 'ph' && e.target.files[0]) onPhoto(e.target.files[0]);
});

document.addEventListener('submit', async e => {
  e.preventDefault();
  const h = { ef: submitRequest, vf: submitSell, cf: submitOrder, gf: submitGrade }[e.target.id];
  if (!h) return;
  try {
    const fd = new FormData(e.target);
    const data = Object.fromEntries([...fd.entries()].filter(([, v]) => !(v instanceof File)));
    await h(data);
  } catch (err) {
    modal.open(`<h2>No se pudo completar</h2><p>${esc(err.message)}</p><button class="btn" data-a="x">Entendido</button>`);
  }
});

try {
  [state.products, state.settings] = await Promise.all([api('/api/products'), api('/api/settings')]);
  updateBadge();
  const thanks = location.pathname === '/gracias';
  if (thanks) history.replaceState(null, '', '/#/');
  await navigate();
  if (thanks) modal.open('<h2>¡Gracias!</h2><p>Estamos confirmando tu pago. Te contactaremos pronto.</p><button class="btn" data-a="x">Listo</button>');
} catch (err) {
  console.error('Error al iniciar la tienda:', err);
  $('#app').innerHTML = '<div class="em">No se pudo conectar con el servidor.</div>';
}
