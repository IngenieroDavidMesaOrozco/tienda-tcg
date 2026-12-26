// Pagos con Wompi (Web Checkout). Docs: https://docs.wompi.co
import { config } from '../config.js';
import { sha } from '../utils.js';
const w = config.wompi;
export const wompiReady = () => !!(w.pub && w.integrity);

// 1) Link de pago: Wompi exige una firma SHA-256 de referencia + monto en centavos + moneda + secreto de integridad
export function checkoutUrl(order) {
  const cents = order.total * 100;
  const u = new URL('https://checkout.wompi.co/p/');
  u.search = new URLSearchParams({
    'public-key': w.pub, currency: 'COP', 'amount-in-cents': cents, reference: order.id,
    'signature:integrity': sha(`${order.id}${cents}COP${w.integrity}`), 'redirect-url': config.base + '/gracias',
  });
  return u.toString();
}
// 2) Evento (webhook): Wompi avisa el resultado y lo firmamos de vuelta con el secreto de eventos
export function verifyEvent(b) {
  const s = b.signature || {}; let v = '';
  for (const k of s.properties || []) v += k.split('.').reduce((a, c) => a?.[c], b.data);
  return !!w.events && sha(v + b.timestamp + w.events).toUpperCase() === String(s.checksum).toUpperCase();
}
