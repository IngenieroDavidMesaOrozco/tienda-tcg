import { api } from './api.js';
import { esc } from './utils.js';

export async function carouselHtml(key, fallback = []) {
  const imgs = await api('/api/carousel/' + key).catch(() => []);
  const slides = imgs.length
    ? imgs.map(u => `<div class="sl" style="height:220px;width:100%;flex:0 0 100%"><img src="${esc(u)}" alt="" loading="lazy" style="width:100%;height:100%;object-fit:cover;display:block"></div>`)
    : fallback.map(s => {
        const cardsHtml = (s.cards || []).filter(c => c.img).map(c => `
          <button type="button" data-open="${esc(c.id || '')}" title="${esc(c.name)}" style="background:none;border:0;padding:0;cursor:pointer;flex:0 0 auto;display:block">
            <img src="${esc(c.img)}" alt="${esc(c.name)}" loading="lazy" style="height:155px;width:110px;object-fit:contain;border-radius:8px;box-shadow:0 8px 18px rgba(0,0,0,0.5);display:block;background:rgba(0,0,0,0.2)">
          </button>`).join('');
        return `
          <div class="sl ph" style="--g:${s.color};width:100%;flex:0 0 100%;position:relative;overflow:hidden;display:flex;flex-direction:row;align-items:center;justify-content:space-between;padding:16px 64px;height:220px;min-height:220px;max-height:220px;gap:24px;box-sizing:border-box">
            <div style="position:relative;z-index:2;text-align:left;min-width:160px;max-width:250px;flex:0 0 auto">
              <b style="display:block;font-size:clamp(1.2rem,2.2vw,1.6rem);line-height:1.15;margin-bottom:6px;color:#fff">${esc(s.t)}</b>
              <span style="opacity:.9;font-size:.88rem;display:block;line-height:1.35;color:#fff">${esc(s.s)}</span>
            </div>
            <div style="position:relative;z-index:2;display:flex;align-items:center;gap:12px;overflow-x:auto;overflow-y:hidden;padding:4px 0;scrollbar-width:none;flex:1;justify-content:flex-end;min-width:0">
              ${cardsHtml}
            </div>
          </div>`;
      });
  if (!slides.length) return '';
  return `<div class="car" data-car style="width:100%;max-width:100%;height:220px;max-height:220px;overflow:hidden;position:relative;border-radius:16px;margin-bottom:18px"><div class="trk" style="display:flex;height:220px;width:100%;transition:transform .4s ease">${slides.join('')}</div><button type="button" class="cp" data-d="-1" aria-label="Anterior" style="position:absolute;left:12px;top:50%;transform:translateY(-50%);z-index:5;width:36px;height:36px;border-radius:50%;border:0;background:rgba(0,0,0,0.45);color:#fff;font-size:22px;cursor:pointer;display:flex;align-items:center;justify-content:center">‹</button><button type="button" class="cn" data-d="1" aria-label="Siguiente" style="position:absolute;right:12px;top:50%;transform:translateY(-50%);z-index:5;width:36px;height:36px;border-radius:50%;border:0;background:rgba(0,0,0,0.45);color:#fff;font-size:22px;cursor:pointer;display:flex;align-items:center;justify-content:center">›</button><div class="dots" style="position:absolute;bottom:8px;left:50%;transform:translateX(-50%);z-index:5">${slides.map((_, i) => `<i data-i="${i}"></i>`).join('')}</div></div>`;
}

export function initCarousels() {
  document.querySelectorAll('[data-car]').forEach(c => {
    const t = c.querySelector('.trk'), n = t.children.length; let i = 0, tm;
    const go = k => { i = (k + n) % n; t.style.transform = `translateX(-${i * 100}%)`; c.querySelectorAll('.dots i').forEach((d, j) => d.classList.toggle('on', j === i)); };
    const run = () => { clearInterval(tm); tm = setInterval(() => c.isConnected ? go(i + 1) : clearInterval(tm), 5000); };
    c.addEventListener('click', e => { const b = e.target.closest('[data-d],[data-i]'); if (b) { go(b.dataset.d ? i + +b.dataset.d : +b.dataset.i); run(); } });
    c.onmouseenter = () => clearInterval(tm); c.onmouseleave = run; go(0); run();
  });
}
