import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const e = process.env;
const port = e.PORT || 3000;

export const config = {
  port,
  minDeposit: +e.MIN_DEPOSIT || 10000,
  pass: e.ADMIN_PASSWORD || 'admin123',
  base: e.BASE_URL || `http://localhost:${port}`,
  adminPath: e.ADMIN_SECRET_PATH || '/boveda-tcg-94x',
  dataDir: e.DATA_DIR ? path.resolve(e.DATA_DIR) : path.join(root, 'data'),
  publicDir: path.join(root, 'public'),
  adminDir: path.join(root, 'admin'),
  wompi: {
    pub: e.WOMPI_PUBLIC_KEY,
    integrity: e.WOMPI_INTEGRITY_SECRET,
    events: e.WOMPI_EVENTS_SECRET
  },
  db: {
    url: e.DATABASE_URL || '',
    host: e.DB_HOST || '127.0.0.1',
    port: Number(e.DB_PORT || 3306),
    user: e.DB_USER || '',
    password: e.DB_PASSWORD || '',
    database: e.DB_NAME || ''
  }
};
