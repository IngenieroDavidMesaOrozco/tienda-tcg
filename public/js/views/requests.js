import { api } from '../api.js';
import { state } from '../state.js';
import { GAMES } from '../games.js';
import { esc, cop, modal, toast } from '../utils.js';

const waLink = (wa, text) => {
  let num = String(wa || '').replace(/\D/g, '');
  if (num.length === 10 && num.startsWith('3')) num = '57' + num;
  return num ? `https://wa.me/${num}?text=${encodeURIComponent(text)}` : '';
};

const resolveWaNumber = (s = {}) => {
  const direct = s.wa || s.whatsapp || s.phone || '';
  if (direct) return direct;
  const footerHref = document.querySelector('.footer-links a[href*="wa.me"], a[href*="wa.me"]')?.getAttribute('href') || '';
  const match = footerHref.match(/wa\.me\/(\d+)/);
  return match ? match[1] : '';
};

export function payBoxHtml(s = {}, method = 'nequi') {
  const nequi = String(s.nequi || '').trim();
  const bancolombia = String(s.bancolombia || '').trim();
  const llave = String(s.llave || '').trim();
  const bank = String(s.bank || '').trim();

  const row = (icon, label, val) => `
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:6px;flex-wrap:wrap">
      <span>${icon} <b>${label}:</b> ${esc(val)}</span>
      <button type="button" class="btn g" style="padding:4px 10px;font-size:12px" data-copy="${esc(val)}">Copiar</button>
    </div>`;

  let body = '';
  if (method === 'nequi') {
    body = nequi ? row('🟣', 'Nequi', nequi) : '<p class="m" style="margin:0">No hay número de Nequi configurado en Ajustes.</p>';
  } else if (method === 'bancolombia') {
    body = bancolombia ? row('🟡', 'Bancolombia', bancolombia) : '<p class="m" style="margin:0">No hay cuenta Bancolombia configurada en Ajustes.</p>';
  } else if (method === 'llave') {
    body = llave ? row('🔑', 'Llave', llave) : '<p class="m" style="margin:0">No hay Llave configurada en Ajustes.</p>';
  } else {
    body = [
      nequi ? row('🟣', 'Nequi', nequi) : '',
      bancolombia ? row('🟡', 'Bancolombia', bancolombia) : '',
      llave ? row('🔑', 'Llave', llave) : ''
    ].join('');
  }

  const label = {
    nequi: 'Nequi',
    bancolombia: 'Bancolombia',
    llave: 'Llave',
    transferencia: 'Todas las cuentas'
  }[method] || 'Transferencia';

  return `<div class="card-item" data-paybox style="padding:14px;border:1px solid var(--ln);border-radius:10px;margin-bottom:12px;background:rgba(255,255,255,.03)">
    <b style="display:block;margin-bottom:8px">Datos para transferencia (${esc(label)})</b>
    ${body || '<p class="m" style="margin:0">Pide los datos de transferencia por WhatsApp.</p>'}
    ${bank ? `<p class="m" style="margin:6px 0 0;white-space:pre-line">${esc(bank)}</p>` : ''}
  </div>`;
}

// Botón de copiar en 1 clic
document.addEventListener('click', e => {
  const btn = e.target.closest('[data-copy]');
  if (!btn) return;
  navigator.clipboard?.writeText(btn.dataset.copy).then(() => {
    toast('Copiado: ' + btn.dataset.copy);
  }).catch(() => {
    toast('Copia manualmente: ' + btn.dataset.copy);
  });
});

// Cambia el recuadro de datos al instante al elegir Nequi / Bancolombia / Llave
document.addEventListener('change', e => {
  if (e.target.name !== 'pay') return;
  const form = e.target.closest('form');
  const box = (form?.parentElement || document).querySelector('[data-paybox]');
  if (!box) return;
  box.outerHTML = payBoxHtml(state.settings, e.target.value);
});

const gopts = v => Object.entries(GAMES)
  .filter(([k]) => {
    if (k === 'ygo' && state.settings.showYgo === '0') return false;
    if (k === 'op' && state.settings.showOp === '0') return false;
    return true;
  })
  .map(([k, g]) => `<option value="${k}"${k == v ? ' selected' : ''}>${g.short}</option>`).join('');

export const requestsView = () => {
  if (state.settings.showEncargos === '0') {
    return `<section class="ghero" style="--c:#0e8fb0"><h1>Encargos</h1><p>En este momento los encargos están deshabilitados temporalmente.</p></section>`;
  }
  const p = state.prefill || {};
  const min = 10000; // Valor fijo e inmodificable
  state.prefill = {};
  const s = state.settings;
  return `
    <section class="ghero" style="--c:#0e8fb0">
      <h1>Encargos</h1>
      <p>¿Carta agotada o fuera del catálogo? Dinos cuál quieres, transfiere el abono fijo de <b>${cop(min)}</b> por Nequi, Bancolombia o Llave, adjunta el pantallazo y confírmalo por WhatsApp.</p>
    </section>
    <div class="sec">${payBoxHtml(s, 'nequi')}</div>
    <form class="sec f" id="ef">
      <div class="r">
        <label>Juego<select name="game">${gopts(p.game)}</select></label>
        <label>Carta o producto<input name="name" required value="${esc(p.name || '')}"></label>
      </div>
      <div class="r">
        <label>Set o edición<input name="set" value="${esc(p.set || '')}"></label>
        <label>Cantidad<input name="qty" type="number" min="1" value="1" required></label>
      </div>
      <div class="r">
        <label>Tu nombre<input name="who" required></label>
        <label>WhatsApp<input name="contact" required></label>
      </div>
      <label>Notas (foil, idioma, condición)<textarea name="note" rows="3"></textarea></label>
      <div class="r">
        <label>Valor fijo del encargo (no modificable)
          <input type="text" value="${cop(min)}" readonly disabled style="opacity:.85;cursor:not-allowed;font-weight:700">
          <input name="deposit" type="hidden" value="${min}">
        </label>
        <label>¿Desde dónde vas a abonar?
          <select name="pay">
            <option value="nequi">Nequi</option>
            <option value="bancolombia">Bancolombia</option>
            <option value="llave">Llave</option>
            <option value="transferencia">Otra transferencia</option>
          </select>
        </label>
      </div>
      <label style="display:block">Pantallazo del comprobante (obligatorio · imagen o PDF)
        <input name="proof" type="file" accept="image/*,.pdf" required
          style="width:100%;margin-top:6px;padding:10px;border:1px dashed var(--ln);border-radius:10px;background:rgba(255,255,255,.04);color:inherit;cursor:pointer">
      </label>
      <button class="btn">Enviar encargo e ir a WhatsApp</button>
    </form>`;
};

export async function submitRequest(d) {
  const proofInput = document.querySelector('#ef input[name="proof"]');
  if (!proofInput?.files?.length) {
    throw new Error('Debes adjuntar el pantallazo de la transferencia para continuar.');
  }

  d.deposit = 10000;

  const r = await api('/api/requests', 'POST', d);
  const s = state.settings || {};
  const gName = GAMES[d.game]?.short || d.game || '';
  const payName = {
    nequi: 'Nequi',
    bancolombia: 'Bancolombia',
    llave: 'Llave',
    transferencia: 'Transferencia'
  }[d.pay] || d.pay;

  const msg =
    `Hola, acabo de hacer un *encargo* (Ref: *${r.id}*).\n` +
    `Carta: ${d.qty}x ${d.name} (${gName}${d.set ? ' - ' + d.set : ''})\n` +
    `Cliente: ${d.who} (${d.contact})\n` +
    `Abono fijo por *${payName}*: *${cop(10000)}*\n\n` +
    `📸 Ya adjunté el pantallazo de la transferencia, te lo envío aquí para confirmar el encargo.`;

  const waNum = resolveWaNumber(s);
  const waUrl = waLink(waNum, msg);

  location.hash = '#/';
  setTimeout(() => {
    modal.open(`
      <h2>Encargo #${esc(r.id)} recibido</h2>
      <p>Abono fijo: <b>${cop(10000)}</b> por <b>${esc(payName)}</b>.</p>
      <p class="m"><b>Paso final:</b> Envía el mismo pantallazo al WhatsApp de la tienda:</p>
      ${waUrl
        ? `<p><a class="btn" href="${esc(waUrl)}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation(); window.open(this.href, '_blank', 'noopener,noreferrer'); return false;">Enviar pantallazo por WhatsApp</a></p>`
        : `<p class="m" style="color:#fca5a5">No hay un número de WhatsApp configurado en Ajustes.</p>`}
      <button type="button" class="btn g" data-a="x">Listo</button>`);
  }, 0);
}

export const gradeView = () => {
  const s = state.settings;
  if (s.showGrade === '0') {
    return `<section class="ghero" style="--c:#f59e0b"><h1>Gradea tus cartas</h1><p>Este servicio está deshabilitado temporalmente.</p></section>`;
  }
  const info = s.gradeText || '• Cartas en buen estado (NM/LP recomendadas)\n• Envío seguro en sleeve y toploader\n• Escríbenos por WhatsApp para cotizar tu envío a gradeo.';
  return `
    <section class="ghero" style="--c:#f59e0b">
      <h1>Gradea tus cartas</h1>
      <p>Envía tus cartas a certificar con nosotros de forma segura.</p>
    </section>
    <div class="sec">
      <h3>Requisitos e información</h3>
      <p style="white-space:pre-line;line-height:1.6">${esc(info)}</p>
      <form class="f" id="gf" style="margin-top:16px">
        <div class="r">
          <label>Tu nombre<input name="who" required></label>
          <label>WhatsApp<input name="contact" required></label>
        </div>
        <div class="r">
          <label>Cantidad de cartas<input name="qty" type="number" min="1" value="1" required></label>
          <label>Juego<select name="game">${gopts('mtg')}</select></label>
        </div>
        <label>Cartas que quieres gradear / comentarios<textarea name="note" rows="3" placeholder="Ej: Charizard ex, Black Lotus..." required></textarea></label>
        <button class="btn">Enviar solicitud por WhatsApp</button>
      </form>
    </div>`;
};

export async function submitGrade(d) {
  const s = state.settings;
  const gName = GAMES[d.game]?.short || d.game || '';
  const msg = `Hola, quiero *mandar a gradear* cartas:\nNombre: ${d.who}\nContacto: ${d.contact}\nJuego: ${gName}\nCantidad: ${d.qty}\nDetalles: ${d.note}`;
  const waUrl = waLink(resolveWaNumber(s), msg);
  if (waUrl) {
    window.open(waUrl, '_blank', 'noopener');
    modal.open(`<h2>Solicitud lista</h2><p>Te redirigimos a WhatsApp para coordinar el gradeo de tus cartas.</p><button class="btn" data-a="x">Listo</button>`);
  } else {
    modal.open(`<h2>Falta configurar WhatsApp</h2><p>El administrador aún no ha configurado el número de WhatsApp de la tienda.</p><button class="btn" data-a="x">Cerrar</button>`);
  }
}
