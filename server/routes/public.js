// API pública: lo que usa el cliente en la tienda
import fs from 'node:fs';
import path from 'node:path';
import { read, write, uid } from '../db.js';
import { json } from '../http.js';
import { pick } from '../utils.js';
import { config } from '../config.js';
import { login, logout } from '../auth.js';
import { createOrder, updateOrder } from '../services/orders.js';
import { verifyEvent, wompiReady } from '../services/wompi.js';
import { priceOf } from '../services/pricing.js';
import { createRequest, markDeposit } from '../services/requests.js';
import { searchExternal } from '../services/catalog.js';

const UPLOADS_DIR = path.join(config.dataDir, 'uploads');

export async function publicRoutes(q, r, p, b) {
  const m = q.method;
  const ok = (o, headers = {}) => {
    if (headers && Object.keys(headers).length) {
      r.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', ...headers });
      r.end(JSON.stringify(o));
    } else {
      json(r, 200, o);
    }
    return true;
  };

  if (p === '/api/products') {
    const list = read('products');
    const items = Array.isArray(list) ? list.map(x => ({ ...x, price: priceOf(x) })) : [];
    return ok(items, { 'Cache-Control': 'no-store' });
  }

  if (p === '/api/settings') {
    const s = read('settings') || {};
    return ok({
      ...pick(s, [
        'store', 'banner', 'wa', 'bank', 'nequi', 'bancolombia', 'llave',
        'showEncargos', 'showYgo', 'showOp', 'showGrade', 'gradeText'
      ]),
      wompi: wompiReady(),
      minDeposit: 10000
    });
  }

  // Buscador en vivo de cartas externas (MTG, Pokémon, Yu-Gi-Oh!, One Piece)
  if (p === '/api/catalog/search' && m === 'GET') {
    const u = new URL(q.url, config.base);
    const game = (u.searchParams.get('game') || 'mtg').toLowerCase();
    const term = u.searchParams.get('q') || '';
    const type = u.searchParams.get('type') || 'all';
    const page = Math.max(1, Number(u.searchParams.get('page')) || 1);
    const cards = await searchExternal(game, term, type, page);
    return ok(cards);
  }

  const car = /^\/api\/carousel\/([a-z0-9_-]+)$/i.exec(p); // fotos que pongas en public/img/carousel/<juego>/
  if (car) {
    const dir = path.join(config.publicDir, 'img', 'carousel', car[1]);
    const files = fs.existsSync(dir)
      ? fs.readdirSync(dir).filter(f => /\.(jpe?g|png|webp|avif)$/i.test(f))
      : [];
    return ok(files.map(f => `/img/carousel/${car[1]}/${f}`));
  }

  if (m !== 'POST') return false;

  if (p === '/api/orders') {
    const o = createOrder(b);
    json(r, o.error ? 400 : 200, o);
    return true;
  }

  if (p === '/api/requests') {
    const x = createRequest(b);
    json(r, x.error ? 400 : 200, x);
    return true;
  }

  if (p === '/api/sell') { // el cliente ofrece una carta con foto
    const mt = /^data:image\/(jpeg|png|webp);base64,(.+)$/.exec(b?.photo || '');
    if (!mt) {
      json(r, 400, { error: 'Falta la foto de la carta' });
      return true;
    }
    const buf = Buffer.from(mt[2], 'base64');
    if (buf.length > 6e6) {
      json(r, 400, { error: 'La foto supera los 6 MB' });
      return true;
    }
    fs.mkdirSync(UPLOADS_DIR, { recursive: true });
    const id = uid('v');
    const ext = mt[1] === 'jpeg' ? 'jpg' : mt[1];
    const name = `${id}.${ext}`;
    fs.writeFileSync(path.join(UPLOADS_DIR, name), buf);
    const currentOffers = read('offers');
    const offersList = Array.isArray(currentOffers) ? currentOffers : [];
    write('offers', [
      ...offersList,
      {
        id,
        photo: '/uploads/' + name,
        ...pick(b || {}, ['game', 'name', 'set', 'cond', 'price', 'who', 'contact', 'note']),
        status: 'nueva',
        ts: Date.now()
      }
    ]);
    return ok({ ok: 1 });
  }

  if (p === '/api/login') {
    const c = login(b?.password);
    if (!c) {
      json(r, 401, { error: 'Clave incorrecta' });
      return true;
    }
    json(r, 200, { ok: 1 }, { 'Set-Cookie': c });
    return true;
  }

  if (p === '/api/logout') {
    json(r, 200, { ok: 1 }, { 'Set-Cookie': logout(q) });
    return true;
  }

  if (p === '/api/wompi') { // Wompi nos avisa aquí cuando un pago se aprueba
    const t = b?.data?.transaction;
    if (verifyEvent(b) && t?.status === 'APPROVED') {
      if (String(t.reference || '').startsWith('r')) markDeposit(t.reference);
      else updateOrder(t.reference, { status: 'pagado' });
    }
    return ok({});
  }

  return false;
}
