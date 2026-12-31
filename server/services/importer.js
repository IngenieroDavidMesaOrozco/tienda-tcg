// Importa inventario desde CSV: ManaBox (Magic, con imágenes y precios de Card Kingdom / Scryfall) o cualquier CSV
import fs from 'node:fs';
import path from 'node:path';
import { read, write } from '../db.js';
import { sha } from '../utils.js';
import { config } from '../config.js';
import { parseCsv } from './csv.js';
import { getCardKingdomPrice } from './cardkingdom.js';

const UA = { 'User-Agent': `TiendaTCG/2.0 (${config.base})`, Accept: 'application/json;q=0.9,*/*;q=0.8' };
const IMG = path.join(config.publicDir, 'img/cards');
const wait = ms => new Promise(r => setTimeout(r, ms));
export const condOf = s => {
  s = String(s).toLowerCase();
  return /near|^nm|mint/.test(s) ? 'NM'
    : /slight|light|^lp|^sp/.test(s) ? 'LP'
    : /moder|^mp/.test(s) ? 'MP'
    : /heav|^hp/.test(s) ? 'HP'
    : /damag|^dmg|poor/.test(s) ? 'DMG'
    : 'NM';
};
const usdFor = (c, f) => {
  const p = c.prices || {};
  const v = f === 'foil' ? p.usd_foil : f === 'etched' ? p.usd_etched : p.usd;
  return v ? +v : null;
};

async function pool(items, n, fn) {
  let i = 0;
  await Promise.all(Array.from({ length: n }, async () => {
    while (i < items.length) await fn(items[i++]).catch(() => {});
  }));
}

async function scryfall(ids) {
  const out = new Map();
  for (let i = 0; i < ids.length; i += 75) {
    const r = await fetch('https://api.scryfall.com/cards/collection', {
      method: 'POST',
      headers: { ...UA, 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifiers: ids.slice(i, i + 75).map(id => ({ id })) })
    });
    if (!r.ok) throw new Error('Scryfall respondió ' + r.status);
    for (const c of (await r.json()).data) out.set(c.id, c);
    if (i + 75 < ids.length) await wait(600);
  }
  return out;
}

async function saveImage(c) {
  const url = (c.image_uris || c.card_faces?.[0]?.image_uris || {}).normal;
  if (!url) return '';
  fs.mkdirSync(IMG, { recursive: true });
  const f = path.join(IMG, c.id + '.jpg');
  if (!fs.existsSync(f)) {
    const r = await fetch(url, { headers: UA });
    if (!r.ok) return '';
    fs.writeFileSync(f, Buffer.from(await r.arrayBuffer()));
  }
  return '/img/cards/' + c.id + '.jpg';
}

function upsert(list, incoming, mode) {
  const byId = new Map(list.map(p => [p.id, p]));
  let created = 0, updated = 0;
  for (const p of incoming) {
    const old = byId.get(p.id);
    if (!old) {
      list.push(p);
      created++;
    } else {
      Object.assign(old, p, {
        stock: mode === 'add' ? old.stock + p.stock : p.stock,
        img: p.img || old.img,
        addedAt: old.addedAt || p.addedAt
      });
      updated++;
    }
  }
  return { created, updated };
}

async function importMagic(rows, mode, warnings, stats) {
  const groups = new Map(), now = Date.now();
  stats.rawRows = rows.length;

  for (const r of rows) {
    const qty = parseInt(r.quantity) || 0;
    if (!r.scryfallid || qty < 1) {
      stats.skippedRows++;
      warnings.push('Fila omitida: ' + (r.name || '(sin nombre)'));
      continue;
    }
    const finish = /etched/i.test(r.foil) ? 'etched' : /foil/i.test(r.foil) ? 'foil' : 'normal';
    const cond = condOf(r.condition);
    const lang = (r.language || 'en').toLowerCase();
    const key = [r.scryfallid, finish, cond, lang].join('|');
    const g = groups.get(key) || {
      id: r.scryfallid,
      name: r.name || r.scryfallid,
      set: r.setname || r.setcode || '',
      num: r.collectornumber || '',
      purchasePrice: parseFloat(r.purchaseprice) || 0,
      purchaseCurrency: (r.purchasepricecurrency || '').toUpperCase(),
      addedAt: r.added ? (Date.parse(r.added) || now) : now,
      finish, cond, lang, qty: 0, key
    };
    g.qty += qty;
    groups.set(key, g);
  }

  let cards = new Map();
  let imgs = new Map();
  try {
    cards = await scryfall([...new Set([...groups.values()].map(g => g.id))]);
    await pool([...cards.values()], 6, async c => imgs.set(c.id, await saveImage(c)));
  } catch (err) {
    warnings.push('No se pudo conectar con Scryfall (' + err.message + '). Se importaron las cartas con los datos del CSV de ManaBox.');
  }

  const incoming = [];
  for (const g of groups.values()) {
    const c = cards.get(g.id);
    const cardName = c ? c.name : g.name;
    const ck = await getCardKingdomPrice({ scryfallId: g.id, name: cardName, isFoil: g.finish !== 'normal' });
    const usd = ck?.priceRetail
      ?? (c ? usdFor(c, g.finish) : null)
      ?? (g.purchaseCurrency === 'USD' && g.purchasePrice > 0 ? g.purchasePrice : null);

    const fixedCop = !usd && g.purchaseCurrency === 'COP' && g.purchasePrice > 0 ? Math.round(g.purchasePrice) : undefined;
    if (!usd && !fixedCop) warnings.push(`Sin precio: ${cardName} (${g.finish}). Ponle un precio fijo.`);
    incoming.push({
      id: 'm' + sha(g.key).slice(0, 10),
      game: 'mtg',
      cat: 'single',
      name: cardName,
      set: c ? c.set_name : g.set,
      num: c ? c.collector_number : g.num,
      foil: g.finish !== 'normal',
      finish: g.finish,
      lang: g.lang.toUpperCase(),
      cond: g.cond,
      sid: g.id,
      img: imgs.get(g.id) || '',
      usd,
      ...(fixedCop ? { price: fixedCop } : {}),
      stock: g.qty,
      src: 'manabox',
      addedAt: g.addedAt
    });
  }
  stats.grouped = incoming.length;
  stats.mergedRows = Math.max(0, stats.rawRows - stats.skippedRows - stats.grouped);
  return incoming;
}

function importGeneric(rows, game, warnings, stats) {
  const g = (r, ...ks) => { for (const k of ks) if (r[k]) return r[k]; return ''; };
  const groups = new Map(), now = Date.now();
  stats.rawRows = rows.length;

  for (const r of rows) {
    const name = g(r, 'productname', 'cardname', 'name');
    if (!name) {
      stats.skippedRows++;
      continue;
    }
    const set = g(r, 'setname', 'set', 'expansion', 'edition');
    const num = g(r, 'cardnumber', 'number', 'collectornumber', 'printnumber');
    const variance = g(r, 'variance', 'printing', 'finish', 'foil');
    const cond = condOf(g(r, 'condition', 'cardcondition'));
    const key = [game, name, set, num, variance, cond].join('|');
    const e = groups.get(key) || {
      key, name, set, num, cond,
      foil: /foil|holo|reverse/i.test(variance),
      usd: parseFloat(g(r, 'marketprice', 'market', 'currentprice')) || null,
      img: g(r, 'imageurl', 'image'),
      qty: 0
    };
    e.qty += parseInt(g(r, 'quantity', 'qty', 'count')) || 1;
    groups.set(key, e);
  }
  if (![...groups.values()].some(e => e.usd)) {
    warnings.push('El archivo no trae precio de mercado en USD: ponles precio fijo en COP a las cartas.');
  }
  const incoming = [...groups.values()].map(e => ({
    id: 'i' + sha(e.key).slice(0, 10),
    game,
    cat: 'single',
    name: e.name,
    set: e.set,
    num: e.num,
    foil: e.foil,
    lang: 'EN',
    cond: e.cond,
    usd: e.usd,
    img: e.img,
    stock: e.qty,
    src: 'csv',
    addedAt: now
  }));
  stats.grouped = incoming.length;
  stats.mergedRows = Math.max(0, stats.rawRows - stats.skippedRows - stats.grouped);
  return incoming;
}

export async function importCsv({ csv, game = 'mtg', mode = 'set' }) {
  const rows = parseCsv(String(csv || ''));
  const warnings = [];
  const stats = { rawRows: 0, skippedRows: 0, mergedRows: 0, grouped: 0 };
  if (!rows.length) throw new Error('El archivo está vacío o no es un CSV');

  const isMana = 'scryfallid' in rows[0] && 'quantity' in rows[0];
  const incoming = isMana
    ? await importMagic(rows, mode, warnings, stats)
    : importGeneric(rows, game, warnings, stats);
  if (!incoming.length) throw new Error('No encontré cartas en el archivo. Revisa que tenga una columna Name y Quantity.');

  const list = mode === 'replace' ? [] : read('products');
  const res = upsert(list, incoming, mode);
  write('products', list);
  return {
    ...res,
    ...stats,
    totalAfterImport: list.length,
    source: isMana ? 'manabox' : 'CSV genérico',
    warnings
  };
}

export function exportCsv() {
  const list = read('products') || [];
  const header = 'Name,Set code,Collector number,Quantity,Foil,Language,Condition,Scryfall ID,Purchase price,Game';
  const rows = list.map(p => [
    `"${String(p.name || '').replace(/"/g, '""')}"`,
    `"${String(p.set || '').replace(/"/g, '""')}"`,
    p.num || '',
    p.stock || 0,
    p.foil ? 'foil' : 'normal',
    (p.lang || 'EN').toLowerCase(),
    p.cond || 'NM',
    p.sid || '',
    p.usd || 0,
    p.game || 'mtg'
  ].join(','));
  return [header, ...rows].join('\n');
}

export async function fillImages(limit = 60) {
  const list = read('products');
  let n = 0;
  for (const p of list.filter(x => x.game === 'mtg' && x.cat === 'single' && !x.img).slice(0, limit)) {
    try {
      const r = await fetch('https://api.scryfall.com/cards/named?fuzzy=' + encodeURIComponent(p.name), { headers: UA });
      if (r.ok) {
        const img = await saveImage(await r.json());
        if (img) { p.img = img; n++; }
      }
    } catch {}
    await wait(600);
  }
  write('products', list);
  return n;
}

export async function refreshPrices() {
  const list = read('products');
  const mtgSingles = list.filter(p => p.game === 'mtg' && p.cat === 'single');
  const ids = [...new Set(mtgSingles.filter(p => p.sid).map(p => p.sid))];
  const cards = ids.length ? await scryfall(ids).catch(() => new Map()) : new Map();

  let n = 0;
  for (const p of mtgSingles) {
    const isFoil = p.foil || (p.finish && p.finish !== 'normal');
    const ck = await getCardKingdomPrice({ scryfallId: p.sid, name: p.name, isFoil });
    if (ck?.priceRetail > 0) {
      p.usd = ck.priceRetail;
      n++;
    } else if (p.sid && cards.has(p.sid)) {
      const fallbackUsd = usdFor(cards.get(p.sid), p.finish || 'normal');
      if (fallbackUsd) { p.usd = fallbackUsd; n++; }
    }
  }
  write('products', list);
  return n;
}
