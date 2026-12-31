import { read, write, uid } from '../db.js';
import { pick } from '../utils.js';
import { checkoutUrl, wompiReady } from './wompi.js';
import { priceOf } from './pricing.js';
import { clearCatalogCache } from './catalog.js';

const PICKUP_STORE = 'Oriente TCG';
const PICKUP_ADDR = 'Calle 59 #38-55, Piso 2, Local 204, Portón del Tranvía';
const ALLOWED_STATUS = new Set(['pendiente', 'pagado', 'enviado', 'cancelado']);
const ACTIVE_STATUSES = new Set(['pendiente', 'pagado', 'enviado']);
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

function isLocalStockItem(item) {
  return !(item?.encargo || item?.source === 'api' || item?.inInventory === false);
}

function deductOrderStock(order, products) {
  if (order.stockDeducted) return;
  const byId = new Map(products.map(p => [p.id, p]));

  for (const item of order.items || []) {
    if (!isLocalStockItem(item)) continue;
    const prod = byId.get(item.id);
    if (!prod) continue;
    const qty = Math.max(0, Number(item.qty || 0));
    prod.stock = Math.max(0, Number(prod.stock || 0) - qty);
  }

  order.stockDeducted = true;
  order.stockRestored = false;
  order.applied = true;
  order.restored = false;
}

function restoreOrderStock(order, products) {
  if (!order.stockDeducted || order.stockRestored) return;
  const byId = new Map(products.map(p => [p.id, p]));

  for (const item of order.items || []) {
    if (!isLocalStockItem(item)) continue;
    const prod = byId.get(item.id);
    if (!prod) continue;
    const qty = Math.max(0, Number(item.qty || 0));
    prod.stock = Math.max(0, Number(prod.stock || 0) + qty);
  }

  order.stockDeducted = false;
  order.stockRestored = true;
  order.applied = false;
  order.restored = true;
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
        game: i.game || x?.game || 'mtg',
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
    items.push({
      id: x.id,
      game: x.game || 'mtg',
      name: x.name,
      qty: n,
      price,
      encargo: false,
      inInventory: true
    });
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
    stockDeducted: false,
    stockRestored: false,
    applied: false,
    restored: false,
    ts: Date.now()
  };

  // Reserva/descuenta inventario local al crear el pedido (evita sobreventa)
  const hasLocalStock = items.some(isLocalStockItem);
  if (hasLocalStock) {
    deductOrderStock(order, products);
    write('products', products);
    clearCatalogCache();
  }

  const currentOrders = read('orders');
  write('orders', [...currentOrders, order]);

  if (encargos.length) {
    const currentRequests = read('requests');
    const requestsList = Array.isArray(currentRequests) ? currentRequests : [];
    const mapped = encargos.map(e => ({
      id: uid('r'),
      orderId: order.id,
      game: e.game || 'mtg',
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

  // Compatibilidad con pedidos viejos creados antes de tener stockDeducted
  if (typeof o.stockDeducted !== 'boolean') {
    o.stockDeducted = Boolean(o.applied) && !o.restored;
  }
  if (typeof o.stockRestored !== 'boolean') {
    o.stockRestored = Boolean(o.restored);
  }

  const nextStatus = patch.status && ALLOWED_STATUS.has(patch.status) ? patch.status : o.status;
  let inventoryChanged = false;

  if (nextStatus === 'cancelado') {
    if (o.stockDeducted && !o.stockRestored) {
      const products = read('products');
      restoreOrderStock(o, products);
      write('products', products);
      inventoryChanged = true;
    }
  } else if (ACTIVE_STATUSES.has(nextStatus)) {
    if (!o.stockDeducted) {
      const products = read('products');
      // Validar stock antes de reactivar un pedido cancelado
      for (const item of o.items || []) {
        if (!isLocalStockItem(item)) continue;
        const prod = products.find(p => p.id === item.id);
        const qty = Math.max(0, Number(item.qty || 0));
        if (prod && Number(prod.stock || 0) < qty) {
          return { error: 'Sin stock suficiente para reactivar: ' + prod.name };
        }
      }
      deductOrderStock(o, products);
      write('products', products);
      inventoryChanged = true;
    }
  }

  if (inventoryChanged) {
    clearCatalogCache();
  }

  o.status = nextStatus;
  write('orders', list);
  return o;
}
