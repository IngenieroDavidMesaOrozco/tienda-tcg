import crypto from 'node:crypto';

export const pick = (obj, keys) => {
  const out = {};
  if (!obj || typeof obj !== 'object') return out;
  for (const k of keys) {
    if (Object.prototype.hasOwnProperty.call(obj, k)) out[k] = obj[k];
  }
  return out;
};

export const sha = (value, alg = 'sha256') =>
  crypto.createHash(alg).update(String(value ?? '')).digest('hex');
