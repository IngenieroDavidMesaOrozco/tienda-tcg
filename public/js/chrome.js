// Encabezado y pie de página (todo lo que rodea a las vistas)
import { state } from './state.js';
import { GAMES } from './games.js';
import { esc, $ } from './utils.js';

export function drawChrome() {
  const s = state.settings || {}, h = location.hash || '#/';
  let waNum = String(s.wa || '').replace(/\D/g, '');
  if (waNum.length === 10 && waNum.startsWith('3')) waNum = '57' + waNum;
  const waUrl = waNum ? `https://wa.me/${waNum}` : '';

  // Actualiza solo el título de la pestaña sin duplicar "TCG" ni borrar el logo del header
  const storeName = (s.store || 'Oriente TCG').trim();
  document.title = storeName.toLowerCase().includes('tcg') ? storeName : `${storeName} TCG`;

  const b = $('#bn');
  if (b) {
    b.hidden = !s.banner;
    b.textContent = s.banner || '';
  }

  // Muestra/oculta el botón de encargos según el panel admin
  document.querySelectorAll('nav a').forEach(a => {
    if (a.dataset.r === 'encargos') a.hidden = s.showEncargos === '0';
    a.classList.toggle('on', h === '#/' + a.dataset.r || (a.dataset.r === '' && h === '#/'));
  });

  // Agrega dinámicamente el enlace de "Gradeo" en nav (ya sin WhatsApp arriba)
  const nav = document.querySelector('nav');
  if (nav) {
    let gLink = document.getElementById('nav-grade');
    if (!gLink) {
      gLink = document.createElement('a');
      gLink.id = 'nav-grade';
      gLink.href = '#/gradear';
      gLink.dataset.r = 'gradear';
      gLink.textContent = 'Gradear';
      nav.appendChild(gLink);
    }
    gLink.hidden = s.showGrade === '0';
    gLink.classList.toggle('on', h === '#/gradear');

    // Si existía el enlace viejo de WhatsApp en el menú, lo elimina
    document.getElementById('nav-wa')?.remove();
  }

  // Elimina cualquier botón flotante de WhatsApp si existía
  document.querySelectorAll('#wa-float, .wa-float').forEach(el => el.remove());

  // Barra de juegos (si existe #strip en el DOM)
  const strip = $('#strip');
  if (strip) {
    strip.innerHTML = Object.entries(GAMES)
      .filter(([k]) => {
        if (k === 'ygo' && s.showYgo === '0') return false;
        if (k === 'op' && s.showOp === '0') return false;
        return true;
      })
      .map(([k, g]) => `<a href="#/juego/${k}" style="--c:${g.color}" class="${h === '#/juego/' + k ? 'on' : ''}">${g.short}</a>`)
      .join('');
  }

  // Si en algún momento vuelve a existir #ft, lo llena sin romper el nuevo footer de index.html
  const ft = $('#ft');
  if (ft) {
    ft.innerHTML = `
      <div><b>${esc(storeName)}</b><br>Precios en pesos colombianos (COP)</div>
      <div>${waUrl ? `<a href="${esc(waUrl)}" target="_blank" rel="noopener" style="color:inherit;text-decoration:underline">WhatsApp ${esc(s.wa)}</a><br>` : ''}Pagos por transferencia (Nequi / Bancolombia)<br><span class="m">Imágenes y datos de Magic: Scryfall. Magic: The Gathering es marca de Wizards of the Coast.</span></div>`;
  }
}

// Ocultar el header al bajar y mostrarlo al subir
let lastScrollY = window.scrollY;
const headerEl = document.querySelector('header');

if (headerEl) {
  window.addEventListener('scroll', () => {
    const currentScrollY = window.scrollY;

    if (currentScrollY < 80) {
      headerEl.classList.remove('header-hidden');
    } else if (currentScrollY > lastScrollY) {
      headerEl.classList.add('header-hidden');
    } else {
      headerEl.classList.remove('header-hidden');
    }

    lastScrollY = currentScrollY;
  }, { passive: true });
}
