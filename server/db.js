// Almacenamiento simple en archivos JSON (data/). Para crecer, cámbialo por PostgreSQL sin tocar el resto.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from './config.js';

const dir = config.dataDir;
fs.mkdirSync(path.join(dir, 'uploads'), { recursive: true });

export const uid = p => p + crypto.randomBytes(5).toString('hex');

const defaults = {
  settings: { store: 'Mi Tienda', banner: 'Envíos a toda Colombia', wa: '', bank: '' },
  pricing: {},
  rate: {}
};

export const read = n => {
  try {
    return JSON.parse(fs.readFileSync(path.join(dir, `${n}.json`), 'utf8'));
  } catch {
    return defaults[n] ?? [];
  }
};

export const write = (n, v) => {
  fs.mkdirSync(dir, { recursive: true });
  const target = path.join(dir, `${n}.json`);
  const tmp = path.join(dir, `.${n}.${process.pid}.${Date.now()}.tmp`);
  const payload = JSON.stringify(v, null, 1);
  fs.writeFileSync(tmp, payload, 'utf8');
  fs.renameSync(tmp, target);
};

if (!fs.existsSync(path.join(dir, 'products.json'))) {
  write('products', [
    ['mtg', 'Dismember', 'New Phyrexia', '57', 16100, 15, 5, 1],
    ['mtg', 'Rishadan Port', 'Mystery Booster 2', '241', 268900, 15, 2, 1],
    ['mtg', 'Aetherdrift Bundle', 'Aetherdrift', '', 220000, 0, 2, 0],
    ['pkm', 'Charizard ex', 'Obsidian Flames', '125', 95000, 0, 3, 1],
    ['pkm', 'Pikachu V', 'Vivid Voltage', '43', 18000, 10, 0, 0],
    ['ygo', 'Blue-Eyes White Dragon', 'LOB', '1', 120000, 0, 1, 0],
    ['op', 'Monkey D. Luffy', 'Romance Dawn', '1', 45000, 5, 4, 1],
    ['mtg', 'Counter Surge Challenger Deck', 'Challenger', '', 80000, 0, 0, 0],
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
  })));
}
