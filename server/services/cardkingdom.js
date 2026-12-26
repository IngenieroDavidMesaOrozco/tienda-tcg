// server/services/cardkingdom.js
const CK_URL = 'https://api.cardkingdom.com/api/pricelist';
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 horas

let cacheTime = 0;
let loadingPromise = null;
let byScryfallId = new Map();
let byName = new Map();

const cleanFrontName = n => String(n || '').split('//')[0].toLowerCase().trim();

export async function loadCardKingdom() {
  const now = Date.now();
  if (cacheTime && (now - cacheTime) < CACHE_TTL_MS && byName.size > 0) return;
  if (loadingPromise) return loadingPromise;

  loadingPromise = (async () => {
    try {
      const res = await fetch(CK_URL, {
        headers: { 'User-Agent': 'MiTiendaTCG/1.0' }
      });
      if (!res.ok) throw new Error(`Card Kingdom respondió ${res.status}`);

      const json = await res.json();
      const rows = Array.isArray(json.data) ? json.data : [];

      const nextById = new Map();
      const nextByName = new Map();

      for (const item of rows) {
        const isFoil = item.is_foil === 'true' || item.is_foil === true;
        const priceRetail = Number(item.price_retail || 0);
        if (priceRetail <= 0) continue;

        const entry = {
          name: item.name,
          edition: item.edition,
          isFoil,
          priceRetail,
          qtyRetail: Number(item.qty_retail || 0),
          url: item.url ? `https://www.cardkingdom.com/${item.url}` : '',
          scryfallId: item.scryfall_id || null
        };

        const suffix = isFoil ? 'foil' : 'normal';
        if (entry.scryfallId) {
          nextById.set(`${entry.scryfallId}:${suffix}`, entry);
        }

        const nameKey = `${cleanFrontName(entry.name)}:${suffix}`;
        const prev = nextByName.get(nameKey);
        if (!prev || (prev.qtyRetail === 0 && entry.qtyRetail > 0) || entry.priceRetail < prev.priceRetail) {
          nextByName.set(nameKey, entry);
        }
      }

      byScryfallId = nextById;
      byName = nextByName;
      cacheTime = Date.now();
      console.log(`[CK] Pricelist cargada: ${rows.length} registros`);
    } catch (err) {
      console.error('[CK] Error cargando pricelist:', err.message);
    } finally {
      loadingPromise = null;
    }
  })();

  return loadingPromise;
}

export async function getCardKingdomPrice({ scryfallId, name, isFoil = false } = {}) {
  await loadCardKingdom();
  const suffix = isFoil ? 'foil' : 'normal';

  if (scryfallId) {
    const hit = byScryfallId.get(`${scryfallId}:${suffix}`);
    if (hit) return hit;
  }
  if (name) {
    const hit = byName.get(`${cleanFrontName(name)}:${suffix}`);
    if (hit) return hit;
  }
  return null;
}

export async function refreshCardKingdomCache() {
  cacheTime = 0;
  await loadCardKingdom();
  return { count: byName.size, updatedAt: cacheTime };
}
