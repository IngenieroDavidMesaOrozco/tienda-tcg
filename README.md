# Tienda TCG
Ejecutar: `npm start` (Node 20.6+). Tienda: http://localhost:3000 — Admin: http://localhost:3000/admin

## Dónde está cada cosa
- server/index.js ........ arranque y reparto de rutas
- server/config.js ....... lee el .env
- server/db.js ........... guarda datos en data/*.json (productos, pedidos...)
- server/auth.js ......... sesión del administrador (cookie)
- server/routes/public.js  API que usan los clientes
- server/routes/admin.js . API que solo usa el administrador
- server/services/ ....... reglas de negocio: orders.js (pedidos y stock), wompi.js (pagos)
- public/ ................ la tienda (lo que ve el cliente)
  - css/ ................. base, layout, components, intro
  - (server/services/) requests.js maneja los encargos con abono mínimo (MIN_DEPOSIT en .env)
  - (server/services/) importer.js lee el CSV, csv.js lo interpreta, pricing.js calcula el precio con el dólar del día
  - js/games.js .......... colores, logos e imagen de transición de cada juego
  - js/intro.js .......... carta que aparece al entrar a un juego
  - js/carousel.js ....... carruseles
  - js/views/ ............ catálogo, carrito, encargos y venta de cartas
  - img/intro/ ........... imágenes de la transición (mtg.webp, pokemon.webp, ...)
  - img/carousel/<juego>/  fotos de cada carrusel (home, mtg, pkm, ygo, op)
  - img/cards/ ........... imágenes de cartas descargadas al importar el CSV
- admin/ ................. panel. El servidor solo lo entrega si inicias sesión
