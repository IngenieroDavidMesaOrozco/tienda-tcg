import { state, saveCart, cartCount } from '../state.js';
import { api } from '../api.js';
import { esc, cop, eff, toast, modal, $ } from '../utils.js';
import { payBoxHtml } from './requests.js';

const PAY = {
  nequi: 'Nequi',
  bancolombia: 'Bancolombia',
  llave: 'Llave',
  transferencia: 'Otra transferencia'
};

const PICKUP_STORE = 'Oriente TCG';
const PICKUP_ADDR = 'Calle 59 #38-55, Piso 2, Local 204, Portón del Tranvía';

const find = id => state.products.find(x => x.id === id && !x._extra);
const apiCart = () => state.apiCart || (state.apiCart = {});
const findApi = id => apiCart()[id];

export function addApiCardToCart(card) {
  if (!card?.id) return;
  const price = Number(card.priceCop ?? card.price ?? 5000);
  apiCart()[card.id] = {
    id: card.id,
    name: card.name || 'Carta',
    game: card.game || state.game || 'mtg',
    foil: Boolean(card.foil),
    price: price > 0 ? price : 5000,
    encargo: true,
    source: 'api'
  };
  state.cart[card.id] = (state.cart[card.id] || 0) + 1;
  saveCart();
  updateBadge();
  toast(`${card.name} agregada al carrito`);
  const b = $('#ncart');
  if (b) {
    b.classList.remove('bump');
    void b.offsetWidth;
    b.classList.add('bump');
  }
}

const waLink = (wa, text) => {
  let num = String(wa || '573122905164').replace(/\D/g, '');
  if (num.length === 10 && num.startsWith('3')) num = '57' + num;
  return num ? `https://wa.me/${num}?text=${encodeURIComponent(text)}` : '';
};

const cartItems = () => {
  const entries = Object.entries(state.cart || {});
  const valid = [];
  let changed = false;

  for (const [id, rawQty] of entries) {
    const q = Math.floor(Number(rawQty) || 0);
    if (q < 1) {
      delete state.cart[id];
      delete apiCart()[id];
      changed = true;
      continue;
    }

    const p = find(id);
    if (p) {
      valid.push({ p, q, encargo: false });
      continue;
    }

    const ext = findApi(id);
    if (ext) {
      valid.push({ p: ext, q, encargo: true });
      continue;
    }

    const prod = state.products.find(x => x.id === id && x._extra);
    if (prod) {
      const extFromProd = {
        id: prod.id,
        name: prod.name,
        game: prod.game || 'mtg',
        foil: Boolean(prod.foil),
        price: Number(eff(prod) || prod.price || 5000),
        encargo: true,
        source: 'api'
      };
      apiCart()[id] = extFromProd;
      valid.push({ p: extFromProd, q, encargo: true });
      continue;
    }

    delete state.cart[id];
    delete apiCart()[id];
    changed = true;
  }

  if (changed) {
    saveCart();
    updateBadge();
  }

  return valid;
};

const unitPrice = p => (p.stock !== undefined && !p.encargo ? eff(p) : Number(p.price || 0));
const total = it => it.reduce((a, x) => a + unitPrice(x.p) * x.q, 0);

const itemsHtml = it => it.map(x => {
  const maxNote = !x.encargo && x.q >= x.p.stock ? `, máximo disponible: ${x.p.stock}` : '';
  return `<div class="row"><span>${esc(x.p.name)}${x.p.foil ? ' <span class="m">(Foil)</span>' : ''}<br><span class="m">${cop(unitPrice(x.p))}${maxNote}</span></span><span><button type="button" class="btn g" data-a="q:${esc(x.p.id)}:-1">-</button> ${x.q} <button type="button" class="btn g" data-a="q:${esc(x.p.id)}:1">+</button></span></div>`;
}).join('');

function transferAccountsHtml(s = {}) {
  const nequi = s.nequi || '316 042 9565';
  const bancolombia = s.bancolombia || 'Consultar por WhatsApp';
  const llave = s.llave || '';
  return `
    <div class="card-item" style="padding:12px;border:1px solid var(--ln);border-radius:10px;margin:8px 0;background:rgba(255,255,255,.03)">
      <b>Cuentas para transferencia</b>
      <div class="m" style="margin-top:4px">
        Nequi: <b>${esc(nequi)}</b> · Bancolombia: <b>${esc(bancolombia)}</b>${llave ? ` · Llave: <b>${esc(llave)}</b>` : ''}
      </div>
    </div>`;
}

export const updateBadge = () => {
  const b = $('#ncart');
  if (b) b.textContent = 'Carrito (' + cartCount() + ')';
};

export function addToCart(id) {
  const p = find(id);
  if (!p) {
    const ext = state.products.find(x => x.id === id && x._extra);
    if (ext) return addApiCardToCart({ ...ext, priceCop: eff(ext) });
    return;
  }
  if ((state.cart[id] || 0) >= p.stock) return toast(`Solo hay ${p.stock} en stock de esta carta`);
  state.cart[id] = (state.cart[id] || 0) + 1;
  saveCart();
  updateBadge();
  toast(p.name + ' agregada al carrito');
  const b = $('#ncart');
  if (b) {
    b.classList.remove('bump');
    void b.offsetWidth;
    b.classList.add('bump');
  }
}

export function changeQty(id, d) {
  const p = find(id);
  const ext = !p ? findApi(id) : null;
  if (!p && !ext) {
    delete state.cart[id];
    delete apiCart()[id];
    saveCart();
    updateBadge();
    return openCart();
  }
  const n = (state.cart[id] || 0) + d;
  if (p && n > p.stock) return toast(`Solo hay ${p.stock} en stock de esta carta`);
  if (n <= 0) {
    delete state.cart[id];
    if (ext) delete apiCart()[id];
  } else {
    state.cart[id] = n;
  }
  saveCart();
  updateBadge();
  const it = cartItems();
  if (!it.length || !$('#cart-items')) return openCart();
  $('#cart-items').innerHTML = itemsHtml(it);
  $('#cart-total').textContent = cop(total(it));
}

export function openCart() {
  const hadEntries = Object.keys(state.cart || {}).length > 0;
  const it = cartItems();
  if (hadEntries && !it.length) {
    state.cart = {};
    state.apiCart = {};
    saveCart();
    updateBadge();
  }
  if (!it.length) {
    return modal.open('<h2>Carrito</h2><div class="em">Tu carrito está vacío.</div><button class="btn g" data-a="x">Cerrar</button>');
  }
  const s = state.settings || {};
  modal.open(`
    <h2>Tu pedido</h2>
    <div id="cart-items">${itemsHtml(it)}</div>
    <p><b>Total: <span id="cart-total">${cop(total(it))}</span></b></p>
    <p class="m" style="margin:6px 0 10px">
      Nota: el idioma, estado/condición, edición/set o espacios en el nombre pueden variar según disponibilidad.
    </p>
    ${payBoxHtml(s, 'nequi')}
    <form class="f" id="cf" novalidate>
      <div class="r"><label>Nombre<input name="name" required></label><label>Teléfono<input name="phone" required></label></div>
      <label>Correo<input name="email" type="email" required></label>
      ${transferAccountsHtml(s)}
      <div class="card-item" style="padding:12px;border:1px solid var(--ln);border-radius:10px;margin:8px 0;background:rgba(255,255,255,.03)">
        <b>Recogida en tienda: ${esc(PICKUP_STORE)}</b>
        <div class="m" style="margin-top:4px">${esc(PICKUP_ADDR)}</div>
      </div>
      <label>¿Desde dónde vas a transferir?
        <select name="pay">${Object.entries(PAY).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select>
      </label>
      <div style="margin-top:8px">
        <span style="display:block;margin-bottom:6px;font-weight:600">Pantallazo del comprobante (obligatorio - imagen o PDF)</span>
        <input id="cart-proof" name="proof" type="file" accept="image/*,.pdf" required style="position:fixed;left:-9999px;top:0;opacity:0">
        <button type="button" class="btn g" id="cart-proof-btn" style="width:100%;border-style:dashed;text-align:center">
          Seleccionar archivo (imagen o PDF)
        </button>
        <div id="cart-proof-name" class="m" style="margin-top:6px">Ningún archivo seleccionado (obligatorio).</div>
      </div>
      <p class="m">Debes adjuntar el comprobante de transferencia para confirmar el pedido.</p>
      <button type="submit" class="btn" id="cart-submit">Confirmar pedido e ir a WhatsApp</button>
      <button type="button" class="btn g" data-a="x">Seguir comprando</button>
    </form>`);
  fixModal();
}

function fixModal() {
  const md = document.getElementById('md');
  if (!md) return;
  md.onclick = null;
  if (!md.dataset.fixed) {
    md.dataset.fixed = '1';
    md.addEventListener('click', e => { if (e.target === md) modal.close(); });
  }
}

document.addEventListener('click', e => {
  if (e.target.closest('#cart-proof-btn')) {
    e.preventDefault();
    const input = document.getElementById('cart-proof');
    if (!input) return;
    try { input.showPicker(); } catch { input.click(); }
  } else if (e.target.closest('#cart-submit')) {
    e.preventDefault();
    document.getElementById('cf')?.requestSubmit();
  } else if (e.target.closest('#wa-link')) {
    e.preventDefault();
    window.open(e.target.closest('#wa-link').href, '_blank');
  }
});

document.addEventListener('change', e => {
  if (e.target.id !== 'cart-proof') return;
  const nameEl = document.getElementById('cart-proof-name');
  const btn = document.getElementById('cart-proof-btn');
  const file = e.target.files?.[0];
  if (nameEl) nameEl.textContent = file ? `Seleccionado: ${file.name}` : 'Ningún archivo seleccionado (obligatorio).';
  if (btn) btn.textContent = file ? 'Cambiar comprobante' : 'Seleccionar archivo (imagen o PDF)';
});

const readProof = file => new Promise((ok, no) => {
  if (!file) return ok(null);
  if (file.type === 'application/pdf') {
    if (file.size > 3e6) return no(new Error('El PDF pesa más de 3 MB. Mejor sube una captura de pantalla.'));
    const fr = new FileReader();
    fr.onload = () => ok({ name: file.name, data: fr.result });
    fr.onerror = () => no(new Error('No se pudo leer el archivo'));
    return fr.readAsDataURL(file);
  }
  if (!file.type.startsWith('image/')) return no(new Error('El comprobante debe ser una imagen o un PDF'));
  const im = new Image(), url = URL.createObjectURL(file);
  im.onload = () => {
    const k = Math.min(1, 1400 / Math.max(im.width, im.height)), c = document.createElement('canvas');
    c.width = im.width * k; c.height = im.height * k;
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    URL.revokeObjectURL(url);
    ok({ name: file.name, data: c.toDataURL('image/jpeg', 0.8) });
  };
  im.onerror = () => no(new Error('No se pudo leer la imagen'));
  im.src = url;
});

export async function submitOrder(d) {
  const name = (d.name || '').trim();
  const phone = (d.phone || '').trim();
  const email = (d.email || '').trim();

  if (!name || !phone || !email) {
    return toast('Por favor completa tus datos de contacto');
  }

  const proofFile = document.getElementById('cart-proof')?.files?.[0];
  if (!proofFile) {
    const nameEl = document.getElementById('cart-proof-name');
    if (nameEl) {
      nameEl.textContent = 'Debes adjuntar el pantallazo de la transferencia para continuar.';
      nameEl.style.color = '#fca5a5';
    }
    return toast('Debes adjuntar el comprobante de transferencia');
  }

  const sendBtn = document.querySelector('#cf button[type="submit"]');
  const idle = sendBtn?.textContent;
  if (sendBtn) { sendBtn.disabled = true; sendBtn.textContent = 'Enviando pedido...'; }

  try {
    const proof = await readProof(proofFile);
    if (!proof?.data || typeof proof.data !== 'string' || proof.data.length > 8e6) {
      throw new Error('El comprobante no es válido o excede el tamaño permitido.');
    }

    const items = Object.entries(state.cart).map(([id, qty]) => {
      const ext = findApi(id);
      if (ext) {
        return { id, qty, encargo: true, source: 'api', game: ext.game, name: ext.name, price: ext.price };
      }
      const prod = state.products.find(x => x.id === id && x._extra);
      if (prod) {
        return {
          id,
          qty,
          encargo: true,
          source: 'api',
          game: prod.game || 'mtg',
          name: prod.name,
          price: Number(eff(prod) || prod.price || 5000)
        };
      }
      return { id, qty };
    });

    const summary = items.map(i => {
      const p = find(i.id);
      const label = p ? `${i.qty}x ${p.name}${p.foil ? ' (Foil)' : ''}` : `${i.qty}x ${i.name || i.id}`;
      return i.encargo ? `${label} [ENCARGO]` : label;
    }).join(', ');

    const encargosSummary = items
      .filter(i => i.encargo)
      .map(i => `${i.qty}x ${i.name || i.id}`)
      .join(', ');

    const methodLabel = PAY[d.pay] || 'Transferencia';
    const r = await api('/api/orders', 'POST', {
      cust: { name, phone, email, city: PICKUP_STORE, addr: PICKUP_ADDR, pickup: true },
      pay: d.pay || 'transferencia',
      items,
      proof
    });
    if (r?.error) throw new Error(r.error);

    state.cart = {};
    state.apiCart = {};
    saveCart();
    updateBadge();
    state.products = await api('/api/products');
    const s = state.settings;
    const encargoLine = encargosSummary
      ? `\nENCARGO: ${encargosSummary}`
      : '';
    const msg = `Hola, acabo de hacer el pedido *${r.id}* por *${cop(r.total)}*.\n` +
      `Método: *${methodLabel}*\n` +
      `Productos: ${summary}\n` +
      `Cliente: ${name} (${phone})\n` +
      `Recogida: ${PICKUP_STORE} - ${PICKUP_ADDR}${encargoLine}\n\n` +
      'Ya subí el comprobante en la página. Quedo atento a la confirmación.';
    const waUrl = waLink(s.wa, msg);

    modal.open(`
      <h2>Pedido #${esc(r.id)} listo</h2>
      <p>Total: <b>${cop(r.total)}</b> por <b>${esc(methodLabel)}</b>.</p>
      <p class="m">Recogida en <b>${esc(PICKUP_STORE)}</b> (${esc(PICKUP_ADDR)}).</p>
      <p class="m">Recibimos tu comprobante. <b>Último paso:</b> avísanos por WhatsApp para coordinar la entrega.</p>
      ${waUrl ? `<p><a class="btn" id="wa-link" href="${esc(waUrl)}" target="_blank" rel="noopener">Abrir WhatsApp</a></p><p class="m">Si no se abrió solo, toca el botón de arriba.</p>` : ''}
      <button class="btn g" data-a="x">Cerrar</button>`);

    fixModal();
    if (waUrl) { const w = window.open(waUrl, '_blank'); if (w) w.opener = null; }
  } catch (err) {
    toast(err?.message || 'No se pudo enviar el pedido');
    throw err;
  } finally {
    if (sendBtn?.isConnected) { sendBtn.disabled = false; sendBtn.textContent = idle; }
  }
}
