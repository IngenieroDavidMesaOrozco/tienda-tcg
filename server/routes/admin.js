// API del administrador: exige la cookie de sesión
import fs from 'node:fs';
import path from 'node:path';
import { read, write, uid } from '../db.js';
import { json } from '../http.js';
import { pick } from '../utils.js';
import { isAdmin } from '../auth.js';
import { updateOrder } from '../services/orders.js';
import { importCsv, refreshPrices, fillImages, exportCsv } from '../services/importer.js';
import { wompiReady } from '../services/wompi.js';
import { config } from '../config.js';
import { pricing, savePricing, currentRate, priceOf, updateRate } from '../services/pricing.js';
import { clearCatalogCache } from '../services/catalog.js';
import { refreshCardKingdomCache } from '../services/cardkingdom.js';

const COLS = ['products', 'orders', 'requests', 'offers', 'settings'];
const VALID_GAMES = new Set(['mtg', 'pkm', 'ygo', 'op']);
const SETTING_KEYS = [
  'store',
  'banner',
  'wa',
  'bank',
  'nequi',
  'bancolombia',
  'llave',
  'showEncargos',
  'showYgo',
  'showOp',
  'showGrade',
  'gradeText',
  'minDeposit',
  'trmManual'
];

const pricingView = () => ({ ...pricing(), rate: currentRate(), trm: read('rate') });

const PRODUCT_IMG_DIR = path.join(config.publicDir, 'img', 'cards');

class ValidationError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}

function saveProductImageDataUrl(img) {
  if (typeof img !== 'string' || !img.startsWith('data:image/')) return img;
  const mt = /^data:image\/(jpeg|png|webp|gif|avif);base64,(.+)$/i.exec(img);
  if (!mt) throw new ValidationError('Formato de imagen no válido. Usa JPG, PNG o WebP.');
  const buf = Buffer.from(mt[2], 'base64');
  if (buf.length > 6e6) throw new ValidationError('La imagen pesa más de 6 MB.');
  const ext = mt[1].toLowerCase() === 'jpeg' ? 'jpg' : mt[1].toLowerCase();
  fs.mkdirSync(PRODUCT_IMG_DIR, { recursive: true });
  const fileName = `${uid('img')}.${ext}`;
  fs.writeFileSync(path.join(PRODUCT_IMG_DIR, fileName), buf);
  return `/img/cards/${fileName}`;
}

function normalizeProof(proof, order = null) {
  const raw = proof ?? order?.proofData ?? order?.proofUrl ?? order?.receipt ?? null;
  if (!raw) return null;
  if (typeof raw === 'string') {
    const cleaned = raw.trim();
    return cleaned ? { name: 'comprobante', data: cleaned } : null;
  }
  if (typeof raw === 'object') {
    const data = String(raw.data || raw.url || '').trim();
    if (!data) return null;
    return {
      name: String(raw.name || 'comprobante').slice(0, 120),
      data
    };
  }
  return null;
}

function normalizeProductPatch(raw = {}, existing = null) {
  const out = { ...raw };
  delete out.id;
  if ('game' in out) {
    const g = String(out.game || '').trim().toLowerCase();
    out.game = VALID_GAMES.has(g) ? g : (existing?.game || 'mtg');
  }
  if ('stock' in out) out.stock = Math.max(0, Math.floor(Number(out.stock) || 0));
  if ('manual' in out) out.manual = Math.max(0, Number(out.manual) || 0);
  if ('disc' in out) out.disc = Math.min(90, Math.max(0, Number(out.disc) || 0));
  if ('usd' in out) {
    const n = Number(out.usd);
    out.usd = out.usd === '' || out.usd == null || Number.isNaN(n) ? null : n;
  }
  if ('foil' in out) {
    out.foil = out.foil === true || out.foil === 1 || out.foil === '1' || out.foil === 'true';
  }
  if (!existing && !out.addedAt) out.addedAt = Date.now();
  return out;
}

function normalizeSettingsPatch(raw = {}) {
  const picked = pick(raw, SETTING_KEYS);
  const out = {};
  for (const [k, v] of Object.entries(picked)) {
    if (v === undefined) continue;
    out[k] = typeof v === 'string' ? v.trim() : v;
  }
  return out;
}

(function migrateProductImages() {
  try {
    const list = read('products');
    if (!Array.isArray(list) || !list.length) return;
    let moved = 0;
    for (const p of list) {
      if (!/^\/uploads\/img[a-f0-9]+\.(jpg|png|webp|gif|avif)$/i.test(p.img || '')) continue;
      const src = path.join(config.dataDir, p.img);
      if (!fs.existsSync(src)) continue;
      fs.mkdirSync(PRODUCT_IMG_DIR, { recursive: true });
      fs.copyFileSync(src, path.join(PRODUCT_IMG_DIR, path.basename(p.img)));
      p.img = '/img/cards/' + path.basename(p.img);
      moved++;
    }
    if (moved) {
      write('products', list);
      console.log(`Imágenes de productos movidas a la carpeta pública: ${moved}`);
    }
  } catch (e) {
    console.log('Migración de imágenes:', e.message);
  }
})();

export async function adminRoutes(q, r, p, b) {
  if (!isAdmin(q)) return json(r, 401, { error: 'No autorizado' });
  const [, , , col, key] = p.split('/'), m = q.method;
  try {
    if (col === 'import' && m === 'POST') {
      const payload = b && typeof b === 'object' ? b : {};
      const result = await importCsv(payload);
      clearCatalogCache();
      return json(r, 200, result);
    }
    if (col === 'export-csv' && m === 'GET') {
      const csv = exportCsv();
      r.writeHead(200, {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': 'attachment; filename="inventario-tcg.csv"'
      });
      return r.end(csv);
    }
    if (col === 'refresh' && m === 'POST') {
      if (key === 'rate') { await updateRate(); clearCatalogCache(); }
      else if (key === 'prices') { const updated = await refreshPrices(); clearCatalogCache(); return json(r, 200, { updated }); }
      else if (key === 'images') { const updated = await fillImages(); clearCatalogCache(); return json(r, 200, { updated }); }
      else if (key === 'ck') {
        const info = await refreshCardKingdomCache();
        clearCatalogCache();
        return json(r, 200, info);
      }
      return json(r, 200, { ok: 1 });
    }
    if (col === 'pricing') {
      if (m === 'PUT') { savePricing(b); clearCatalogCache(); }
      return json(r, 200, pricingView());
    }
    if (!COLS.includes(col)) return json(r, 404, { error: 'No existe' });
    if (col === 'settings') {
      if (m === 'PUT') {
        const current = read('settings');
        const base = current && typeof current === 'object' && !Array.isArray(current) ? current : {};
        const merged = { ...base, ...normalizeSettingsPatch(b || {}) };
        write('settings', merged);
        clearCatalogCache();
      }
      const saved = read('settings');
      return json(r, 200, {
        ...(saved && typeof saved === 'object' && !Array.isArray(saved) ? saved : {}),
        wompi: wompiReady(),
        wompiTest: String(config.wompi.pub || '').startsWith('pub_test')
      });
    }
    if (m === 'GET') {
      if (col === 'products') {
        return json(r, 200, read(col).map(x => ({ ...x, price: priceOf(x) })));
      }
      if (col === 'orders') {
        return json(r, 200, read(col).map(o => ({ ...o, proof: normalizeProof(o.proof, o) })));
      }
      return json(r, 200, read(col));
    }
    if (m === 'PUT' && col === 'orders') {
      const updated = updateOrder(key, b) || {};
      return json(r, 200, { ...updated, proof: normalizeProof(updated.proof, updated) });
    }
    if (m === 'PUT') {
      if (!key) return json(r, 400, { error: 'Falta el ID del registro' });
      let body = { ...(b && typeof b === 'object' ? b : {}) };
      const list = read(col), i = list.findIndex(x => x.id === key);
      if (col === 'products') {
        if (body.img) body.img = saveProductImageDataUrl(body.img);
        body = normalizeProductPatch(body, i >= 0 ? list[i] : null);
      }
      if (i < 0) list.push({ ...body, id: key });
      else list[i] = { ...list[i], ...body, id: key };
      write(col, list);
      if (col === 'products') clearCatalogCache();
      return json(r, 200, { ok: 1, id: key, img: body.img });
    }
    if (m === 'DELETE') {
      if (!key) write(col, []);
      else write(col, read(col).filter(x => x.id !== key));
      if (col === 'products') clearCatalogCache();
      return json(r, 200, { ok: 1 });
    }
    json(r, 405, { error: 'Método no permitido' });
  } catch (e) {
    console.error('[adminRoutes error]:', col, m, e);
    const status = e instanceof ValidationError ? e.status : 502;
    json(r, status, { error: e.message });
  }
}
