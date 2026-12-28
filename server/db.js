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
  if (!config.db.database || !config.db.user) return null;
  if (!pool) {
    pool = mysql.createPool({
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
  const db = getPool();
  if (!db) {
    console.warn('[DB] MySQL no configurado (faltan DB_HOST/DB_USER/DB_NAME). Usando memoria.');
    return;
  }

  await db.execute(`
    CREATE TABLE IF NOT EXISTS store_data (
      col_name VARCHAR(32) PRIMARY KEY,
      payload LONGTEXT NOT NULL,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
  `);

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
      ['op', 'Monkey D. Luffy', 'Romance Dawn
