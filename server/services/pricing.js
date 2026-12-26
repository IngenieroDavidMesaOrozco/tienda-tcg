// Precios: dólar del día (TRM oficial de Colombia) + tu margen, o el precio fijo que tú pongas
import { read, write } from '../db.js';
const DEF = { mode: 'trm', manualRate: 4000, margin: 10, round: 100, cond: { NM: 1, LP: 0.9, MP: 0.8, HP: 0.65, DMG: 0.5 } };

export const pricing = () => { const s = read('pricing'); return { ...DEF, ...s, cond: { ...DEF.cond, ...s.cond } }; };
export const currentRate = () => { const p = pricing(), t = read('rate'); return p.mode === 'manual' || !t.value ? p.manualRate : t.value; };

// Orden: 1) precio fijo en COP  2) precio en USD x dólar x margen x factor de condición  3) precio antiguo
export function priceOf(p) {
  if (p.manual > 0) return Math.round(p.manual);
  if (p.usd > 0) {
    const c = pricing(), raw = p.usd * currentRate() * (1 + c.margin / 100) * (c.cond[p.cond || 'NM'] ?? 1);
    return Math.max(c.round, Math.round(raw / c.round) * c.round);
  }
  return Math.round(p.price || 0);
}
export async function updateRate() {                       // datos abiertos de la Superfinanciera
  const r = await fetch('https://www.datos.gov.co/resource/32sa-8pi3.json?$order=vigenciadesde%20DESC&$limit=1');
  if (!r.ok) throw new Error('TRM no disponible (' + r.status + ')');
  const [x] = await r.json(), v = parseFloat(x?.valor);
  if (!v) throw new Error('La TRM llegó vacía');
  write('rate', { value: v, date: String(x.vigenciadesde).slice(0, 10), fetched: Date.now() }); return v;
}
export const savePricing = b => write('pricing', {
  mode: b.mode === 'manual' ? 'manual' : 'trm', manualRate: +b.manualRate || DEF.manualRate, margin: +b.margin || 0, round: Math.max(1, +b.round || 100),
  cond: Object.fromEntries(Object.keys(DEF.cond).map(k => [k, +b.cond?.[k] || DEF.cond[k]])),
});
