import { read, write, uid } from '../db.js';
import { pick } from '../utils.js';
import { checkoutUrl, wompiReady } from './wompi.js';
import { priceOf } from './pricing.js';
import { clearCatalogCache } from './catalog.js';

const PICKUP_STORE = 'Oriente TCG';
const PICKUP_ADDR = 'Calle 59 #38-55, Piso 2, Local 204, Portón del Tranvía';
const ALLOWED_STATUS = new Set(['pendiente', 'pagado', 'enviado', 'cancelado']);
const PROOF_RE = /^data:(image\/(jpeg|jpg|png|webp|gif)|application\/pdf);base64,[a-z0-9+/=\s]+$/i;

function normalizeProof(proof) {
  if (!proof || typeof proof !== 'object' || typeof proof.data !== 'string') return null;
  const cleanedData = proof.data.trim();
  if (!cleanedData || cleanedData.length > 10_000_000) return null;
  if (!PROOF_RE.test(cleanedData)) return null;

  const rawName = String(proof.name || 'comprobante').replace(/[\\/:*?"<>|]/g, '_').trim().slice(0, 120);
  return {
    name: rawName || 'comprobante',
    data: cleanedData.replace(/\s+/g, '')
  };
}

export function createOrder(b = {}) {
  const pay = String(b.pay || 'transferencia').slice(0, 30);

  if (pay === 'wompi' && !wompiReady()) {
    return { error: 'El pago en línea aún no está activo en esta tienda. Elige transferencia.' };
  }

  const normalizedProof = pay === 'wompi' ? null : normalizeProof(b.proof);
  if (pay !== 'wompi' && !normalizedProof) {
    return { error: 'Debes adjuntar un comprobante válido (imagen o PDF) para confirmar el pedido.' };
  }

  const products = read('products');
  const items = [];
  const encargos = [];
  let total = 0;

  for (const i of b.items || []) {
    const n = Math.floor(Number(i.qty) || 0);
    if (n < 1) return { error: 'Cantidad inválida en el carrito' };

    const x = products.find(y => y.id === i.id);
    const isEncargo = Boolean(i.encargo || i.source === 'api' || !x);

    if (isEncargo) {
      const price = Math.max(0, Math.round(Number(i.price || x?.price || 0)));
      if (!price) return { error: 'Encargo sin precio: ' + (i.name || i.id) };
      const itemObj = {
        id: i.id,
        name: String(i.name || x?.name || i.id).slice(0, 140),
        qty: n,
        price,
        encargo: true,
        source: 'api',
        inInventory: false
      };
      total += price * n;
      items.push(itemObj);
      encargos.push(itemObj);
      continue;
    }

    if (n > Number(x.stock || 0)) {
      return { error: 'Sin stock suficiente: ' + x.name };
    }
    const base = Number(priceOf(x) || 0);
    if (!base) return { error: 'Producto sin precio: ' + x.name };
    const disc = Math.min(90, Math.max(0, Number(x.disc) || 0));
    const price = Math.round(base * (1 - disc / 100));
    total += price * n;
    items.push({ id: x.id, name: x.name, qty: n, price, encargo: false });
  }

  if (!items.length) return { error: 'El carrito está vacío' };

  const rawCust = pick(b.cust || {}, ['name', 'phone', 'email', 'city', 'addr']);
  const cust = {
    name: String(rawCust.name || '').trim().slice(0, 120),
    phone: String(rawCust.phone || '').trim().slice(0, 40),
    email: String(rawCust.email || '').trim().slice(0, 120),
    city: PICKUP_STORE,
    addr: PICKUP_ADDR,
    pickup: true
  };

  const order = {
    id: uid('o'),
    items,
    encargos,
    hasEncargo: encargos.length > 0,
    total,
    cust,
    pay,
    proof: normalizedProof,
    status: 'pendiente',
    applied: false,
    restored: false,
    ts: Date.now()
  };

  const currentOrders = read('orders');
  write('orders', [...currentOrders, order]);

  if (encargos.length) {
    const currentRequests = read('requests');
    const requestsList = Array.isArray(currentRequests) ? currentRequests : [];
    const mapped = encargos.map(e => ({
      id: uid('r'),
      orderId: order.id,
      game: 'mtg',
      name: e.name,
      qty: e.qty,
      price: e.price,
      who: cust.name,
      contact: cust.phone || cust.email,
      source: 'api',
      inInventory: false,
      status: 'pendiente_encargo',
      ts: Date.now()
    }));
    write('requests', [...requestsList, ...mapped]);
  }

  return {
    id: order.id,
    total,
    hasEncargo: encargos.length > 0,
    payUrl: pay === 'wompi' && wompiReady() ? checkoutUrl(order) : null
  };
}

export function updateOrder(id, patch = {}) {
  const list = read('orders');
  const o = list.find(x => x.id === id);
  if (!o) return null;

  const nextStatus = patch.status && ALLOWED_STATUS.has(patch.status) ? patch.status : o.status;

  if (nextStatus === 'pagado' && !o.applied) {
    const products = read('products');
    for (const i of o.items || []) {
      if (i.encargo || i.source === 'api') continue;
      const p = products.find(x => x.id === i.id);
      if (p) p.stock = Math.max(0, Number(p.stock || 0) - Number(i.qty || 0));
    }
    write('products', products);
    clearCatalogCache();
    o.applied = true;
  }

  if (nextStatus === 'cancelado' && o.applied && !o.restored) {
    const products = read('products');
    for (const i of o.items || []) {
      if (i.encargo || i.source === 'api') continue;
      const p = products.find(x => x.id === i.id);
      if (p) p.stock = Math.max(0, Number(p.stock || 0) + Number(i.qty || 0));
    }
    write('products', products);
    clearCatalogCache();
    o.restored = true;
  }

  o.status = nextStatus;
  write('orders', list);
  return o;
}
