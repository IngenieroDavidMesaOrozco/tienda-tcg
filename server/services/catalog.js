import { currentRate, pricing } from './pricing.js';
import { getCardKingdomPrice } from './cardkingdom.js';

const cache = new Map();
const TTL = 1000 * 60 * 10; // 10 min

export function clearCatalogCache() {
  cache.clear();
}

let cachedTrm = { val: 4200, t: 0 };
async function getTrm() {
  try {
    const r = Number(currentRate());
    if (r > 1000) return r;
  } catch {}
  if (Date.now() - cachedTrm.t < 1000 * 60 * 60) return cachedTrm.val;
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/USD');
    const data = await res.json();
    const cop = Number(data?.rates?.COP);
    if (cop > 1000) cachedTrm = { val: cop, t: Date.now() };
  } catch {}
  return cachedTrm.val;
}

async function fetchJson(url, retries = 1) {
  const res = await fetch(url, { headers: { 'User-Agent': 'MiTiendaTCG/1.0' } });
  if (!res.ok) {
    if (retries > 0 && res.status >= 500) {
      await new Promise(r => setTimeout(r, 600));
      return fetchJson(url, retries - 1);
    }
    throw new Error(`API error ${res.status} en: ${url}`);
  }
  return res.json();
}

function usdToCop(usd, trm) {
  const n = Number(usd);
  if (!n || isNaN(n)) return 5000;
  const cfg = pricing();
  const raw = n * trm * (1 + (cfg.margin || 0) / 100);
  const round = Math.max(1, cfg.round || 100);
  return Math.max(round, Math.round(raw / round) * round);
}

export async function searchExternal(game, q = '', type = 'all', page = 1) {
  const query = (q || '').trim();
  const filterType = (type || 'all').trim();
  const key = `${game}:${filterType.toLowerCase()}:${query.toLowerCase()}:${page}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.t < TTL) return hit.data;

  const trm = await getTrm().catch(() => 4200);
  let data = [];

  try {
    if (game === 'mtg') {
      const parts = [];
      if (filterType !== 'all') parts.push(filterType);
      if (query) parts.push(query);
      const scryfallQ = parts.length ? parts.join(' ') : 'is:commander';
      const url = `https://api.scryfall.com/cards/search?q=${encodeURIComponent(scryfallQ)}&page=${page}&order=released`;
      const json = await fetchJson(url);
      const cards = (json.data || []).slice(0, 40);

      data = await Promise.all(cards.map(async c => {
        const img = c.image_uris?.normal || c.card_faces?.[0]?.image_uris?.normal || '';
        const ck = await getCardKingdomPrice({ scryfallId: c.id, name: c.name, isFoil: false });
        const usd = ck?.priceRetail || Number(c.prices?.usd) || Number(c.prices?.usd_foil) || 0;
        return {
          id: `live-mtg-${c.id}`,
          game: 'mtg',
          name: c.name,
          set: c.set_name || c.set || 'Magic',
          num: c.collector_number || '',
          img,
          price: usdToCop(usd, trm),
          usd: Number(usd) || 0,
          source: ck ? 'ck' : 'scryfall',
          type: c.type_line || ''
        };
      }));
    } else if (game === 'pkm') {
      const parts = [];
      if (filterType !== 'all') parts.push(filterType);
      if (query) parts.push(`name:${query}*`);
      const pkmQ = parts.length ? parts.join(' ') : 'supertype:Pokémon';
      const url = `https://api.pokemontcg.io/v2/cards?q=${encodeURIComponent(pkmQ)}&page=${page}&pageSize=36`;
      const json = await fetchJson(url, 2);
      data = (json.data || []).map(c => {
        const usd = c.tcgplayer?.prices?.holofoil?.market
          || c.tcgplayer?.prices?.normal?.market
          || c.tcgplayer?.prices?.reverseHolofoil?.market
          || c.cardmarket?.prices?.averageSellPrice
          || 0;
        return {
          id: `live-pkm-${c.id}`,
          game: 'pkm',
          name: c.name,
          set: c.set?.name || 'Pokémon',
          num: c.number || '',
          img: c.images?.large || c.images?.small || '',
          price: usdToCop(usd, trm),
          usd: Number(usd) || 0,
          type: `${c.supertype || ''} ${(c.subtypes || []).join(' ')}`.trim()
        };
      });
    } else if (game === 'ygo') {
      const offset = (page - 1) * 36;
      const params = new URLSearchParams({ num: '36', offset: String(offset) });
      if (filterType !== 'all') params.set('type', filterType);
      if (query) params.set('fname', query);
      if (filterType === 'all' && !query) params.set('fname', 'Dragon');
      const url = `https://db.ygoprodeck.com/api/v7/cardinfo.php?${params.toString()}`;
      const json = await fetchJson(url);
      data = (json.data || []).map(c => {
        const usd = c.card_prices?.[0]?.tcgplayer_price || 0;
        return {
          id: `live-ygo-${c.id}`,
          game: 'ygo',
          name: c.name,
          set: c.card_sets?.[0]?.set_name || c.type || 'Yu-Gi-Oh!',
          num: '',
          img: c.card_images?.[0]?.image_url_small || c.card_images?.[0]?.image_url || '',
          price: usdToCop(usd, trm),
          usd: Number(usd) || 0,
          type: c.type || ''
        };
      });
    } else if (game === 'op') {
      const cleanQ = query ? (query.includes(' ') ? query.split(/\s+/).pop() : query) : 'Luffy';
      const url = `https://optcgapi.com/api/sets/filtered/?card_name=${encodeURIComponent(cleanQ)}`;
      const json = await fetchJson(url);
      let list = Array.isArray(json) ? json : [];
      if (filterType !== 'all') {
        list = list.filter(c => (c.card_type || '').toLowerCase() === filterType.toLowerCase());
      }
      data = list.slice((page - 1) * 36, page * 36).map(c => {
        const usd = c.market_price || c.inventory_price || 0;
        return {
          id: `live-op-${c.card_set_id || c.card_name}`,
          game: 'op',
          name: c.card_name || 'One Piece Card',
          set: c.set_name || c.set_id || 'One Piece',
          num: c.card_set_id || '',
          img: c.card_image || '',
          price: usdToCop(usd, trm),
          usd: Number(usd) || 0,
          type: c.card_type || ''
        };
      });
    }
  } catch (err) {
    console.error('Error en searchExternal:', err.message);
  }

  if (data.length > 0) {
    cache.set(key, { t: Date.now(), data });
  }
  return data;
}
