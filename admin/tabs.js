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
const when = x => new Date(x).toLocaleString('es-CO');
export const gopts = v => Object.entries(GAMES)
  .map(([k, g]) => `<option value="${k}"${k == v ? ' selected' : ''}>${g.short}</option>`)
  .join('');
const condOpts = v => CONDS
  .map(k => `<option value="${k}"${k === (v || 'NM') ? ' selected' : ''}>${COND_NAMES[k]}</option>`)
  .join('');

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
             <img src="${esc(src)}" alt="Comprobante" style="width:92px;height:92px;object-fit:cover;border-radius:8px;border:1px solid var(--ln);display:block">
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

  const rows = list.length ? list.map(p => `
    <tr>
      <td>
        <div class="prod-cell">
          ${p.img
            ? `<button type="button" class="thumb-btn" data-a="prev:${esc(p.id)}" title="Ver carta grande"><img class="thumb" src="${esc(p.img)}" alt="${esc(p.name)}" loading="lazy"></button>`
            : `<div class="thumb-ph">TCG</div>`}
          <div>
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
    </tr>`).join('')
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
    <p class="m">ManaBox: pestaña Colección, menú de arriba a la derecha, Exportar. Collectr y otras apps: exporta el CSV y súbelo aquí. Cada combinación de carta, estado y foil queda como un producto con su stock.</p>
    <label>Archivo CSV<input type="file" name="file" accept=".csv,text/csv" required></label>
    <div class="r">
      <label>Juego (si no es ManaBox)<select name="game">${gopts('pkm')}</select></label>
      <label>Cantidades
        <select name="mode">
          <option value="set">Reemplazar el stock con lo del archivo</option>
          <option value="add">Sumar al stock actual</option>
        </select>
      </label>
    </div>
    <button class="btn">Importar</button>
    <p class="m">Con ManaBox se descargan las imágenes y los precios en USD desde Card Kingdom (con Scryfall de respaldo). Puede tardar un par de minutos.</p>
  </form>`;

// 3. Pestaña: Precios y dólar
const pricingTab = S => {
  const c = S.pricing;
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
          <input name="manualRate" type="number" step="1" value="${c.manualRate}">
        </label>
      </div>
      <div class="r">
        <label>Tu margen sobre el precio (%)
          <input name="margin" type="number" step="0.5" value="${c.margin}">
        </label>
        <label>Redondear a (COP)
          <input name="round" type="number" min="1" value="${c.round}">
        </label>
      </div>
      <p class="m">¿Qué porcentaje del precio cobrar según el estado? 100% = precio completo, 90% = 10% menos, 65% = muy usada, 50% = mitad de precio.</p>
      <div class="r">
        ${CONDS.map(k => {
          const pct = Math.round((Number(c.cond[k]) || 0) * 100);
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
  const sorted = [...S.orders].sort((a, b) => b.ts - a.ts);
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
        ${esc(o.cust?.phone || '')}, ${esc(o.cust?.email || '')}, ${esc(o.cust?.city || 'Oriente TCG')}, ${esc(o.cust?.addr || '')}<br>
        Pago: ${esc(o.pay || '')}, ${when(o.ts)}<br>
        ${(o.items || []).map(i => i.qty + ' x ' + esc(i.name)).join(', ')}
      </p>
      ${proofHtml(o)}
    </div>`).join('')
    : `<div class="em">${S.showDone ? 'No hay pedidos finalizados aún.' : 'No hay pedidos activos pendientes.'}</div>`;

  return doneBar(S, activeList.length, doneList.length) + body +
    '<p class="m">Al marcar "pagado" se descuenta el stock y el pedido pasa a Finalizados. Con Wompi configurado se marca solo.</p>';
};

// 5. Pestaña: Encargos
const requests = S => {
  const sorted = [...S.requests].sort((a, b) => b.ts - a.ts);
  const doneList = sorted.filter(r => REQ_DONE.includes(r.status));
  const activeList = sorted.filter(r => !REQ_DONE.includes(r.status));
  const list = S.showDone ? doneList : activeList;

  const body = list.length ? list.map(r => {
    const deposit = Number(r.deposit) || 0;
    const quote = Number(r.quote) || 0;
    const balance = Math.max(0, quote - deposit);

    return `
    <div class="card-item" style="${S.showDone ? 'opacity:.85' : ''}">
      <div class="row">
        <span>
          <b>${esc(r.qty)} x ${esc(r.name)}${REQ_DONE.includes(r.status) ? doneBadge(r.status) : ''}</b><br>
          <span class="m">
            ${gname(r.game)}, ${esc(r.set)}, ${esc(r.who)}, ${esc(r.contact)}<br>
            ${esc(r.note)}<br>
            Abono: <b>${cop(deposit)}</b> (${esc(r.pay || '-')})
            ${quote ? `<br>Cotización ${cop(quote)}, saldo ${cop(balance)}` : ''}
          </span>
        </span>
        <span class="f">
          <select data-s="requests:${esc(r.id)}">${opts(RST, r.status)}</select>
          <input type="number" min="0" placeholder="Cotización COP" value="${esc(r.quote)}" data-s="quote:${esc(r.id)}">
          <button type="button" class="btn" style="background:#25D366;color:#052e16;border:none;padding:8px 12px;font-size:.85rem;justify-content:center" data-a="wa:requests:${esc(r.id)}">Avisar por WhatsApp</button>
        </span>
      </div>
    </div>`;
  }).join('')
    : `<div class="em">${S.showDone ? 'No hay encargos finalizados aún.' : 'No hay encargos activos.'}</div>`;

  return doneBar(S, activeList.length, doneList.length) + body;
};

// 6. Pestaña: Cartas ofrecidas
const offers = S => {
  const sorted = [...S.offers].sort((a, b) => b.ts - a.ts);
  const doneList = sorted.filter(o => OFFER_DONE.includes(o.status));
  const activeList = sorted.filter(o => !OFFER_DONE.includes(o.status));
  const list = S.showDone ? doneList : activeList;

  const body = list.length ? list.map(o => `
    <div class="card-item" style="${S.showDone ? 'opacity:.85' : ''}">
      <div class="row">
        <div class="of">
          <a href="${esc(o.photo)}" target="_blank" rel="noopener"><img src="${esc(o.photo)}" alt="${esc(o.name)}"></a>
          <span>
            <b>${esc(o.name)}${OFFER_DONE.includes(o.status) ? doneBadge(o.status) : ''}</b><br>
            <span class="m">
              ${gname(o.game)}, ${esc(o.set)}, ${esc(COND_NAMES[o.cond] || o.cond)}<br>
              Pide: ${o.price ? cop(o.price) : 'sin precio'}<br>
              ${esc(o.who)}, ${esc(o.contact)}<br>
              ${esc(o.note)}
            </span>
          </span>
        </div>
        <span class="f">
          <select data-s="offers:${esc(o.id)}">${opts(VST, o.status)}</select>
          <input type="number" min="0" placeholder="Tu oferta COP" value="${esc(o.offer)}" data-s="offer:${esc(o.id)}">
          <button type="button" class="btn" style="background:#25D366;color:#052e16;border:none;padding:8px 12px;font-size:.85rem;justify-content:center" data-a="wa:offers:${esc(o.id)}">Enviar oferta por WhatsApp</button>
        </span>
      </div>
    </div>`).join('')
    : `<div class="em">${S.showDone ? 'No hay cartas ofrecidas finalizadas aún.' : 'No hay cartas ofrecidas pendientes por revisar.'}</div>`;

  return doneBar(S, activeList.length, doneList.length) + body;
};

// 7. Pestaña: Ajustes
const settings = S => {
  const st = S.settings || {};
  return `
  <form class="f" id="sf" style="display:flex;flex-direction:column;gap:16px">

    <div class="card-item" style="padding:18px;border:1px solid var(--ln);border-radius:12px;background:rgba(255,255,255,.02)">
      <h3 style="margin:0 0 12px;font-size:1.05rem">1. Información general</h3>
      <div class="r">
        <label>Nombre de la tienda
          <input name="store" value="${esc(st.store || '')}" placeholder="Ej: Oriente TCG">
        </label>
        <label>WhatsApp (con código de país)
          <input name="wa" value="${esc(st.wa || '')}" placeholder="Ej: 573122905164">
        </label>
      </div>
      <label style="margin-top:10px">Mensaje del banner superior
        <input name="banner" value="${esc(st.banner || '')}" placeholder="Ej: Recogida en Oriente TCG">
      </label>
    </div>

    <div class="card-item" style="padding:18px;border:1px solid var(--ln);border-radius:12px;background:rgba(255,255,255,.02)">
      <h3 style="margin:0 0 12px;font-size:1.05rem">2. Cuentas para transferencia</h3>
      <div class="r">
        <label>Número Nequi
          <input name="nequi" value="${esc(st.nequi || '')}" placeholder="Ej: 3001234567">
        </label>
        <label>Cuenta Bancolombia (tipo y número)
          <input name="bancolombia" value="${esc(st.bancolombia || '')}" placeholder="Ej: Ahorros 123-456789-00">
        </label>
      </div>
      <label style="margin-top:10px">Llave (Bre-B / Nequi / Bancolombia)
        <input name="llave" value="${esc(st.llave || '')}" placeholder="Ej: @tullave o tu número de celular">
      </label>
      <label style="margin-top:10px">Titular / Datos adicionales de transferencia
        <textarea name="bank" rows="2" placeholder="Nombre del titular, cédula...">${esc(st.bank || '')}</textarea>
      </label>
    </div>

    <div class="card-item" style="padding:18px;border:1px solid var(--ln);border-radius:12px;background:rgba(255,255,255,.02)">
      <h3 style="margin:0 0 12px;font-size:1.05rem">3. Visibilidad de botones y secciones</h3>
      <div class="r">
        <label>Botón y sección "Encargos"
          <select name="showEncargos">
            <option value="1">Visible (Activo)</option>
            <option value="0"${st.showEncargos === '0' ? ' selected' : ''}>Oculto (Deshabilitado)</option>
          </select>
        </label>
        <label>Botón y juego "Yu-Gi-Oh!"
          <select name="showYgo">
            <option value="1">Visible (Activo)</option>
            <option value="0"${st.showYgo === '0' ? ' selected' : ''}>Oculto (Deshabilitado)</option>
          </select>
        </label>
      </div>
      <div class="r" style="margin-top:10px">
        <label>Botón y juego "One Piece"
          <select name="showOp">
            <option value="1">Visible (Activo)</option>
            <option value="0"${st.showOp === '0' ? ' selected' : ''}>Oculto (Deshabilitado)</option>
          </select>
        </label>
        <label>Botón y sección "Gradea tus cartas"
          <select name="showGrade">
            <option value="1">Visible (Activo)</option>
            <option value="0"${st.showGrade === '0' ? ' selected' : ''}>Oculto (Deshabilitado)</option>
          </select>
        </label>
      </div>
      <label style="margin-top:12px">Requisitos e información de "Gradea tus cartas" (lo verá el cliente)
        <textarea name="gradeText" rows="5" placeholder="- Estado mínimo: NM/LP&#10;- Precio por carta: $...&#10;- Tiempo estimado: ...">${esc(st.gradeText || '')}</textarea>
      </label>
    </div>

    <button class="btn" style="padding:12px;font-size:1rem">Guardar ajustes</button>
  </form>`;
};

// Render principal
export function render(S) {
  const body = { inv: inventory, ped: orders, enc: requests, ven: offers, imp: importTab, pre: pricingTab, aju: settings }[S.tab](S);
  const t = (k, n) => `<button type="button" class="btn${S.tab === k ? '' : ' g'}" data-a="t:${k}">${n}</button>`;
  const sold = S.orders.filter(o => ['pagado', 'enviado'].includes(o.status)).reduce((a, o) => a + o.total, 0);

  return `
    <div class="top">
      <div class="top-title">
        <h1>Panel de administración</h1>
        <span class="top-sub">Gestiona inventario, pedidos, encargos y precios en tiempo real</span>
      </div>
      <div class="top-actions">
        <a class="btn g" href="/" target="_blank">Ver tienda</a>
        <button type="button" class="btn g" data-a="out">Cerrar sesión</button>
      </div>
    </div>

    <div class="sts">
      <div class="kpi amber"><b>${S.orders.filter(o => o.status === 'pendiente').length}</b><span>Pedidos pendientes</span></div>
      <div class="kpi blue"><b>${S.requests.filter(r => r.status === 'nuevo').length}</b><span>Encargos nuevos</span></div>
      <div class="kpi violet"><b>${S.offers.filter(o => o.status === 'nueva').length}</b><span>Cartas por revisar</span></div>
      <div class="kpi green"><b>${cop(sold)}</b><span>Ventas confirmadas</span></div>
    </div>

    <div class="tabs">
      ${t('inv', 'Inventario')}
      ${t('ped', 'Pedidos')}
      ${t('enc', 'Encargos')}
      ${t('ven', 'Cartas ofrecidas')}
      ${t('imp', 'Importar CSV')}
      ${t('pre', 'Precios y dólar')}
      ${t('aju', 'Ajustes')}
    </div>

    <div class="sec">${body}</div>`;
}

// Modal de producto
export function productForm(p, id) {
  p = p || { game: 'mtg', cat: 'single', lang: 'EN', cond: 'NM', stock: 1, disc: 0, usd: null, manual: 0, price: 0 };
  const fixed = p.manual || (p.usd == null ? p.price : 0);

  return `
    <h2>${id ? 'Editar' : 'Nuevo'} producto</h2>
    <form class="f" id="pf" data-id="${esc(id || '')}" novalidate>
      <div class="r">
        <label>Juego<select name="game">${gopts(p.game)}</select></label>
        <label>Tipo
          <select name="cat">
            <option value="single"${p.cat == 'single' ? ' selected' : ''}>Single</option>
            <option value="sellado"${p.cat == 'sellado' ? ' selected' : ''}>Sellado</option>
          </select>
        </label>
      </div>
      <label>Nombre<input name="name" value="${esc(p.name || '')}" placeholder="Ej: Black Lotus"></label>
      <div class="r">
        <label>Set<input name="set" value="${esc(p.set || '')}"></label>
        <label>Número<input name="num" value="${esc(p.num || '')}"></label>
      </div>
      <div class="r">
        <label>Idioma<input name="lang" value="${esc(p.lang || 'EN')}"></label>
        <label>Foil
          <select name="foil">
            <option value="0">Normal (No foil)</option>
            <option value="1"${p.foil ? ' selected' : ''}>Foil</option>
          </select>
        </label>
        <label>Estado<select name="cond">${condOpts(p.cond || 'NM')}</select></label>
      </div>
      <div>
        <span style="display:block;margin-bottom:6px">Imagen del producto</span>
        <button type="button" data-a="pick-img" style="width:100%;height:44px;border:1px dashed var(--ln);border-radius:8px;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.03);cursor:pointer;color:inherit">
          Seleccionar imagen desde mi PC
        </button>
        <span id="pf-img-name" class="m" style="display:block;margin-top:6px"></span>
        <input id="pf-img-file" type="file" accept="image/*" style="display:none">
        <input type="hidden" name="img" id="pf-img-val" value="${esc(p.img || '')}">
        <img id="pf-img-preview" src="${esc(p.img || '')}" alt="Vista previa" style="display:${p.img ? 'block' : 'none'};max-height:110px;border-radius:8px;margin-top:8px;border:1px solid var(--ln)">
      </div>
      <div class="r">
        <label>Precio en USD (opcional)<input name="usd" type="number" min="0" step="0.01" value="${p.usd ?? ''}"></label>
        <label>Precio fijo COP (0 = usar el dólar)<input name="manual" type="number" min="0" value="${fixed}"></label>
      </div>
      <div class="r">
        <label>Descuento %<input name="disc" type="number" min="0" max="90" value="${p.disc || 0}"></label>
        <label>Stock<input name="stock" type="number" min="0" value="${p.stock}"></label>
      </div>
      <button type="submit" class="btn">Guardar</button>
      <button type="button" class="btn g" data-a="x">Cancelar</button>
    </form>`;
}
