// Dibuja el HTML de cada pestaña del panel (sin lógica de red)
import { GAMES } from '/js/games.js';
import { esc, cop, opts } from '/js/utils.js';

export const OST = ['pendiente', 'pagado', 'enviado', 'cancelado'];
export const RST = ['nuevo', 'cotizado', 'pedido al proveedor', 'listo', 'entregado'];
export const VST = ['nueva', 'ofertada', 'aceptada', 'rechazada', 'comprada'];

const ORDER_DONE = ['pagado', 'enviado', 'cancelado'];
const REQ_DONE = ['entregado'];
const OFFER_DONE = ['comprada', 'rechazada'];

const CONDS = ['NM', 'LP', 'MP', 'HP', 'DMG'];
const COND_LABELS = {
  NM: 'NM - Nuevo (100%)',
  LP: 'LP - Poco uso (90%)',
  MP: 'MP - Usada (80%)',
  HP: 'HP - Muy usada (65%)',
  DMG: 'DMG - Dañada (50%)'
};
const COND_NAMES = {
  NM: 'Nuevo',
  LP: 'Poco uso',
  MP: 'Usada',
  HP: 'Muy usada',
  DMG: 'Dañada'
};

const gname = k => GAMES[k]?.short || k || '';
const gbadge = k => {
  const cls = { mtg: 'b-mtg', pkm: 'b-pkm', ygo: 'b-ygo', op: 'b-op' }[k] || 'b-def';
  return `<span class="b ${cls}">${esc(gname(k))}</span>`;
};
const when = x => new Date(x || Date.now()).toLocaleString('es-CO');
export const gopts = v => Object.entries(GAMES)
  .map(([k, g]) => `<option value="${k}"${k == v ? ' selected' : ''}>${g.short}</option>`)
  .join('');
const condOpts = v => CONDS
  .map(k => `<option value="${k}"${k === (v || 'NM') ? ' selected' : ''}>${COND_NAMES[k]}</option>`)
  .join('');

const extractCardUuid = p => {
  if (p?.sid) return String(p.sid).trim();
  const raw = p?.img ? String(p.img).trim() : '';
  const match = raw.match(/\/img\/cards\/([0-9a-f-]{36})\.(?:jpg|jpeg|png|webp)$/i);
  return match ? match[1] : '';
};

const scryfallFallbackUrl = p => {
  const id = extractCardUuid(p);
  if (!id) return '';
  return `https://api.scryfall.com/cards/${encodeURIComponent(id)}?format=image&version=normal`;
};

const resolveThumbSrc = p => {
  const raw = p?.img ? String(p.img).trim() : '';
  const fallback = scryfallFallbackUrl(p);
  if (raw && /^\/img\/cards\/[0-9a-f-]{36}\./i.test(raw) && fallback) {
    return fallback;
  }
  return raw || fallback;
};

const doneBar = (S, activeCount, doneCount) => `
  <div class="chips" style="margin-bottom:14px">
    <button type="button" class="chip${!S.showDone ? ' on' : ''}" data-a="done:0">Activos (${activeCount})</button>
    <button type="button" class="chip${S.showDone ? ' on' : ''}" data-a="done:1">Finalizados (${doneCount})</button>
  </div>`;

const doneBadge = status => {
  const isCancel = status === 'cancelado' || status === 'rechazada';
  const style = isCancel
    ? 'background:rgba(239,68,68,.16);color:#fca5a5;border:1px solid rgba(239,68,68,.35)'
    : 'background:rgba(34,197,94,.16);color:#86efac;border:1px solid rgba(34,197,94,.35)';
  const label = isCancel ? ` ${status}` : ` Finalizado - ${status}`;
  return `<span class="b" style="${style};margin-left:8px;text-transform:capitalize">${esc(label)}</span>`;
};

const safeProofSrc = src => {
  if (typeof src !== 'string') return '';
  const s = src.trim();
  if (/^data:(image\/(jpeg|jpg|png|webp|gif)|application\/pdf);base64,/i.test(s)) return s;
  if (/^(\/|https?:\/\/)/i.test(s)) return s;
  return '';
};

const proofHtml = o => {
  const raw = o.proof;
  const candidate = typeof raw === 'string' ? raw : raw?.data || raw?.url || '';
  const src = safeProofSrc(candidate);
  const name = typeof raw === 'object' ? (raw?.name || `comprobante-${o.id}`) : `comprobante-${o.id}`;

  if (!src) {
    return '<div class="m" style="margin-top:8px;color:#fca5a5">Sin comprobante adjunto</div>';
  }

  const isPdf = /^data:application\/pdf/i.test(src) || /\.pdf(\?|$)/i.test(name) || /\.pdf(\?|$)/i.test(src);
  return `
    <div style="margin-top:10px;display:flex;gap:12px;align-items:center;flex-wrap:wrap">
      ${isPdf
        ? `<div class="thumb-ph" style="padding:10px 14px;border:1px solid var(--ln);border-radius:8px">PDF</div>`
        : `<button type="button" class="thumb-btn" data-a="proof:${esc(o.id)}" title="Ampliar comprobante">
             <img src="${esc(src)}" alt="" style="width:92px;height:92px;object-fit:cover;border-radius:8px;border:1px solid var(--ln);display:block" onerror="this.style.display='none'">
           </button>`}
      <div style="display:flex;flex-direction:column;gap:6px">
        <span class="m">${esc(name)}</span>
        <div style="display:flex;gap:8px;flex-wrap:wrap">
          <button type="button" class="btn g" style="padding:6px 10px;font-size:.82rem" data-a="proof:${esc(o.id)}">Ver comprobante</button>
          <a class="btn g" style="padding:6px 10px;font-size:.82rem;text-decoration:none" href="${esc(src)}" download="${esc(name)}">Descargar</a>
        </div>
      </div>
    </div>`;
};

// 1. Pestaña: Inventario
const inventory = S => {
  const q = (S.q || '').trim().toLowerCase();
  const gf = S.gf || 'all';
  const ff = S.ff || 'all';

  const filtered = S.products.filter(p => {
    if (gf === 'out' && p.stock > 0) return false;
    if (gf !== 'all' && gf !== 'out' && p.game !== gf) return false;
    if (ff === 'foil' && !p.foil) return false;
    if (ff === 'normal' && p.foil) return false;
    if (q) {
      const hay = `${p.name || ''} ${p.set || ''} ${p.num || ''} ${p.cat || ''}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const per = S.per || 24;
  const totalPages = Math.max(1, Math.ceil(filtered.length / per));
  const page = Math.min(Math.max(1, S.page || 1), totalPages);
  const start = (page - 1) * per;
  const list = filtered.slice(start, start + per);
  const from = filtered.length ? start + 1 : 0;
  const to = Math.min(start + per, filtered.length);

  const outCount = S.products.filter(p => p.stock <= 0).length;
  const chip = (k, label, extra = '') =>
    `<button type="button" class="chip ${extra}${gf === k ? ' on' : ''}" data-a="gf:${k}">${label}</button>`;
  const fchip = (k, label) =>
    `<button type="button" class="chip${ff === k ? ' on' : ''}" data-a="ff:${k}">${label}</button>`;

  const rows = list.length ? list.map(p => {
    const thumbSrc = resolveThumbSrc(p);
    const fallback = scryfallFallbackUrl(p);
    const onErr = fallback && thumbSrc !== fallback
      ? `if(!this.dataset.fb){this.dataset.fb='1';this.src='${esc(fallback)}';}else{this.closest('.thumb-btn')?.replaceWith(Object.assign(document.createElement('div'),{className:'thumb-ph',textContent:'TCG'}));}`
      : `this.closest('.thumb-btn')?.replaceWith(Object.assign(document.createElement('div'),{className:'thumb-ph',textContent:'TCG'}));`;

    return `
    <tr>
      <td>
        <div class="prod-cell">
          ${thumbSrc
            ? `<button type="button" class="thumb-btn" data-a="prev:${esc(p.id)}" title="Ver carta grande"><img class="thumb" src="${esc(thumbSrc)}" alt="" loading="lazy" onerror="${onErr}"></button>`
            : `<div class="thumb-ph">TCG</div>`}
          <div style="min-width:0">
            <div class="prod-name">${esc(p.name)}</div>
            <div class="prod-meta">
              <span>${esc(p.set || '-')}${p.num ? ' #' + esc(p.num) : ''}</span>
              ${p.cat === 'sellado' ? '<span class="b b-sealed">Sellado</span>' : ''}
              ${p.foil ? '<span class="b b-foil">Foil</span>' : '<span class="b b-def">Normal</span>'}
            </div>
          </div>
        </div>
      </td>
      <td>${gbadge(p.game)}</td>
      <td>${p.cond ? `<span class="b b-cond">${esc(COND_NAMES[p.cond] || p.cond)}</span>` : '<span class="m">-</span>'}</td>
      <td><span class="price-usd">${p.usd ? '$' + p.usd.toFixed(2) : '-'}</span></td>
      <td>
        <span class="price-cop">${p.price ? cop(p.price) : '<span class="m">sin precio</span>'}</span>
        ${p.manual > 0 ? '<br><span class="m" style="font-size:11px">precio fijo</span>' : ''}
      </td>
      <td>${p.disc > 0 ? `<span class="b b-disc">-${p.disc}%</span>` : '<span class="m">0%</span>'}</td>
      <td>
        <div class="stk-ctrl">
          <button type="button" class="stk-btn" data-a="stk:${esc(p.id)}:-1" aria-label="Restar">-</button>
          <span class="stk-val${p.stock <= 0 ? ' zero' : ''}">${p.stock}</span>
          <button type="button" class="stk-btn" data-a="stk:${esc(p.id)}:1" aria-label="Sumar">+</button>
        </div>
      </td>
      <td>
        <div class="row-actions">
          <button type="button" class="btn g btn-edit" data-a="edit:${esc(p.id)}">Editar</button>
          <button type="button" class="btn-del" data-a="del:products:${esc(p.id)}">Borrar</button>
        </div>
      </td>
    </tr>`;
  }).join('')
    : `<tr><td colspan="8" style="text-align:center;padding:28px;color:var(--mu)">No hay productos que coincidan con tu búsqueda o filtro.</td></tr>`;

  return `
    <div class="inv-head">
      <div class="inv-count">${filtered.length} productos<span>de ${S.products.length} en total</span></div>
      <div class="inv-actions">
        <button type="button" class="btn-del" data-a="delall:products" style="padding:9px 14px;border-radius:10px"${S.products.length ? '' : ' disabled'}>Borrar todo</button>
        <button type="button" class="btn" data-a="edit:">+ Nuevo producto</button>
      </div>
    </div>

    <div class="toolbar">
      <div class="search-box">
        <input id="inv-q" type="search" placeholder="Buscar por nombre, set o número..." value="${esc(S.q || '')}">
      </div>
      <div class="chips">
        ${chip('all', 'Todos')}
        ${chip('mtg', 'Magic')}
        ${chip('pkm', 'Pokémon')}
        ${chip('ygo', 'Yu-Gi-Oh!')}
        ${chip('op', 'One Piece')}
        ${chip('out', `Agotados (${outCount})`, 'out')}
        ${fchip('all', 'Normal + Foil')}
        ${fchip('normal', 'Solo Normal')}
        ${fchip('foil', 'Solo Foil')}
      </div>
    </div>

    <div class="tw">
      <table>
        <thead>
          <tr>
            <th>Producto</th>
            <th>Juego</th>
            <th>Cond.</th>
            <th>USD</th>
            <th>Precio hoy</th>
            <th>Dto.</th>
            <th>Stock</th>
            <th style="text-align:right">Acciones</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </div>

    <div class="pager">
      <div class="pager-info">
        Mostrando <b>${from}-${to}</b> de <b>${filtered.length}</b> - Página <b>${page}</b> de <b>${totalPages}</b>
      </div>
      <div class="pager-ctrl">
        <select data-s="per:0" aria-label="Cartas por página">
          ${[24, 50, 100].map(n => `<option value="${n}"${per === n ? ' selected' : ''}>${n} / pág.</option>`).join('')}
        </select>
        <button type="button" class="btn g" data-a="pg:${page - 1}"${page <= 1 ? ' disabled' : ''}>Anterior</button>
        <button type="button" class="btn g" data-a="pg:${page + 1}"${page >= totalPages ? ' disabled' : ''}>Siguiente</button>
      </div>
    </div>`;
};

// 2. Pestaña: Importar CSV
const importTab = () => `
  <form class="f" id="imf">
    <p class="m">ManaBox: pestaña Colección, menú de arriba a la derecha, Exportar. Collectr y otras apps: exporta el CSV y súbelo aquí. Los archivos grandes (5,000+ filas) se importan automáticamente por lotes.</p>
    <label>Archivo CSV<input type="file" name="file" accept=".csv,text/csv" required></label>
    <div class="r">
      <label>Juego (si no es ManaBox)<select name="game">${gopts('pkm')}</select></label>
      <label>Cantidades
        <select name="mode">
          <option value="set">Reemplazar el stock con lo del archivo</option>
          <option value="add">Sumar al stock actual</option>
          <option value="replace">Vaciar inventario y cargar solo este archivo</option>
        </select>
      </label>
    </div>
    <button class="btn">Importar</button>
    <p class="m">Con ManaBox se descargan las imágenes y los precios en USD desde Card Kingdom (con Scryfall de respaldo). Puede tardar un par de minutos.</p>
  </form>`;

// 3. Pestaña: Precios y dólar
const pricingTab = S => {
  const c = S.pricing || { cond: {} };
  return `
    <form class="f" id="prf">
      <p>Dólar en uso: <b>${cop(c.rate)}</b> por USD. ${c.trm?.date ? 'Última TRM oficial: ' + cop(c.trm.value) + ' (' + c.trm.date + ').' : 'Todavía no se ha descargado la TRM.'}</p>
      <div class="r">
        <label>Dólar a usar
          <select name="mode">
            <option value="trm">TRM del día (automática)</option>
            <option value="manual"${c.mode === 'manual' ? ' selected' : ''}>Un valor que yo ponga</option>
          </select>
        </label>
        <label>Dólar manual (COP)
          <input name="manualRate" type="number" step="1" value="${c.manualRate ?? ''}">
        </label>
      </div>
      <div class="r">
        <label>Tu margen sobre el precio (%)
          <input name="margin" type="number" step="0.5" value="${c.margin ?? 0}">
        </label>
        <label>Redondear a (COP)
          <input name="round" type="number" min="1" value="${c.round ?? 100}">
        </label>
      </div>
      <p class="m">¿Qué porcentaje del precio cobrar según el estado? 100% = precio completo, 90% = 10% menos, 65% = muy usada, 50% = mitad de precio.</p>
      <div class="r">
        ${CONDS.map(k => {
          const pct = Math.round((Number(c.cond?.[k]) || 0) * 100);
          return `<label>${COND_LABELS[k]} (%)<input name="c_${k}" type="number" min="1" max="150" step="1" value="${pct}"></label>`;
        }).join('')}
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn">Guardar precios</button>
        <button type="button" class="btn g" data-a="rate">Actualizar TRM ahora</button>
        <button type="button" class="btn g" data-a="prices">Actualizar precios USD (Card Kingdom)</button>
      </div>
      <p class="m">Un precio fijo que pongas en un producto siempre gana sobre el dólar. Precio = USD x dólar x (1 + margen) x % de estado.</p>
    </form>`;
};

// 4. Pestaña: Pedidos
const orders = S => {
  const sorted = [...S.orders].sort((a, b) => (b.ts || 0) - (a.ts || 0));
  const doneList = sorted.filter(o => ORDER_DONE.includes(o.status));
  const activeList = sorted.filter(o => !ORDER_DONE.includes(o.status));
  const list = S.showDone ? doneList : activeList;

  const body = list.length ? list.map(o => `
    <div class="card-item" style="${S.showDone ? 'opacity:.85' : ''}">
      <div class="row">
        <b>${esc(o.cust?.name || '')} - ${cop(o.total)}${ORDER_DONE.includes(o.status) ? doneBadge(o.status) : ''}</b>
        <span style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          <select data-s="orders:${esc(o.id)}">${opts(OST, o.status)}</select>
          <button type="button" class="btn" style="background:#25D366;color:#052e16;border:none;padding:8px 12px;font-size:.85rem" data-a="wa:orders:${esc(o.id)}">Avisar por WhatsApp</button>
        </span>
      </div>
      <p class="m" style="margin:6px 0 0">
        ${esc(o.cust?.phone || '')}, ${esc(o.cust?.email || '')}, ${esc(o.cust?.city || 'Oriente TCG')} · ${when(o.ts)}
      </p>
      <p class="m" style="margin:6px 0 0">
        ${(o.items || []).map(i => `${i.qty || 1}x ${esc(i.name)}`).join(', ')}
      </p>
      ${proofHtml(o)}
    </div>`).join('') : '<p class="m">No hay pedidos en esta vista.</p>';

  return `${doneBar(S, activeList.length, doneList.length)}${body}`;
};

// 5. Pestaña: Encargos
const requests = S => {
  const sorted = [...S.requests].sort((a, b) => (b.ts || 0) - (a.ts || 0));
  const doneList = sorted.filter(r => REQ_DONE.includes(r.status));
  const activeList = sorted.filter(r => !REQ_DONE.includes(r.status));
  const list = S.showDone ? doneList : activeList;

  const body = list.length ? list.map(r => `
    <div class="card-item" style="${S.showDone ? 'opacity:.85' : ''}">
      <div class="row">
        <b>${esc(r.qty || 1)}x ${esc(r.name || '')} ${gbadge(r.game)}${REQ_DONE.includes(r.status) ? doneBadge(r.status) : ''}</b>
        <span style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          <select data-s="requests:${esc(r.id)}">${opts(RST, r.status)}</select>
          <button type="button" class="btn" style="background:#25D366;color:#052e16;border:none;padding:8px 12px;font-size:.85rem" data-a="wa:requests:${esc(r.id)}">Avisar por WhatsApp</button>
        </span>
      </div>
      <p class="m" style="margin:6px 0 0">
        ${esc(r.who || '')} · ${esc(r.contact || '')} · ${when(r.ts)}
      </p>
      <div class="r" style="margin-top:8px">
        <label>Cotización (COP)<input type="number" data-s="quote:${esc(r.id)}" value="${r.quote || ''}"></label>
        <label>Estado abono
          <select data-s="deposit:${esc(r.id)}">${opts(['pendiente', 'abonado', 'verificado'], r.depositStatus || 'pendiente')}</select>
        </label>
      </div>
    </div>`).join('') : '<p class="m">No hay encargos en esta vista.</p>';

  return `${doneBar(S, activeList.length, doneList.length)}${body}`;
};

// 6. Pestaña: Ofertas de venta
const offers = S => {
  const sorted = [...S.offers].sort((a, b) => (b.ts || 0) - (a.ts || 0));
  const doneList = sorted.filter(f => OFFER_DONE.includes(f.status));
  const activeList = sorted.filter(f => !OFFER_DONE.includes(f.status));
  const list = S.showDone ? doneList : activeList;

  const body = list.length ? list.map(f => `
    <div class="card-item" style="${S.showDone ? 'opacity:.85' : ''}">
      <div class="row">
        <b>${esc(f.name || '')} ${gbadge(f.game)}${OFFER_DONE.includes(f.status) ? doneBadge(f.status) : ''}</b>
        <span style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
          <select data-s="offers:${esc(f.id)}">${opts(VST, f.status)}</select>
          <button type="button" class="btn" style="background:#25D366;color:#052e16;border:none;padding:8px 12px;font-size:.85rem" data-a="wa:offers:${esc(f.id)}">Avisar por WhatsApp</button>
        </span>
      </div>
      <p class="m" style="margin:6px 0 0">
        ${esc(f.who || '')} · ${esc(f.contact || '')} · Pide: ${f.price ? cop(f.price) : '-'} · ${when(f.ts)}
      </p>
      ${f.photo ? `<img src="${esc(f.photo)}" alt="" style="max-width:180px;border-radius:8px;margin-top:8px;display:block" onerror="this.style.display='none'">` : ''}
      <div class="r" style="margin-top:8px">
        <label>Tu oferta (COP)<input type="number" data-s="offer:${esc(f.id)}" value="${f.offer || ''}"></label>
      </div>
    </div>`).join('') : '<p class="m">No hay ofertas en esta vista.</p>';

  return `${doneBar(S, activeList.length, doneList.length)}${body}`;
};

// 7. Pestaña: Ajustes
const settings = S => {
  const s = S.settings || {};
  const chk = (k, label) => `<label style="display:flex;gap:8px;align-items:center"><input type="checkbox" name="${k}" value="1"${s[k] === '1' || s[k] === 1 || s[k] === true ? ' checked' : ''}>${label}</label>`;
  return `
    <form class="f" id="sf">
      <div class="r">
        <label>Nombre tienda<input name="store" value="${esc(s.store || 'Oriente TCG')}"></label>
        <label>Banner<input name="banner" value="${esc(s.banner || '')}"></label>
      </div>
      <div class="r">
        <label>WhatsApp<input name="wa" value="${esc(s.wa || '')}"></label>
        <label>Banco / Notas<input name="bank" value="${esc(s.bank || '')}"></label>
      </div>
      <div class="r">
        <label>Nequi<input name="nequi" value="${esc(s.nequi || '')}"></label>
        <label>Bancolombia<input name="bancolombia" value="${esc(s.bancolombia || '')}"></label>
      </div>
      <div class="r" style="margin-top:10px">
        ${chk('showEncargos', 'Mostrar encargos')}
        ${chk('showYgo', 'Mostrar Yu-Gi-Oh!')}
        ${chk('showOp', 'Mostrar One Piece')}
        ${chk('showGrade', 'Mostrar calificación')}
      </div>
      <button class="btn" style="margin-top:12px">Guardar ajustes</button>
    </form>`;
};

// Modal de crear / editar producto
export const productForm = (p, id) => {
  const x = p || {};
  const prevSrc = resolveThumbSrc(x);
  return `
    <h2>${id ? 'Editar producto' : 'Nuevo producto'}</h2>
    <form class="f" id="pf" data-id="${esc(id || '')}">
      <div class="r">
        <label>Juego<select name="game">${gopts(x.game || 'mtg')}</select></label>
        <label>Categoría
          <select name="cat">
            <option value="single"${x.cat !== 'sellado' ? ' selected' : ''}>Carta suelta</option>
            <option value="sellado"${x.cat === 'sellado' ? ' selected' : ''}>Sellado / Precon</option>
          </select>
        </label>
      </div>
      <label>Nombre<input name="name" required value="${esc(x.name || '')}"></label>
      <div class="r">
        <label>Set / Edición<input name="set" value="${esc(x.set || '')}"></label>
        <label>Número<input name="num" value="${esc(x.num || '')}"></label>
      </div>
      <div class="r">
        <label>Idioma<input name="lang" value="${esc(x.lang || 'EN')}"></label>
        <label>Estado<select name="cond">${condOpts(x.cond)}</select></label>
      </div>
      <div class="r">
        <label>USD<input name="usd" type="number" step="0.01" value="${x.usd ?? ''}"></label>
        <label>Precio fijo COP<input name="manual" type="number" value="${x.manual || 0}"></label>
      </div>
      <div class="r">
        <label>Descuento (%)<input name="disc" type="number" min="0" max="90" value="${x.disc || 0}"></label>
        <label>Stock<input name="stock" type="number" min="0" value="${x.stock ?? 1}"></label>
      </div>
      <label style="display:flex;gap:8px;align-items:center">
        <input type="checkbox" name="foil" value="1"${x.foil ? ' checked' : ''}> Foil
      </label>
      <input type="hidden" id="pf-img-val" name="img" value="${esc(x.img || '')}">
      <input type="file" id="pf-img-file" accept="image/*" style="display:none">
      <div style="display:flex;gap:10px;align-items:center;flex-wrap:wrap">
        <button type="button" class="btn g" data-a="pick-img">Subir imagen</button>
        <span class="m" id="pf-img-name">${x.img ? esc(x.img) : 'Sin imagen'}</span>
      </div>
      <img id="pf-img-preview" src="${esc(prevSrc)}" alt="" style="max-height:180px;border-radius:8px;display:${prevSrc ? 'block' : 'none'}" onerror="this.style.display='none'">
      <div style="display:flex;gap:8px;justify-content:flex-end;margin-top:8px">
        <button type="button" class="btn g" data-a="x">Cancelar</button>
        <button class="btn">Guardar</button>
      </div>
    </form>`;
};

export function render(S) {
  const tabs = [
    ['inv', `Inventario (${S.products.length})`],
    ['imp', 'Importar CSV'],
    ['prc', 'Precios y dólar'],
    ['ord', `Pedidos (${S.orders.length})`],
    ['req', `Encargos (${S.requests.length})`],
    ['off', `Ofertas (${S.offers.length})`],
    ['set', 'Ajustes']
  ];
  const nav = `<div class="tabs">${tabs.map(([k, l]) =>
    `<button type="button" class="tab${S.tab === k ? ' on' : ''}" data-a="t:${k}">${l}</button>`
  ).join('')}</div>`;

  const view = S.tab === 'inv' ? inventory(S)
    : S.tab === 'imp' ? importTab()
    : S.tab === 'prc' ? pricingTab(S)
    : S.tab === 'ord' ? orders(S)
    : S.tab === 'req' ? requests(S)
    : S.tab === 'off' ? offers(S)
    : settings(S);

  return `${nav}${view}`;
}
