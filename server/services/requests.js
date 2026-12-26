// Encargos con abono fijo de $10.000 COP
import { read, write, uid } from '../db.js';
import { pick } from '../utils.js';

export function createRequest(b) {
  const deposit = 10000; // Valor fijo e inmodificable
  const allowed = ['nequi', 'bancolombia', 'llave', 'transferencia'];
  const pay = allowed.includes(b.pay) ? b.pay : 'transferencia';
  const req = {
    id: uid('r'),
    ...pick(b, ['game', 'name', 'set', 'qty', 'who', 'contact', 'note']),
    deposit,
    pay,
    depositStatus: 'pendiente',
    status: 'nuevo',
    ts: Date.now()
  };
  write('requests', [...read('requests'), req]);
  return { id: req.id, deposit, payUrl: null };
}

export function markDeposit(id) {
  const list = read('requests'), r = list.find(x => x.id === id);
  if (r) { r.depositStatus = 'pagado'; write('requests', list); }
}
