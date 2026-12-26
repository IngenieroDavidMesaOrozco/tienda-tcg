import { GAMES } from './games.js';
import { wait } from './utils.js';

// Muestra solo el logo del juego mientras `work` (cargar y dibujar la página) se ejecuta por debajo
export async function playIntro(key, work) {
  const g = GAMES[key];
  if (!g || matchMedia('(prefers-reduced-motion: reduce)').matches) return work();

  const o = document.createElement('div');
  o.className = 'intro fx-' + g.fx;
  o.style.setProperty('--c', g.color);
  // Solo el logo del juego, sin cartas ni texto extra
  o.innerHTML = `<div class="flip"><div class="face back"></div><div class="face front"><i>${g.emb}</i></div></div>`;
  document.body.append(o);

  await wait(30);
  o.classList.add('in');
  await Promise.all([wait(1500), wait(450).then(work)]);
  o.classList.add('out');
  await wait(550);
  o.remove();
}
