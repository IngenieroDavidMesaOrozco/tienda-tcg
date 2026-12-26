import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { searchExternal } from './server/services/catalog.js';

const root = path.dirname(fileURLToPath(import.meta.url));
const file = path.join(root, 'data', 'products.json');

const products = JSON.parse(fs.readFileSync(file, 'utf8'));
let updated = 0;

for (const p of products) {
  if (p.img || p.cat !== 'single') continue;
  console.log(`Buscando imagen para [${p.game}] ${p.name}...`);
  const results = await searchExternal(p.game, p.name);
  const match = results.find(x => x.img);
  if (match) {
    p.img = match.img;
    updated++;
    console.log(`  OK -> ${match.img}`);
  } else {
    console.log('  Sin resultados');
  }
}

fs.writeFileSync(file, JSON.stringify(products, null, 2));
console.log(`Listo. Imágenes actualizadas: ${updated}`);
