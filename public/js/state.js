export const state = {
  products: [], settings: {}, game: null, prefill: {}, f: { q: '', s: 'all', c: 'all' },
  cart: (() => { try { return JSON.parse(localStorage.getItem('cart') || '{}'); } catch { return {}; } })(),
};
export const saveCart = () => { try { localStorage.setItem('cart', JSON.stringify(state.cart)); } catch {} };
export const cartCount = () => Object.values(state.cart).reduce((a, b) => a + b, 0);
