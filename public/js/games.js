// Configuración de cada juego: color, logo, efecto y la imagen de la transición.
// Para usar tu imagen (por ejemplo un Charizard), guárdala en public/img/intro/ con el nombre indicado en "intro".
export const GAMES = {
  mtg: {
    name: 'Magic: The Gathering',
    short: 'Magic',
    color: '#7c3aed',
    emb: '<img src="/img/logos/Magic.png" alt="Magic">',
    fx: 'flip',
    intro: '/img/intro/mtg.webp'
  },
  pkm: {
    name: 'Pokémon TCG',
    short: 'Pokémon',
    color: '#f59e0b',
    emb: '<img src="/img/logos/Pokemon.png" alt="Pokémon">',
    fx: 'burst',
    intro: '/img/intro/pokemon.webp'
  },
  ygo: {
    name: 'Yu-Gi-Oh!',
    short: 'Yu-Gi-Oh!',
    color: '#c81e3a',
    emb: '<img src="/img/logos/YuGiOh.png" alt="Yu-Gi-Oh!">',
    fx: 'spin',
    intro: '/img/intro/ygo.webp'
  },
  op: {
    name: 'One Piece Card Game',
    short: 'One Piece',
    color: '#0e8fb0',
    emb: '<img src="/img/logos/onepiece.png" alt="One Piece">',
    fx: 'flip',
    intro: '/img/intro/onepiece.webp'
  },
};
