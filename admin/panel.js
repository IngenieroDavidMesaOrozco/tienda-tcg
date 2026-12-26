// Lógica del panel: carga datos, filtra, pagina inventario,
// previsualiza cartas, sube imágenes, importa CSV y notifica por WhatsApp.

import { api } from '/js/api.js';
import { $, esc, cop, toast, modal } from '/js/utils.js';
import { render, productForm } from './tabs.js';

const S = {
  products: [],
  orders: [],
  requests: [],
  offers: [],
  settings: {},
  pricing: { cond: {} },
  tab: 'inv',
  q: '',
  gf: 'all',
  ff: 'all',
  showDone: false,
  page: 1,
  per: 24
};

const draw = () => {
  const active = document.activeElement?.id;
  const pos = active === 'inv-q'
    ? document.activeElement.selectionStart
    : null;

  $('#app').innerHTML = render(S);

  if (active === 'inv-q') {
    const inp = $('#inv-q');
    if (inp) {
      inp.focus();
      if (pos != null) inp.setSelectionRange(pos, pos);
    }
  }
};

async function load() {
  [
    S.products,
    S.orders,
    S.requests,
    S.offers,
    S.settings,
    S.pricing
  ] = await Promise.all(
    ['products', 'orders', 'requests', 'offers', 'settings', 'pricing']
      .map(c => api('/api/admin/' + c))
  );

  draw();
}

const put = (col, id, body) =>
  api(`/api/admin/${col}/${id}`, 'PUT', body);

const guard = fn => async (...a) => {
  try {
    await fn(...a);
  } catch (e) {
    console.error('[Panel Error]:', e);
    if (e.status === 401) location.reload();
    else toast('Error: ' + (e.message || 'No se pudo completar la acción'));
  }
};

// Convierte un archivo de imagen a Data URL (base64)
const readFileAsDataURL = file => new Promise((resolve, reject) => {
  const r = new FileReader();
  r.onload = () => resolve(r.result);
  r.onerror = () => reject(new Error('No se pudo leer la imagen'));
  r.readAsDataURL(file);
});

// Limpia el teléfono y arma el enlace de WhatsApp
const waLink = (phone, text) => {
  let num = String(phone || '').replace(/\D/g, '');
  if (!num) return null;
  if (num.length === 10 && num.startsWith('3')) {
    num = '57' + num;
  }
  return `https://wa.me/${num}?text=${encodeURIComponent(text)}`;
};

// Doble validación para acciones sensibles del administrador
const doubleConfirm = (msg1, msg2) => {
  if (!window.confirm(msg1)) return false;
  if (!window.confirm(msg2)) return false;
  return true;
};

const safeProofSrc = src => {
  if (typeof src !== 'string') return '';
  const s = src.trim();
  if (/^data:(image\/(jpeg|jpg|png|webp|gif)|application\/pdf);base64,/i.test(s)) return s;
  if (/^(\/|https?:\/\/)/i.test(s)) return s;
  return '';
};

// Búsqueda del inventario
document.addEventListener('input', e => {
  if (e.target.id === 'inv-q') {
    S.q = e.target.value;
    S.page = 1;
    draw();
  }
});

// Selección y lectura de imágenes / cambios en tabla
document.addEventListener('change', guard(async e => {
  if (e.target.id === 'pf-img-file') {
    const file = e.target.files?.[0];
    if (!file) return;

    const isImage = file.type.startsWith('image/') || /\.(jpe?g|png|webp|avif|gif)$/i.test(file.name);
    if (!isImage) {
      e.target.value = '';
      return toast('Este campo es solo para la imagen del producto. Para subir un CSV usa la pestaña de Importar.');
    }

    if (file.size > 5 * 1024 * 1024) {
      e.target.value = '';
      return toast('La imagen no puede superar los 5 MB');
    }

    const dataUrl = await readFileAsDataURL(file);

    const hid = document.getElementById('pf-img-val')
      || e.target.closest('form')?.querySelector('[name="img"]');
    if (hid) hid.value = dataUrl;

    const prev = document.getElementById('pf-img-preview');
    if (prev) {
      prev.src = dataUrl;
      prev.style.display = 'block';
    }

    const label = document.getElementById('pf-img-name');
    if (label) label.textContent = file.name;

    toast('Imagen cargada correctamente');
    return;
  }

  const s = e.target.dataset.s;
  if (!s) return;

  const [k, id] = s.split(':');

  if (k === 'per') {
    S.per = +e.target.value || 24;
    S.page = 1;
    draw();
    return;
  }

  if (k === 'orders') {
    const nextStatus = e.target.value;
    const order = S.orders.find(x => x.id === id);
    const prevStatus = order?.status || 'pendiente';
    if (nextStatus !== prevStatus) {
      const impact = nextStatus === 'cancelado'
        ? 'Si estaba pagado, se devolverá el stock al inventario una sola vez.'
        : nextStatus === 'pagado'
          ? 'Se descontará el stock del inventario.'
          : 'Se actualizará el estado del pedido.';
      const ok = doubleConfirm(
        `Validación 1/2: ¿Cambiar el pedido ${id} de "${prevStatus}" a "${nextStatus}"?`,
        `Validación 2/2: Confirmar "${nextStatus}" para ${order?.cust?.name || id}. ${impact}`
      );
      if (!ok) {
        e.target.value = prevStatus;
        return;
      }
    }
    await put('orders', id, { status: nextStatus });
  } else if (k === 'offer') {
    await put('offers', id, { offer: +e.target.value, status: 'ofertada' });
  } else if (k === 'quote') {
    await put('requests', id, { quote: +e.target.value });
  } else if (k === 'deposit') {
    await put('requests', id, { depositStatus: e.target.value });
  } else {
    await put(k, id, { status: e.target.value });
  }

  await load();
  toast('Guardado');
}));

// Acciones de los botones del panel
document.addEventListener('click', guard(async e => {
  const el = e.target.closest('[data-a]');
  if (!el) return;

  const [k, a, b] = el.dataset.a.split(':');

  if (k === 'pick-img') {
    document.getElementById('pf-img-file')?.click();
  }
  else if (k === 't') { S.tab = a; S.showDone = false; draw(); }
  else if (k === 'done') { S.showDone = a === '1'; draw(); }
  else if (k === 'gf') { S.gf = a; S.page = 1; draw(); }
  else if (k === 'ff') { S.ff = a; S.page = 1; draw(); }
  else if (k === 'pg') {
    S.page = Math.max(1, +a || 1);
    draw();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }
  else if (k === 'proof') {
    const o = S.orders.find(x => x.id === a);
    const raw = o?.proof;
    const candidate = typeof raw === 'string' ? raw : raw?.data || raw?.url || '';
    const safeSrc = safeProofSrc(candidate);
    const name = typeof raw === 'object' ? (raw?.name || `comprobante-${a}`) : `comprobante-${a}`;
    if (!safeSrc) return toast('Este pedido no tiene comprobante adjunto');
    const isPdf = /^data:application\/pdf/i.test(safeSrc) || /\.pdf(\?|$)/i.test(name) || /\.pdf(\?|$)/i.test(safeSrc);
    modal.open(
      `<h2>Comprobante - ${esc(name)}</h2>` +
      (isPdf
        ? `<iframe src="${esc(safeSrc)}" style="width:100%;height:70vh;border:1px solid var(--ln);border-radius:10px;background:#fff"></iframe>`
        : `<img src="${esc(safeSrc)}" alt="${esc(name)}" style="max-width:100%;max-height:70vh;object-fit:contain;border-radius:10px;display:block;margin:0 auto">`) +
      `<div style="margin-top:12px;display:flex;gap:8px;justify-content:flex-end">` +
      `<a class="btn g" href="${esc(safeSrc)}" download="${esc(name)}">Descargar</a>` +
      `<button type="button" class="btn" data-a="x">Cerrar</button>` +
      `</div>`
    );
  }
  else if (k === 'prev') {
    const p = S.products.find(x => x.id === a);
    if (!p?.img) return;

    const twin = S.products.find(x =>
      x.id !== p.id &&
      x.name === p.name &&
      x.set === p.set &&
      Boolean(x.foil) !== Boolean(p.foil)
    );

    const fmt = x =>
      `<div style="padding:10px 14px;border:1px solid var(--ln);border-radius:10px;min-width:145px;background:rgba(255,255,255,.03)">` +
      `<b>${x.foil ? '✨ Foil' : 'Normal'}</b><br>` +
      `<span style="font-size:15px">${x.price ? cop(x.price) : 'sin precio'}</span>` +
      (x.usd ? `<br><span class="m">$${x.usd.toFixed(2)} USD</span>` : '') +
      `<br><span class="m">Stock: ${x.stock}</span>` +
      `</div>`;

    modal.open(
      `<div class="card-preview">` +
      `<img src="${esc(p.img)}" alt="${esc(p.name)}">` +
      `<div><b>${esc(p.name)}</b><br><span class="m">${esc(p.set || '')}${p.num ? ' #' + esc(p.num) : ''}</span></div>` +
      `<div style="display:flex;gap:10px;flex-wrap:wrap;justify-content:center">` +
      fmt(p) + (twin ? fmt(twin) : '') +
      `</div>` +
      `<button type="button" class="btn g" data-a="x">Cerrar</button>` +
      `</div>`
    );
  }
  else if (k === 'wa') {
    let url = null;

    if (a === 'orders') {
      const o = S.orders.find(x => x.id === b);
      if (!o) return;
      const name = o.cust?.name || o.name || '';
      const phone = o.cust?.phone || o.phone || o.contact || '';
      const items = (o.items || []).map(i => `${i.qty || 1}x ${i.name}`).join(', ');
      const msg = `Hola ${name}, te escribimos sobre tu pedido (${items}) por ${cop(o.total)}.\nEstado actual: *${(o.status || 'pendiente').toUpperCase()}*.`;
      url = waLink(phone, msg);
    } else if (a === 'requests') {
      const r = S.requests.find(x => x.id === b);
      if (!r) return;
      const name = r.who || r.name || '';
      const phone = r.contact || r.phone || '';
      const quote = Number(r.quote) || 0;
      const deposit = Number(r.deposit) || 0;
      const balance = Math.max(0, quote - deposit);
      const msg =
        `Hola ${name}, actualización de tu encargo: *${r.qty || 1}x ${r.name || ''}*.\n` +
        `Estado: *${(r.status || 'nuevo').toUpperCase()}*\n` +
        `Abono: *${cop(deposit)}*` +
        (quote ? `\nCotización: *${cop(quote)}*\nSaldo pendiente: *${cop(balance)}*` : '');
      url = waLink(phone, msg);
    } else if (a === 'offers') {
      const f = S.offers.find(x => x.id === b);
      if (!f) return;
      const name = f.who || f.name || '';
      const phone = f.contact || f.phone || '';
      const msg = `Hola ${name}, sobre la carta que nos ofreciste (*${f.name || ''}*):\nEstado: *${(f.status || 'ofertada').toUpperCase()}*` +
        (f.offer ? `\nNuestra oferta es de: *${cop(f.offer)}*.` : '') +
        `\n¿Te interesa?`;
      url = waLink(phone, msg);
    }

    if (!url) return toast('Este registro no tiene un número de WhatsApp válido');
    window.open(url, '_blank');
  }
  else if (k === 'x') modal.close();
  else if (k === 'edit') modal.open(productForm(S.products.find(p => p.id === a), a));
  else if (k === 'stk') {
    const p = S.products.find(x => x.id === a);
    const nextStock = Math.max(0, Number(p?.stock || 0) + Number(b || 0));
    if (nextStock === 0 && !doubleConfirm(
      `Validación 1/2: ¿Dejar el stock de "${p?.name}" en 0?`,
      `Validación 2/2: Confirmar stock 0 para "${p?.name}" (dejará de verse en tienda).`
    )) return;
    await put('products', a, { stock: nextStock });
    await load();
  }
  else if (k === 'del') {
    if (el.dataset.c !== '1') {
      el.dataset.c = '1';
      el.textContent = '¿Seguro?';
      return;
    }
    if (!window.confirm('Validación 2/2: ¿Confirmas eliminar este registro permanentemente?')) {
      el.dataset.c = '';
      el.textContent = 'Borrar';
      return;
    }
    await api(`/api/admin/${a}/${b}`, 'DELETE');
    await load();
    toast('Eliminado');
  }
  else if (k === 'delall') {
    if (!S.products.length) return toast('El inventario ya está vacío');
    modal.open(`
      <div style="text-align:center;padding:16px 12px 8px;max-width:360px;margin:0 auto">
        <div style="width:52px;height:52px;margin:0 auto 14px;border-radius:50%;background:rgba(239,68,68,.12);border:1px solid rgba(239,68,68,.3);display:flex;align-items:center;justify-content:center;color:#f87171">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M3 6h18"/>
            <path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/>
            <path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/>
            <line x1="10" y1="11" x2="10" y2="17"/>
            <line x1="14" y1="11" x2="14" y2="17"/>
          </svg>
        </div>
        <h2 style="margin:0 0 8px;font-size:1.3rem;color:#fff">¿Eliminar todo el inventario?</h2>
        <p class="m" style="margin:0 0 22px;font-size:.92rem;line-height:1.5">
          Se borrarán los <b style="color:#f8fafc">${S.products.length} productos</b> registrados.
        </p>
        <div style="display:grid;grid-template-columns:1fr 1fr;gap:10px">
          <button type="button" class="btn g" data-a="x" style="width:100%;justify-content:center;padding:11px;border-radius:10px">Cancelar</button>
          <button type="button" data-a="delall-ok:${esc(a || 'products')}"
            style="width:100%;padding:11px;border-radius:10px;border:1px solid rgba(239,68,68,.45);background:#dc2626;color:#fff;font-weight:600;cursor:pointer;box-shadow:0 4px 14px rgba(220,38,38,.35)">
            Eliminar todo
          </button>
        </div>
      </div>
    `);
  }
  else if (k === 'delall-ok') {
    if (!window.confirm(`Validación 2/2: ¿Seguro que deseas borrar TODOS los ${S.products.length} productos?`)) return;
    await api(`/api/admin/${a || 'products'}`, 'DELETE');
    modal.close();
    S.page = 1;
    await load();
    toast('Todos los registros fueron eliminados');
  }
  else if (k === 'rate') {
    await api('/api/admin/refresh/rate', 'POST', {});
    await load();
    toast('TRM actualizada');
  }
  else if (k === 'prices') {
    toast('Actualizando precios desde Card Kingdom / Scryfall...');
    const r = await api('/api/admin/refresh/prices', 'POST', {});
    await load();
    toast(r.updated + ' precios actualizados');
  }
  else if (k === 'out') {
    await api('/api/logout', 'POST', {});
    location.reload();
  }
}));

// Guardar formularios
document.addEventListener('submit', guard(async e => {
  e.preventDefault();
  const d = Object.fromEntries(new FormData(e.target));

  if (e.target.id === 'pf') {
    if (!(d.name || '').trim()) {
      return toast('Escribe el nombre del producto antes de guardar');
    }

    const imgVal = document.getElementById('pf-img-val')?.value || d.img || '';
    const id = e.target.dataset.id || 'p' + Date.now().toString(36);
    const game = ['mtg', 'pkm', 'ygo', 'op'].includes(d.game) ? d.game : 'mtg';
    const prev = S.products.find(x => x.id === e.target.dataset.id);

    if (prev && prev.game !== game && !doubleConfirm(
      `Validación 1/2: ¿Cambiar el juego de "${prev.name}" de ${prev.game} a ${game}?`,
      `Validación 2/2: Confirmar mover "${prev.name}" a la categoría ${game}.`
    )) return;

    await put('products', id, {
      game,
      cat: d.cat,
      name: (d.name || '').trim(),
      set: (d.set || '').trim(),
      num: (d.num || '').trim(),
      lang: (d.lang || 'EN').trim(),
      cond: d.cond || 'NM',
      img: imgVal,
      foil: d.foil === '1',
      usd: d.usd === '' || d.usd == null ? null : Number(d.usd),
      manual: Number(d.manual) || 0,
      disc: Number(d.disc) || 0,
      stock: Math.max(0, Number(d.stock) || 0)
    });
    modal.close();
  } else if (e.target.id === 'imf') {
    const csvFile = e.target.file?.files?.[0];
    if (!csvFile) {
      return toast('Selecciona un archivo .csv antes de importar');
    }

    toast('Importando, puede tardar un par de minutos...');
    const r = await api('/api/admin/import', 'POST', {
      csv: await csvFile.text(),
      game: d.game,
      mode: d.mode
    });
    await load();
    return modal.open(
      `<h2>Importación lista</h2><p>${r.created} cartas nuevas y ${r.updated} actualizadas (${r.source}).</p>` +
      (r.warnings.length
        ? '<p class="m">Avisos:<br>' +
          r.warnings.slice(0, 8).map(w => w.replace(/</g, '&lt;')).join('<br>') +
          (r.warnings.length > 8 ? '<br>y ' + (r.warnings.length - 8) + ' más' : '') +
          '</p>'
        : '') +
      '<button class="btn" data-a="x">Listo</button>'
    );
  } else if (e.target.id === 'prf') {
    if (!doubleConfirm(
      'Validación 1/2: ¿Guardar los nuevos parámetros de precios y dólar?',
      'Validación 2/2: Esto afectará el cálculo de precios en el catálogo.'
    )) return;
    await api('/api/admin/pricing', 'PUT', {
      mode: d.mode,
      manualRate: d.manualRate,
      margin: d.margin,
      round: d.round,
      cond: Object.fromEntries(
        ['NM', 'LP', 'MP', 'HP', 'DMG'].map(k => [k, Number(d['c_' + k]) / 100])
      )
    });
  } else if (e.target.id === 'sf') {
    await api('/api/admin/settings', 'PUT', d);
  }

  await load();
  toast('Guardado');
}));

guard(load)();
