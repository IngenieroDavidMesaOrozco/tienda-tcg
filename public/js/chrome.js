// Encabezado y pie de página (todo lo que rodea a las vistas)
import { state } from './state.js';
import { GAMES } from './games.js';
import { esc, $ } from './utils.js';

export function drawChrome() {
  const s = state.settings, h = location.hash || '#/';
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

  // Botón flotante de WhatsApp en la esquina inferior derecha
  let waBtn = document.getElementById('wa-float');
  if (waUrl) {
    if (!waBtn) {
      waBtn = document.createElement('a');
      waBtn.id = 'wa-float';
      waBtn.className = 'wa-float';
      waBtn.target = '_blank';
      waBtn.rel = 'noopener';
      waBtn.setAttribute('aria-label', 'Chatear por WhatsApp');
      waBtn.innerHTML = `<svg viewBox="0 0 32 32" width="30" height="30" fill="currentColor" aria-hidden="true"><path d="M16.004 2.667C8.64 2.667 2.667 8.64 2.667 16c0 2.352.616 4.648 1.787 6.672L2.667 29.333l6.832-1.792A13.27 13.27 0 0 0 16.004 29.333C23.368 29.333 29.333 23.36 29.333 16S23.368 2.667 16.004 2.667zm0 24.22a10.9 10.9 0 0 1-5.557-1.52l-.4-.237-4.053 1.064 1.082-3.952-.26-.412a10.896 10.896 0 0 1-1.674-5.83c0-6.012 4.892-10.903 10.903-10.903 6.01 0 10.9 4.891 10.9 10.903 0 6.01-4.89 10.887-10.94 10.887zm5.98-8.163c-.328-.164-1.94-.957-2.24-1.066-.3-.11-.52-.164-.738.164-.22.328-.848 1.066-1.04 1.285-.19.22-.383.246-.71.082-.328-.164-1.384-.51-2.636-1.627-.974-.868-1.632-1.94-1.823-2.268-.19-.328-.02-.505.143-.668.148-.147.328-.383.492-.574.164-.19.22-.328.328-.546.11-.22.055-.41-.027-.574-.082-.164-.738-1.778-1.01-2.435-.267-.64-.538-.553-.738-.563l-.63-.01c-.22 0-.574.082-.875.41-.3.328-1.148 1.122-1.148 2.735s1.175 3.172 1.34 3.39c.164.22 2.313 3.532 5.603 4.953.782.338 1.393.54 1.87.69.785.25 1.5.215 2.065.13.63-.094 1.94-.793 2.213-1.56.273-.765.273-1.42.19-1.558-.08-.137-.3-.22-.628-.383z"/></svg>`;
      document.body.appendChild(waBtn);
    }
    waBtn.href = waUrl;
    waBtn.hidden = false;
  } else if (waBtn) {
    waBtn.hidden = true;
  }

  // Barra de juegos: oculta Yu-Gi-Oh! o One Piece si están desactivados en Ajustes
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

window.addEventListener('scroll', () => {
  const headerEl = document.querySelector('header');
  if (!headerEl) return;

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
