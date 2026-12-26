export const $ = (s, r = document) => r.querySelector(s);
export const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const cop = n => '$' + Math.round(n).toLocaleString('es-CO') + ' COP';
export const eff = p => p.price * (1 - (p.disc || 0) / 100);
export const opts = (a, v) => a.map(x => `<option${x == v ? ' selected' : ''}>${esc(x)}</option>`).join('');
export const wait = ms => new Promise(r => setTimeout(r, ms));

export function toast(t) {
  const e = document.createElement('div'); e.className = 'ts'; e.textContent = t;
  document.body.append(e); setTimeout(() => e.remove(), 3300);
}
let md;
export const modal = {
  open(html) {
    if (!md) { md = document.createElement('div'); md.id = 'md'; md.innerHTML = '<div></div>'; md.onclick = e => e.target === md && modal.close(); document.body.append(md); }
    md.firstChild.innerHTML = html; requestAnimationFrame(() => md.classList.add('on'));
  },
  close() { md?.classList.remove('on'); },
};
