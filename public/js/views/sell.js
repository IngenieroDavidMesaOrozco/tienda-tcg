import { api } from '../api.js';
import { GAMES } from '../games.js';
import { opts, toast, modal, $ } from '../utils.js';

let photo = '';
const CND = ['Nuevo', 'Poco uso', 'Usada', 'Dañada'];

function cardRowHtml(i) {
  return `
  <div class="sell-row" data-row="${i}" style="border:1px solid rgba(255,255,255,0.12);border-radius:12px;padding:12px;margin-bottom:10px;background:rgba(255,255,255,0.03)">
    <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px">
      <b style="font-size:.9rem">Carta #${i + 1}</b>
      ${i > 0 ? `<button type="button" class="btn g" data-del-row style="padding:4px 10px;font-size:.8rem">Quitar</button>` : ''}
    </div>
    <div class="r">
      <label>Juego<select data-k="game">${Object.entries(GAMES).map(([k, g]) => `<option value="${k}">${g.short}</option>`).join('')}</select></label>
      <label>Nombre de la carta<input data-k="name" required placeholder="Ej: Sheoldred, the Apocalypse"></label>
    </div>
    <div class="r">
      <label>Set o edición<input data-k="set" placeholder="Ej: Dominaria United"></label>
      <label>Estado<select data-k="cond">${opts(CND)}</select></label>
      <label>Valor aprox. (USD, mín. $10)<input data-k="usd" type="number" min="10" step="0.5" required placeholder="10"></label>
      <label>Precio que pides (COP)<input data-k="price" type="number" min="0" placeholder="Opcional"></label>
    </div>
  </div>`;
}

export const sellView = () => {
  photo = '';
  return `<section class="ghero" style="--c:#c81e3a">
    <h1>Vende tu carta</h1>
    <p>Puedes subir una o varias cartas en una sola oferta. <b>Valor mínimo: $10 USD por carta.</b></p>
  </section>
  <form class="sec f" id="vf">
    <label>Foto de la(s) carta(s) (en el celular se abre la cámara)<input type="file" id="ph" accept="image/*" capture="environment" required></label>
    <img id="pv" alt="Vista previa de tu carta" hidden>
    <div id="sell-rows">${cardRowHtml(0)}</div>
    <button type="button" class="btn g" id="add-sell-row" style="margin-bottom:14px">+ Agregar otra carta</button>
    <div class="r">
      <label>Tu nombre<input name="who" required></label>
      <label>WhatsApp<input name="contact" required></label>
    </div>
    <label>Notas (foil, idioma, detalles)<textarea name="note" rows="2"></textarea></label>
    <button class="btn">Enviar para revisión</button>
  </form>`;
};

// Eventos para agregar/quitar filas de cartas
document.addEventListener('click', e => {
  if (e.target.id === 'add-sell-row') {
    const box = document.getElementById('sell-rows');
    if (box) box.insertAdjacentHTML('beforeend', cardRowHtml(box.children.length));
  }
  if (e.target.closest('[data-del-row]')) {
    e.target.closest('.sell-row')?.remove();
  }
});

// Reduce la foto a 1000 px antes de subirla para que cargue rápido
export const onPhoto = file => new Promise(ok => {
  const im = new Image();
  im.onload = () => {
    const k = Math.min(1, 1000 / Math.max(im.width, im.height));
    const c = document.createElement('canvas');
    c.width = im.width * k; c.height = im.height * k;
    c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
    photo = c.toDataURL('image/jpeg', .8);
    const pv = $('#pv'); pv.src = photo; pv.hidden = false; ok();
  };
  im.src = URL.createObjectURL(file);
});

export async function submitSell(d) {
  if (!photo) return toast('Primero toma o sube la foto');
  const rows = [...document.querySelectorAll('#sell-rows .sell-row')];
  const cards = rows.map(r => ({
    game: r.querySelector('[data-k="game"]').value,
    name: r.querySelector('[data-k="name"]').value.trim(),
    set: r.querySelector('[data-k="set"]').value.trim(),
    cond: r.querySelector('[data-k="cond"]').value,
    usd: Number(r.querySelector('[data-k="usd"]').value) || 0,
    price: Number(r.querySelector('[data-k="price"]').value) || 0
  }));

  const bad = cards.find(c => !c.name || c.usd < 10);
  if (bad) return toast(`Cada carta debe tener nombre y un valor mínimo de $10 USD.`);

  const summaryName = cards.length === 1 ? cards[0].name : `${cards.length} cartas: ${cards.map(c => c.name).join(', ')}`;
  await api('/api/sell', 'POST', {
    ...d,
    game: cards[0].game,
    name: summaryName,
    set: cards[0].set,
    cond: cards[0].cond,
    usd: cards.reduce((s, c) => s + c.usd, 0),
    price: cards.reduce((s, c) => s + c.price, 0),
    cards,
    photo
  });
  photo = '';
  location.hash = '#/';
  modal.open('<h2>¡Recibimos tu oferta!</h2><p>Revisamos tus cartas y te escribimos con una oferta.</p><button class="btn" data-a="x">Listo</button>');
}
