import fs from 'node:fs';
import path from 'node:path';

const MIME = {
  '.html': 'text/html;charset=utf-8',
  '.js': 'text/javascript;charset=utf-8',
  '.css': 'text/css;charset=utf-8',
  '.svg': 'image/svg+xml',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.gif': 'image/gif',
  '.pdf': 'application/pdf'
};

export const json = (r, c, o, h = {}) => {
  r.writeHead(c, { 'Content-Type': 'application/json;charset=utf-8', ...h });
  r.end(JSON.stringify(o));
};

export const readBody = q => new Promise((resolve, reject) => {
  const limit = String(q.url || '').startsWith('/api/admin/') ? 25e6 : 10e6;
  let body = '', big = false;
  q.setEncoding('utf8');

  q.on('data', chunk => {
    if (big) return;
    body += chunk;
    if (body.length > limit) { big = true; body = ''; }
  });

  q.on('end', () => {
    if (big) return reject(Object.assign(new Error('El archivo es demasiado grande'), { status: 413 }));
    try {
      resolve(body ? JSON.parse(body) : {});
    } catch {
      resolve({});
    }
  });

  q.on('error', reject);
});

export function sendFile(r, root, rel) {
  const base = path.resolve(root);
  const requested = String(rel || '').replace(/^[/\\]+/, '');
  const file = path.resolve(base, requested);
  const relative = path.relative(base, file);

  if (
    !relative ||
    relative.startsWith('..') ||
    path.isAbsolute(relative) ||
    !fs.existsSync(file) ||
    fs.statSync(file).isDirectory()
  ) {
    r.writeHead(404);
    return r.end('No encontrado');
  }

  const ext = path.extname(file).toLowerCase();
  const isAsset = ext === '.js' || ext === '.css' || ext === '.html';

  r.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': isAsset ? 'no-cache' : 'public, max-age=3600'
  });

  fs.createReadStream(file).pipe(r);
}
