import crypto from 'node:crypto';
import { config } from './config.js';

const sessions = new Set();
const cookies = q => Object.fromEntries(
  (q.headers.cookie || '')
    .split(';')
    .filter(Boolean)
    .map(c => {
      const i = c.indexOf('=');
      return [c.slice(0, i).trim(), c.slice(i + 1)];
    })
);

export const isAdmin = q => sessions.has(cookies(q).adm);

export function login(pass) {
  if (typeof pass !== 'string' || pass !== config.pass) return null;
  const t = crypto.randomBytes(24).toString('hex');
  sessions.add(t);
  return `adm=${t}; HttpOnly; SameSite=Lax; Path=/; Max-Age=28800`;
}

export function logout(q) {
  sessions.delete(cookies(q).adm);
  return 'adm=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0';
}
