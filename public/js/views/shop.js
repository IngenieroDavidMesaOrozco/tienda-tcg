import { state } from '../state.js';
import { GAMES } from '../games.js';
import { esc, cop, eff } from '../utils.js';
import { addApiCardToCart, addToCart } from './cart.js';

const SHOP_PAGE_SIZE = 20;

let selectedType = 'all';
let selectedColor = 'all';
let selectedLang = 'all';
let sortBy = 'newest'; // 'newest' | 'price_desc' | 'price_asc'
let viewMode = 'grid'; // 'grid' | 'list'
let shopPage = 1;
let bgTimer = null;
let bgPool = [];
let bgWarming = false;
const failedBgUrls = new Set();
let latestLimit = 25;
let externalCards = [];
let externalKey = '';
let externalLoading = false;

const GAME_DESC = {
  mtg: 'Tierras, criaturas, hechizos y commander',
  pkm: 'Pokémon, entrenadores, energías y ex/V',
  ygo: 'Monstruos, mágicas, trampas y extra deck',
  op: 'Líderes, personajes, eventos y escenarios'
};

const GAME_FILTERS = {
  mtg: [
    { v: 'all', l: 'Todo' },
    { v: 't:creature', l: 'Criaturas' },
    { v: 't:land', l: 'Tierras' },
    { v: 't:artifact', l: 'Artefactos' },
    { v: 't:enchantment', l: 'Encantamientos' },
    { v: 't:instant', l: 'Instantáneos' },
    { v: 't:sorcery', l: 'Conjuros' },
    { v: 't:planeswalker', l: 'Planeswalkers' },
    { v: 'is:commander', l: 'Comandantes' },
    { v: 'local:precon', l: 'Precons' },
    { v: 'r:mythic', l: 'Míticas' },
    { v: 'r:rare', l: 'Raras' }
  ],
  pkm: [
    { v: 'all', l: 'Todo' },
    { v: 'supertype:Pokémon', l: 'Pokémon' },
    { v: 'supertype:Trainer', l: 'Entrenadores' },
    { v: 'supertype:Energy', l: 'Energías' },
    { v: 'subtypes:ex', l: 'ex' },
    { v: 'subtypes:V', l: 'V' },
    { v: 'subtypes:VMAX', l: 'VMAX' },
    { v: 'subtypes:VSTAR', l: 'VSTAR' },
    { v: 'subtypes:GX', l: 'GX' }
  ],
  ygo: [
    { v: 'all', l: 'Todo' },
    { v: 'Effect Monster', l: 'Efecto' },
    { v: 'Normal Monster', l: 'Normal' },
    { v: 'Spell Card', l: 'Mágicas' },
    { v: 'Trap Card', l: 'Trampas' },
    { v: 'Fusion Monster', l: 'Fusión' },
    { v: 'Synchro Monster', l: 'Sincro' },
    { v: 'XYZ Monster', l: 'Xyz' },
    { v: 'Link Monster', l: 'Link' }
  ],
  op: [
    { v: 'all', l: 'Todo' },
    { v: 'Leader', l: 'Líderes' },
    { v: 'Character', l: 'Personajes' },
    { v: 'Event', l: 'Eventos' },
    { v: 'Stage', l: 'Escenarios' }
  ]
};

const GAME_COLORS = {
  mtg: [
    { v: 'all', l: 'Todos', dot: 'linear-gradient(135deg,#f8fafc,#38bdf8,#1e293b,#ef4444,#22c55e)' },
    { v: 'c:w', l: 'Blanco', icon: 'https://svgs.scryfall.io/card-symbols/W.svg' },
    { v: 'c:u', l: 'Azul', icon: 'https://svgs.scryfall.io/card-symbols/U.svg' },
    { v: 'c:b', l: 'Negro', icon: 'https://svgs.scryfall.io/card-symbols/B.svg' },
    { v: 'c:r', l: 'Rojo', icon: 'https://svgs.scryfall.io/card-symbols/R.svg' },
    { v: 'c:g', l: 'Verde', icon: 'https://svgs.scryfall.io/card-symbols/G.svg' },
    { v: 'c:c', l: 'Incoloro', icon: 'https://svgs.scryfall.io/card-symbols/C.svg' },
    { v: 'c:m', l: 'Multicolor', dot: 'linear-gradient(135deg,#facc15,#ec4899,#6366f1)' }
  ],
  pkm: [
    { v: 'all', l: 'Todos', dot: 'linear-gradient(135deg,#ef4444,#3b82f6,#22c55e,#eab308)' },
    { v: 'types:Fire', l: 'Fuego', dot: '#f97316' },
    { v: 'types:Water', l: 'Agua', dot: '#38bdf8' },
    { v: 'types:Grass', l: 'Planta', dot: '#22c55e' },
    { v: 'types:Lightning', l: 'Eléctrico', dot: '#facc15' },
    { v: 'types:Psychic', l: 'Psíquico', dot: '#a855f7' },
    { v: 'types:Fighting', l: 'Lucha', dot: '#c2410c' },
    { v: 'types:Darkness', l: 'Oscuridad', dot: '#334155' },
    { v: 'types:Metal', l: 'Metálico', dot: '#94a3b8' },
    { v: 'types:Dragon', l: 'Dragón', dot: '#ca8a04' }
  ],
  op: [
    { v: 'all', l: 'Todos', dot: 'linear-gradient(135deg,#ef4444,#22c55e,#3b82f6,#a855f7,#eab308)' },
    { v: 'Red', l: 'Rojo', dot: '#ef4444' },
    { v: 'Green', l: 'Verde', dot: '#22c55e' },
    { v: 'Blue', l: 'Azul', dot: '#3b82f6' },
    { v: 'Purple', l: 'Morado', dot: '#a855f7' },
    { v: 'Black', l: 'Negro', dot: '#1e293b' },
    { v: 'Yellow', l: 'Amarillo', dot: '#facc15' }
  ]
};

const LANG_OPTIONS = [
  { v: 'all', l: 'Idioma: Todos' },
  { v: 'EN', l: 'EN' },
  { v: 'ES', l: 'ES' },
  { v: 'JP', l: 'JP' },
  { v: 'PT', l: 'PT' },
  { v: 'KO', l: 'KO' },
  { v: 'FR', l: 'FR' },
  { v: 'DE', l: 'DE' },
  { v: 'IT', l: 'IT' }
];

/** Normaliza texto para búsquedas tolerantes a espacios y acentos. */
function normText(v) {
  return String(v || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

function extractCardUuid(p) {
  if (p?.sid) return String(p.sid).trim();
  const raw = p?.img ? String(p.img).trim() : '';
  const match = raw.match(/\/img\/cards\/([0-9a-f-]{36})\.(?:jpg|jpeg|png|webp)$/i);
  return match ? match[1] : '';
}

function scryfallFallbackUrl(p) {
  const id = extractCardUuid(p);
  if (!id) return '';
  return `https://api.scryfall.com/cards/${encodeURIComponent(id)}?format=image&version=normal`;
}

function resolveCardImg(p) {
  const rawImg = p?.img ? String(p.img).trim() : '';
  const fallback = scryfallFallbackUrl(p);
  if (rawImg && /^\/img\/cards\/[0-9a-f-]{36}\./i.test(rawImg) && fallback) {
    return fallback;
  }
  if (rawImg && !failedBgUrls.has(rawImg)) return rawImg;
  return fallback;
}

function renderFilterBar(game) {
  const types = GAME_FILTERS[game] || [];
  const colors = GAME_COLORS[game] || [];

  const typeHtml = types.length
    ? `<div class="chip-row">${types.map(t =>
        `<button type="button" class="chip${selectedType === t.v ? ' active' : ''}" data-filter-type="${esc(t.v)}">${esc(t.l)}</button>`
      ).join('')}</div>`
    : '';

  const colorHtml = colors.length
    ? `<div class="chip-row">${colors.map(c => {
        const badge = c.icon
          ? `<img class="mana-ico" src="${esc(c.icon)}" alt="${esc(c.l)}" loading="lazy">`
          : `<span class="dot" style="background:${c.dot}"></span>`;
        return `<button type="button" class="chip chip-color${selectedColor === c.v ? ' active' : ''}" data-filter-color="${esc(c.v)}">${badge}${esc(c.l)}</button>`;
      }).join('')}</div>`
    : '';

  const controlsHtml = `
    <div class="shop-toolbar" style="display:flex;gap:10px;flex-wrap:wrap;align-items:center;justify-content:space-between;margin-top:8px">
      <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">
        <select id="shop-sort" aria-label="Ordenar por" style="padding:7px 10px;border-radius:10px;background:#141521;color:#fff;border:1px solid rgba(255,255,255,.16)">
          <option value="newest"${sortBy === 'newest' ? ' selected' : ''}>Novedad</option>
          <option value="price_desc"${sortBy === 'price_desc' ? ' selected' : ''}>Precio: mayor a menor</option>
          <option value="price_asc"${sortBy === 'price_asc' ? ' selected' : ''}>Precio: menor a mayor</option>
        </select>
        <select id="shop-lang" aria-label="Filtrar por idioma" style="padding:7px 10px;border-radius:10px;background:#141521;color:#fff;border:1px solid rgba(255,255,255,.16)">
          ${LANG_OPTIONS.map(o => `<option value="${o.v}"${selectedLang === o.v ? ' selected' : ''}>${esc(o.l)}</option>`).join('')}
        </select>
      </div>
      <div style="display:flex;gap:6px">
        <button type="button" class="chip${viewMode === 'grid' ? ' active' : ''}" data-view-mode="grid">Cuadros</button>
        <button type="button" class="chip${viewMode === 'list' ? ' active' : ''}" data-view-mode="list">Lista</button>
      </div>
    </div>`;

  return `<div class="filter-panel" id="filter-panel" style="position:sticky;top:12px;z-index:20;backdrop-filter:blur(10px)">${typeHtml}${colorHtml}${controlsHtml}</div>`;
}

function getActiveLabel(game) {
  const parts = [];
  const t = (GAME_FILTERS[game] || []).find(x => x.v === selectedType);
  if (t && t.v !== 'all') parts.push(t.l);
  const c = (GAME_COLORS[game] || []).find(x => x.v === selectedColor);
  if (c && c.v !== 'all') parts.push(c.l);
  if (selectedLang !== 'all') parts.push(selectedLang);
  return parts.length ? parts.join(' - ') : 'Todas';
}

function getBgImages() {
  const seen = new Set();
  const out = [];
  for (const p of state.products || []) {
    if (!(p.stock > 0)) continue;
    const src = resolveCardImg(p);
    if (!src || !/^(\/|https?:\/\/)/i.test(src) || failedBgUrls.has(src) || seen.has(src)) continue;
    seen.add(src);
    out.push(src);
  }
  return out;
}

function preloadImage(src, timeoutMs = 2500) {
  return new Promise(resolve => {
    const img = new Image();
    let done = false;
    const finish = ok => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (!ok) failedBgUrls.add(src);
      resolve(ok);
    };
    const timer = setTimeout(() => finish(false), timeoutMs);
    img.onload = () => finish(true);
    img.onerror = () => finish(false);
    img.src = src;
  });
}

async function warmBgPool() {
  if (bgWarming) return;
  bgWarming = true;
  try {
    const candidates = getBgImages().slice(0, 24);
    const valid = [];
    const batchSize = 4;
    for (let i = 0; i < candidates.length && valid.length < 8; i += batchSize) {
      const batch = candidates.slice(i, i + batchSize);
      const results = await Promise.all(batch.map(async src => ({ src, ok: await preloadImage(src) })));
      for (const r of results) {
        if (r.ok && !valid.includes(r.src)) valid.push(r.src);
      }
    }
    if (valid.length) bgPool = valid;
  } finally {
    bgWarming = false;
  }
}

function applyCarouselFrame(imgs, idx) {
  const heroEl = document.querySelector('.hero-bg-layer');
  const fanSlots = [...document.querySelectorAll('.hero .fan i')];
  const pool = bgPool.length ? bgPool : imgs;
  if (!pool.length) return;

  const mainSrc = pool[idx % pool.length];
  if (heroEl) heroEl.style.backgroundImage = `url("${mainSrc.replace(/"/g, '%22')}")`;

  fanSlots.forEach((slot, k) => {
    const src = pool[(idx + k) % pool.length];
    slot.style.backgroundImage = `url("${src.replace(/"/g, '%22')}"), linear-gradient(160deg, var(--c, #334155), #0f172a)`;
    slot.style.backgroundSize = 'cover';
    slot.style.backgroundPosition = 'center';
  });
}

function startBgCarousel() {
  clearInterval(bgTimer);
  const rawImgs = getBgImages();
  if (!rawImgs.length) return;

  let idx = 0;
  applyCarouselFrame(rawImgs, idx);
  warmBgPool().then(() => applyCarouselFrame(rawImgs, idx));

  bgTimer = setInterval(() => {
    const heroEl = document.querySelector('.hero-bg-layer');
    const fan = document.querySelector('.hero .fan');
    if (!heroEl && !fan) {
      clearInterval(bgTimer);
      return;
    }
    const imgs = getBgImages();
    if (!imgs.length) return;

    const activePool = bgPool.length ? bgPool : imgs;
    idx = (idx + 1) % activePool.length;
    applyCarouselFrame(imgs, idx);
    if (!bgWarming && bgPool.length < 3) warmBgPool();
  }, 4000);
}

function normalizeExtraCard(c, game) {
  const id = String(c.id || `ext-${game}-${encodeURIComponent(`${c.name || ''}-${c.set || ''}-${c.num || ''}`)}`);
  const price = Number(c.price) > 0 ? Number(c.price) : 5000;
  return {
    id,
    game: c.game || game,
    cat: c.cat || 'single',
    name: c.name || 'Carta',
    set: c.set || '',
    num: c.num || '',
    img: c.img || c.image || '',
    foil: Boolean(c.foil),
    price,
    disc: Number(c.disc) || 0,
    stock: Number(c.stock) > 0 ? Number(c.stock) : 10,
    cond: c.cond || 'NM',
    lang: c.lang || 'EN',
    type: c.type || '',
    rarity: c.rarity || '',
    color: c.color || '',
    colors: c.colors || '',
    _extra: true,
    encargo: true,
    source: 'api'
  };
}

function cardHtml(p, i = 0) {
  if (!(p.stock > 0) || !(p.price > 0)) return '';
  const g = GAMES[p.game] || { short: '', color: '#444' };
  const imgSrc = resolveCardImg(p);
  const fallback = scryfallFallbackUrl(p);
  const onErr = fallback && imgSrc !== fallback
    ? `if(!this.dataset.fb){this.dataset.fb='1';this.src='${esc(fallback)}';}else{this.closest('.art')?.classList.add('img-broken');this.remove();}`
    : `this.closest('.art')?.classList.add('img-broken');this.remove();`;

  return `<article class="c" style="--i:${i};--g:${g.color}">
    <div class="art" data-open="${esc(p.id)}" style="cursor:pointer">${imgSrc ? `<div class="${p.foil ? 'is-foil' : ''}"><img src="${esc(imgSrc)}" alt="${esc(p.name)}" loading="lazy" style="object-fit:contain" onerror="${onErr}"></div>` : `<b>${esc(p.name)}</b>`}</div>
    <div class="info">
      <h3 data-open="${esc(p.id)}" style="cursor:pointer">${esc(p.name)}${p.foil ? ' <span class="badge-foil">Foil</span>' : ''}</h3>
      <p class="m">${esc(g.short)}, ${esc(p.set || '')}${p.num ? ' #' + esc(p.num) : ''}${p.lang ? ' · ' + esc(p.lang) : ''}</p>
      <div class="pr"><b>${cop(eff(p))}</b></div>
      <button type="button" class="btn" data-add-card="${esc(p.id)}">Agregar</button>
    </div>
  </article>`;
}

function matchesColorFilter(p, game) {
  if (selectedColor === 'all') return true;
  const rawArr = Array.isArray(p.colors) ? p.colors : Array.isArray(p.color_identity) ? p.color_identity : [];
  const tokens = [
    ...rawArr.map(x => String(x).toUpperCase()),
    ...String(p.color || '').toUpperCase().split(/[\s,;/]+/),
    ...String(typeof p.colors === 'string' ? p.colors : '').toUpperCase().split(/[\s,;/]+/)
  ].filter(Boolean);

  if (game === 'mtg') {
    if (selectedColor === 'c:m') return tokens.filter(t => ['W', 'U', 'B', 'R', 'G'].includes(t)).length >= 2;
    if (selectedColor === 'c:c') return tokens.length === 0 || tokens.includes('C') || tokens.includes('COLORLESS');
    const code = selectedColor.replace(/^c:/i, '').toUpperCase();
    return tokens.includes(code);
  }
  if (game === 'pkm') {
    const typeName = normText(selectedColor.replace(/^types:/i, ''));
    const hay = normText(`${p.color || ''} ${p.colors || ''} ${p.type || ''} ${p.note || ''}`);
    return hay.includes(typeName);
  }
  if (game === 'op') {
    const target = normText(selectedColor);
    return tokens.some(t => normText(t) === target) || normText(`${p.color || ''} ${p.type || ''}`).includes(target);
  }
  return true;
}

function matchesLangFilter(p) {
  if (selectedLang === 'all') return true;
  return String(p.lang || 'EN').toUpperCase() === selectedLang;
}

function sortCards(list) {
  const arr = [...list];
  if (sortBy === 'price_desc') return arr.sort((a, b) => eff(b) - eff(a));
  if (sortBy === 'price_asc') return arr.sort((a, b) => eff(a) - eff(b));
  return arr.sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
}

function paginationHtml(totalItems, page) {
  const totalPages = Math.max(1, Math.ceil(totalItems / SHOP_PAGE_SIZE));
  if (totalPages <= 1) return '';
  const start = (page - 1) * SHOP_PAGE_SIZE + 1;
  const end = Math.min(page * SHOP_PAGE_SIZE, totalItems);
  return `
    <div class="pager" style="grid-column:1/-1;display:flex;justify-content:space-between;align-items:center;gap:12px;flex-wrap:wrap;margin:20px 0">
      <div class="pager-info">Mostrando ${start}-${end} de ${totalItems} - Página ${page} de ${totalPages}</div>
      <div class="pager-ctrl" style="display:flex;gap:8px">
        <button type="button" class="btn g" data-shop-page="${page - 1}"${page <= 1 ? ' disabled' : ''}>Anterior</button>
        <button type="button" class="btn g" data-shop-page="${page + 1}"${page >= totalPages ? ' disabled' : ''}>Siguiente</button>
      </div>
    </div>`;
}

async function fetchExternalFallback(game, q, type) {
  const key = `${game}|${type}|${normText(q)}`;
  if (key === externalKey || externalLoading) return;
  externalKey = key;
  externalLoading = true;
  try {
    const params = new URLSearchParams({ game, q, type, page: '1' });
    const res = await fetch(`/api/catalog/search?${params.toString()}`);
    const data = res.ok ? await res.json() : [];
    const list = Array.isArray(data)
      ? data
      : (data?.cards || data?.results || data?.items || []);
    externalCards = list
      .filter(c => c && (c.game === game || !c.game))
      .map(c => normalizeExtraCard({ ...c, game }, game));
    for (const item of externalCards) {
      if (!state.products.some(p => p.id === item.id)) {
        state.products.push(item);
      }
    }
  } catch {
    externalCards = [];
  } finally {
    externalLoading = false;
    const gEl = document.getElementById('grid');
    if (gEl && state.game === game) gEl.innerHTML = gridHtml();
  }
}

export function gridHtml() {
  const { f, game } = state;
  const q = normText(f.q || '');
  const targetGame = game;
  if (!targetGame) return '';

  const baseStock = state.products.filter(p => p.game === targetGame && p.stock > 0 && p.price > 0 && !p._extra);
  let matches = [];
  let sectionTitle = '';

  if (selectedType === 'local:precon') {
    matches = baseStock.filter(p => {
      const isSealedOrPrecon =
        p.cat === 'sealed' ||
        p.cat === 'sellado' ||
        p.cat === 'precon' ||
        /precon|mazo|deck|commander|bundle/i.test(normText(`${p.name} ${p.set || ''} ${p.type || ''}`));
      const matchesQuery = !q || normText(`${p.name} ${p.set || ''}`).includes(q);
      return isSealedOrPrecon && matchesQuery && matchesColorFilter(p, targetGame) && matchesLangFilter(p);
    });
    sectionTitle = `${GAMES[targetGame]?.short || ''} - Precons y sellados`;
  } else {
    matches = baseStock.filter(p => {
      const matchesQuery = !q || normText(`${p.name} ${p.set || ''} ${p.type || ''}`).includes(q);
      if (!matchesQuery || !matchesColorFilter(p, targetGame) || !matchesLangFilter(p)) return false;
      if (selectedType === 'r:mythic') return /mythic/i.test(p.rarity || '');
      if (selectedType === 'r:rare') return /rare/i.test(p.rarity || '');
      if (selectedType === 'is:commander') return /commander/i.test(`${p.type || ''} ${p.note || ''}`);
      if (selectedType.startsWith('t:')) {
        const t = selectedType.slice(2);
        return new RegExp(t, 'i').test(p.type || '');
      }
      return true;
    });
    sectionTitle = `${GAMES[targetGame]?.short || ''} - ${getActiveLabel(targetGame)}`;
  }

  let combined = sortCards(matches);
  if (matches.length < SHOP_PAGE_SIZE && selectedType !== 'local:precon') {
    const key = `${targetGame}|${selectedType}|${q}`;
    if (key !== externalKey) {
      queueMicrotask(() => fetchExternalFallback(targetGame, f.q || '', selectedType));
    }
    const existingKeys = new Set(matches.map(p => `${normText(p.name)}|${normText(p.set)}`));
    const extraMatches = sortCards(
      externalCards
        .filter(c => c.game === targetGame)
        .filter(c => !q || normText(`${c.name} ${c.set || ''} ${c.type || ''}`).includes(q))
        .filter(c => matchesColorFilter(c, targetGame) && matchesLangFilter(c))
        .filter(c => !existingKeys.has(`${normText(c.name)}|${normText(c.set)}`))
    ).slice(0, SHOP_PAGE_SIZE - matches.length);
    combined = [...combined, ...extraMatches];
  }

  const totalPages = Math.max(1, Math.ceil(combined.length / SHOP_PAGE_SIZE));
  shopPage = Math.min(Math.max(1, shopPage), totalPages);
  const start = (shopPage - 1) * SHOP_PAGE_SIZE;
  const pageItems = combined.slice(start, start + SHOP_PAGE_SIZE);

  if (!pageItems.length && externalLoading) {
    return `<div class="em" style="grid-column:1/-1">Cargando cartas...</div>`;
  }

  return `<div class="sechead" style="grid-column:1/-1;margin-top:8px"><h3>${esc(sectionTitle)} (${combined.length})</h3></div>`
    + pageItems.map((p, i) => cardHtml(p, i)).join('')
    + paginationHtml(combined.length, shopPage);
}

function latestAddedHtml() {
  const allStock = state.products
    .filter(p => p.stock > 0 && p.price > 0 && !p._extra)
    .sort((a, b) => (b.addedAt || 0) - (a.addedAt || 0));
  if (!allStock.length) return '';
  const visible = allStock.slice(0, latestLimit);
  return `<div id="latest-section">
  <div class="sechead" style="margin-top:16px"><h2>Últimas llegadas</h2></div>
  <div class="grid" style="margin-bottom:24px">${visible.map((p, i) => cardHtml(p, i)).join('')}</div>
  </div>`;
}

const hero = () => {
  const s = state.settings || {};
  const imgs = getBgImages();
  const c0 = imgs[0] || '';
  const c1 = imgs[1] || c0;
  const c2 = imgs[2] || c0;
  setTimeout(startBgCarousel, 120);

  const visibleGames = Object.entries(GAMES).filter(([k]) => {
    if (k === 'ygo' && s.showYgo === '0') return false;
    if (k === 'op' && s.showOp === '0') return false;
    return true;
  });

  const ctas = visibleGames.map(([key, g]) => ({
    key,
    label: `Ver ${g.short}`,
    cls: key === 'pkm' ? 'btn' : 'btn g'
  }));

  return `<section class="hero" style="position:relative;overflow:hidden;border-radius:18px;padding:40px 32px;margin-bottom:18px">
    <div class="hero-bg-layer" style="position:absolute;inset:0;z-index:0;background-size:cover;background-position:center;opacity:0.2;filter:blur(10px);transform:scale(1.1);transition:background-image 0.9s ease;${c0 ? `background-image:url("${esc(c0)}");` : ''}"></div>
    <div style="position:absolute;inset:0;z-index:1;background:linear-gradient(90deg, rgba(10,11,20,0.92) 35%, rgba(10,11,20,0.55) 100%);"></div>
    <div style="position:relative;z-index:2">
      <h1>Tu próxima carta está aquí</h1>
      <p>Entra directo a nuestras categorías principales.</p>
      <div class="cta" style="display:flex;gap:10px;flex-wrap:wrap">
        ${ctas.map(cta => `<a class="${cta.cls}" href="#/juego/${cta.key}">${esc(cta.label)}</a>`).join('')}
      </div>
    </div>
    <div class="fan" aria-hidden="true" style="position:relative;z-index:2">
      <i style="--c:#7c3aed;transition:background-image .6s ease;background-color:#1e1b4b;${c0 ? `background-image:url("${esc(c0)}");background-size:cover;background-position:center;` : ''}"></i>
      <i style="--c:#f59e0b;transition:background-image .6s ease;background-color:#451a03;${c1 ? `background-image:url("${esc(c1)}");background-size:cover;background-position:center;` : ''}"></i>
      <i style="--c:#0e8fb0;transition:background-image .6s ease;background-color:#082f49;${c2 ? `background-image:url("${esc(c2)}");background-size:cover;background-position:center;` : ''}"></i>
    </div>
  </section>`;
};

const gameHero = g => `<section class="ghero" style="--c:${g.color}"><h1>${esc(g.name)}</h1><p>${GAME_DESC[state.game] || ''}</p></section>`;

const trust = () => `<section class="trust">
  <div><b>Pago por transferencia</b><span class="m">Nequi y Bancolombia directo</span></div>
  <div><b>Recogida en tienda</b><span class="m">Oriente TCG - Calle 59 #38-55, Piso 2, Local 204</span></div>
  <div><b>Compramos tus cartas</b><span class="m">Mándanos una foto y te ofrecemos</span></div>
</section>`;

export async function shopView(game) {
  if (state.game !== game) {
    selectedType = 'all';
    selectedColor = 'all';
    selectedLang = 'all';
    sortBy = 'newest';
    shopPage = 1;
    externalCards = [];
    externalKey = '';
    latestLimit = 25;
    if (state.f) state.f.q = '';
  }
  state.game = game;
  const g = GAMES[game];
  const { f } = state;

  if (!g) {
    return `${hero()}${latestAddedHtml()}${trust()}`;
  }

  return `${gameHero(g)}
  <div class="sechead"><h2>Catálogo</h2></div>
  <div class="bar">
    <input id="q" type="search" placeholder="Buscar por nombre o set..." value="${esc(f.q)}" aria-label="Buscar" style="width:100%">
  </div>
  ${renderFilterBar(game)}
  <div class="grid${viewMode === 'list' ? ' is-list' : ''}" id="grid">${gridHtml()}</div>`;
}

function openCardModal(p) {
  if (!p || !(p.stock > 0) || !(p.price > 0)) return;
  document.getElementById('card-modal')?.remove();
  const g = GAMES[p.game] || { short: '', color: '#444' };
  const imgSrc = resolveCardImg(p);

  const twin = state.products.find(x =>
    x.id !== p.id &&
    x.name === p.name &&
    x.set === p.set &&
    Boolean(x.foil) !== Boolean(p.foil) &&
    x.stock > 0 &&
    x.price > 0
  );

  const variantBox = (x, active) => `
    <button type="button" data-open-variant="${esc(x.id)}" style="flex:1;min-width:130px;padding:10px 12px;border-radius:10px;border:1.5px solid ${active ? '#a855f7' : 'rgba(255,255,255,0.16)'};background:${active ? 'rgba(168,85,247,0.16)' : 'rgba(255,255,255,0.04)'};color:#fff;cursor:pointer;text-align:left">
      <div style="font-size:.82rem;font-weight:700">${x.foil ? 'Foil' : 'Normal'}</div>
      <div style="font-size:1rem;font-weight:700;margin-top:2px">${cop(eff(x))}</div>
    </button>`;

  const el = document.createElement('div');
  el.id = 'card-modal';
  el.style.cssText = 'position:fixed;inset:0;z-index:9999;background:rgba(8,9,18,0.88);display:flex;align-items:center;justify-content:center;padding:16px';
  el.innerHTML = `
    <div style="background:#141521;border:1px solid rgba(255,255,255,0.14);border-radius:16px;max-width:700px;width:100%;display:grid;grid-template-columns:repeat(auto-fit,minmax(240px,1fr));gap:24px;padding:24px;position:relative;color:#fff;box-shadow:0 24px 60px rgba(0,0,0,0.6)">
      <button type="button" data-close style="position:absolute;top:14px;right:14px;background:rgba(255,255,255,0.12);border:0;color:#fff;width:34px;height:34px;border-radius:50%;cursor:pointer;font-size:20px;line-height:1">x</button>
      <div style="display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,0.03);border-radius:12px;padding:14px;min-height:280px">
        ${imgSrc ? `<div class="${p.foil ? 'is-foil' : ''}"><img src="${esc(imgSrc)}" alt="${esc(p.name)}" style="max-height:380px;max-width:100%;object-fit:contain;border-radius:8px;display:block"></div>` : `<b style="opacity:.6">${esc(p.name)}</b>`}
      </div>
      <div style="display:flex;flex-direction:column;justify-content:center;gap:10px">
        <span style="font-size:.82rem;color:#cbd5e1;text-transform:uppercase;letter-spacing:.6px">${esc(g.short)} - ${esc(p.set)}${p.num ? ' #' + esc(p.num) : ''}</span>
        <h2 style="margin:0;font-size:1.55rem;line-height:1.2;color:#fff">${esc(p.name)}</h2>
        <p style="margin:0;color:#e2e8f0;font-size:.95rem">${p.type ? esc(p.type) : (p.cat === 'single' ? (p.foil ? 'Foil' : 'Normal') + ' - ' + esc(p.lang || 'EN') : 'Sellado')}${p.cond ? ' - ' + esc(p.cond) : ''}</p>
        ${twin ? `<div style="display:flex;gap:8px;flex-wrap:wrap;margin:4px 0">${variantBox(p, true)}${variantBox(twin, false)}</div>` : ''}
        <div style="font-size:1.5rem;margin:8px 0;color:#fff">${p.disc ? `<s style="opacity:.5;font-size:1.05rem;margin-right:8px">${cop(p.price)}</s>` : ''}<b>${cop(eff(p))}</b></div>
        <button type="button" class="btn" data-add-card="${esc(p.id)}" data-close style="padding:12px 18px;font-size:1rem">Agregar al carrito</button>
      </div>
    </div>`;
  el.addEventListener('click', e => {
    const vBtn = e.target.closest('[data-open-variant]');
    if (vBtn) {
      const next = state.products.find(x => x.id === vBtn.dataset.openVariant);
      if (next) openCardModal(next);
      return;
    }
    if (e.target === el || e.target.closest('[data-close]')) el.remove();
  });
  document.body.appendChild(el);
}

function refreshFiltersAndGrid() {
  shopPage = 1;
  const fp = document.getElementById('filter-panel');
  if (fp && state.game) fp.outerHTML = renderFilterBar(state.game);
  const gEl = document.getElementById('grid');
  if (gEl) {
    gEl.classList.toggle('is-list', viewMode === 'list');
    gEl.innerHTML = gridHtml();
  }
}

document.addEventListener('change', (e) => {
  if (!e.target) return;
  if (e.target.id === 'shop-sort') {
    sortBy = e.target.value || 'newest';
    refreshFiltersAndGrid();
  } else if (e.target.id === 'shop-lang') {
    selectedLang = e.target.value || 'all';
    refreshFiltersAndGrid();
  }
});

document.addEventListener('click', (e) => {
  const addCardBtn = e.target.closest('[data-add-card]');
  if (addCardBtn) {
    e.preventDefault();
    e.stopImmediatePropagation();
    const id = addCardBtn.dataset.addCard;
    const p = state.products.find(x => x.id === id);
    if (!p) return;
    if (p._extra || p.encargo || p.source === 'api') {
      addApiCardToCart({ ...p, priceCop: eff(p) });
    } else {
      addToCart(id);
    }
    return;
  }
  const modeBtn = e.target.closest('[data-view-mode]');
  if (modeBtn) {
    viewMode = modeBtn.dataset.viewMode === 'list' ? 'list' : 'grid';
    refreshFiltersAndGrid();
    return;
  }
  const pageBtn = e.target.closest('[data-shop-page]');
  if (pageBtn && !pageBtn.disabled) {
    const nextPage = Number(pageBtn.dataset.shopPage) || 1;
    shopPage = Math.max(1, nextPage);
    const gEl = document.getElementById('grid');
    if (gEl) {
      gEl.innerHTML = gridHtml();
      gEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    return;
  }
  const typeBtn = e.target.closest('[data-filter-type]');
  if (typeBtn) {
    selectedType = typeBtn.dataset.filterType;
    refreshFiltersAndGrid();
    return;
  }
  const colorBtn = e.target.closest('[data-filter-color]');
  if (colorBtn) {
    selectedColor = colorBtn.dataset.filterColor;
    refreshFiltersAndGrid();
    return;
  }
  const openEl = e.target.closest('[data-open]');
  if (openEl && openEl.dataset.open && !e.target.closest('[data-d],[data-i]')) {
    const p = state.products.find(x => x.id === openEl.dataset.open);
    if (p) openCardModal(p);
  }
});

document.addEventListener('input', (e) => {
  if (e.target && e.target.id === 'q') {
    shopPage = 1;
  }
});
