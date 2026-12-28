import fs from 'node:fs';
import crypto from 'node:crypto';
import mysql from 'mysql2/promise';
import { config } from './config.js';

const dir = config.dataDir;
fs.mkdirSync(`${dir}/uploads`, { recursive: true });

export const uid = p => p + crypto.randomBytes(5).toString('hex');

const COLS = ['products', 'orders', 'requests', 'offers', 'settings', 'pricing', 'rate'];
const defaults = {
  settings: { store: 'Oriente TCG', banner: 'Envíos a toda Colombia', wa: '', bank: '' },
  pricing: {},
  rate: {},
  products: [],
  orders: [],
  requests: [],
  offers: []
};

const cache = Object.fromEntries(COLS.map(k => [k, structuredClone(defaults[k])]));
let pool = null;

function getPool() {
  if (!config.db.url && (!config.db.database || !config.db.user)) return null;
  if (!pool) {
    pool = config.db.url
      ? mysql.createPool(config.db.url)
      : mysql.createPool({
          host: config.db.host,
          port: config.db.port,
          user: config.db.user,
          password: config.db.password,
          database: config.db.database,
          waitForConnections: true,
          connectionLimit: 5,
          charset: 'utf8mb4'
        });
  }
  return pool;
}

async function persistRow(col, value) {
  const db = getPool();
  if (!db) return;
  const payload = JSON.stringify(value);
  await db.execute(
    'INSERT INTO store_data (col_name, payload) VALUES (?, ?) ON DUPLICATE KEY UPDATE payload = VALUES(payload)',
    [col, payload]
  );
}

export async function initDb() {
  try {
    const db = getPool();
    if (!db) {
      console.warn('[DB] MySQL no configurado (falta DATABASE_URL o DB_USER/DB_NAME). Usando memoria.');
      return;
    }

    await db.execute(
      'CREATE TABLE IF NOT EXISTS store_data (col_name VARCHAR(32) PRIMARY KEY, payload LONGTEXT NOT NULL, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4'
    );

    const [rows] = await db.execute('SELECT col_name, payload FROM store_data');
    const seen = new Set();

    for (const row of rows) {
      if (!COLS.includes(row.col_name)) continue;
      try {
        cache[row.col_name] = JSON.parse(row.payload);
        seen.add(row.col_name);
      } catch {
        cache[row.col_name] = structuredClone(defaults[row.col_name]);
      }
    }

    if (!seen.has('products')) {
      const seed = [
        ['mtg', 'Dismember', 'New Phyrexia', '57', 16100, 15, 5, 1],
        ['mtg', 'Rishadan Port', 'Mystery Booster 2', '241', 268900, 15, 2, 1],
        ['mtg', 'Aetherdrift Bundle', 'Aetherdrift', '', 220000, 0, 2, 0],
        ['pkm', 'Charizard ex', 'Obsidian Flames', '125', 95000, 0, 3, 1],
        ['pkm', 'Pikachu V', 'Vivid Voltage', '43', 18000, 10, 0, 0],
        ['ygo', 'Blue-Eyes White Dragon', 'LOB', '1', 120000, 0, 1, 0],
        ['op', 'Monkey D. Luffy', 'Romance Dawn', '1', 45000, 5, 4, 1],
        ['mtg', 'Counter Surge Challenger Deck', 'Challenger', '', 80000, 0, 0, 0]
      ].map(x => ({
        id: uid('p'),
        game: x[0],
        cat: x[3] ? 'single' : 'sellado',
        name: x[1],
        set: x[2],
        num: x[3],
        price: x[4],
        disc: x[5],
        stock: x[6],
        foil: !!x[7],
        lang: 'EN',
        img: ''
      }));
      cache.products = seed;
      await persistRow('products', seed);
    }

    for (const col of COLS) {
      if (!seen.has(col) && col !== 'products') {
        await persistRow(col, cache[col]);
      }
    }

    console.log('[DB] MySQL conectado correctamente.');
  } catch (err) {
    console.error('[DB] Error conectando a MySQL:', err.message);
  }
}

export const read = n => {
  if (!COLS.includes(n)) return [];
  return structuredClone(cache[n] ?? defaults[n] ?? []);
};

export const write = (n, v) => {
  if (!COLS.includes(n)) return;
  const cloned = structuredClone(v);
  cache[n] = cloned;
  persistRow(n, cloned).catch(err => {
    console.error(`[DB write error ${n}]:`, err.message);
  });
};
