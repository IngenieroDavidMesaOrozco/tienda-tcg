import http from 'node:http';
import { config } from './config.js';
import { json, readBody, sendFile } from './http.js';
import { isAdmin } from './auth.js';
import { publicRoutes } from './routes/public.js';
import { adminRoutes } from './routes/admin.js';
import { wompiReady } from './services/wompi.js';
import { updateRate } from './services/pricing.js';
import { refreshPrices } from './services/importer.js';
import { initDb } from './db.js';

async function start() {
  await initDb();

  http.createServer(async (q, r) => {
    try {
      const p = new URL(q.url, config.base).pathname;
      if (p.startsWith('/api/')) {
        const b = ['GET', 'DELETE'].includes(q.method) ? {} : await readBody(q);
        if (p.startsWith('/api/admin/')) return await adminRoutes(q, r, p, b);
        if (await publicRoutes(q, r, p, b)) return;
        return json(r, 404, { error: 'No existe' });
      }

      // Ruta secreta configurada en config.js
      if (p === config.adminPath) {
        return sendFile(r, config.adminDir, isAdmin(q) ? 'panel.html' : 'login.html');
      }

      // Permite cargar login.html directamente para iniciar sesión
      if (p === '/admin/login.html') {
        return sendFile(r, config.adminDir, 'login.html');
      }

      // El resto de /admin/* (panel.html, panel.js, tabs.js, etc.) y /uploads/* exigen sesión
      if (p.startsWith('/admin/') || p.startsWith('/uploads/')) {
        if (!isAdmin(q)) {
          if (p === '/admin/panel.html') {
            r.writeHead(302, { Location: '/admin/login.html' });
            return r.end();
          }
          r.writeHead(401);
          return r.end('No autorizado');
        }
        return p.startsWith('/admin/')
          ? sendFile(r, config.adminDir, p.slice(7))
          : sendFile(r, config.dataDir, p);
      }

      return sendFile(r, config.publicDir, p === '/' || p === '/gracias' ? '/index.html' : p);
    } catch (e) {
      console.error(e);
      return json(r, 500, { error: 'Error del servidor' });
    }
  }).listen(config.port, () => {
    console.log(`Tienda: ${config.base}   Admin oculto: ${config.base}${config.adminPath}`);
    if (!wompiReady()) {
      console.log('Aviso: Wompi sin configurar. Pon WOMPI_PUBLIC_KEY y WOMPI_INTEGRITY_SECRET en .env para activar el pago en línea.');
    }
  });

  // Tareas automáticas: dólar del día (TRM) cada 6 horas y precios en USD de Scryfall cada 24 horas
  const rateJob = () => updateRate()
    .then(v => console.log('TRM actualizada:', v))
    .catch(e => console.log('TRM no disponible:', e.message));

  rateJob();
  setInterval(rateJob, 6 * 3600e3);
  setInterval(() => refreshPrices()
    .then(n => console.log('Precios USD actualizados:', n))
    .catch(e => console.log('Precios no actualizados:', e.message)), 24 * 3600e3);
}

start().catch(err => {
  console.error('Error al iniciar el servidor:', err);
});
