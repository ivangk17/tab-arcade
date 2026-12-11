# Tab Arcade

**Jugalo acá:** https://ivangk17.github.io/tab-arcade/

Juegos que se juegan en la pestaña del navegador. La página casi no muestra nada: todo pasa arriba, en el favicon y en el título.

- **Flappy en el favicon:** 16×16 a ~30 fps reales en Chrome.
- **Snake en el título:** un tablero de 24×4 hecho con caracteres Braille, con el puntaje en el favicon.
- **Tetris de costado en el título:** un pozo de 4 de alto. Las piezas entran por la derecha y caen hacia la izquierda, y cada columna llena se borra. El favicon muestra la próxima pieza.
- **Pong en el título:** tu paleta en el borde izquierdo y la CPU en el derecho. Tenés 3 vidas, y el favicon muestra tus puntos y las vidas.
- **Space Invaders en el favicon:** 12 invasores de 2×2 que marchan y bajan, con disparo, bombas y oleadas. El título muestra puntos, vidas y oleada.

## Probarlo en local (Windows, PowerShell)

Requisito: Node 22 LTS o más nuevo.

```powershell
cd D:\PROYECTOS\Personales\tab-arcade
npm install
npm run dev        # http://localhost:5173
```

Para validar sobre el build real:

```powershell
npm run build      # tsc + vite build → dist/
npm run preview    # http://localhost:4173
```

Abrí la página en Chrome, apretá un número del **1** al **5** (Flappy, Invaders, Snake, Tetris, Pong) y mirá la pestaña.

## Controles

| Juego | Teclado | Celular (modo espejo) |
|---|---|---|
| Flappy | **Espacio**, **↑** o clic | Tocar |
| Snake | **Flechas** o **WASD** | Deslizar |
| Tetris | **↑ ↓** mover · **→** rotar · **←** bajar · **Espacio** al fondo | Deslizar ↑ ↓ mueve, ← tira; tocar rota |
| Pong | **↑ ↓** mueven tu paleta (la izquierda) | Deslizar ↑ ↓ |
| Invaders | **← →** mover (mantené apretado) · **Espacio** disparar | Deslizar ← → · tocar dispara |

En todos, **Espacio** reinicia después del game over.

- **P:** pausa.
- **Esc:** salir. Devuelve el título y el favicon originales.
- **En el menú:** **1** Flappy · **2** Invaders · **3** Snake · **4** Tetris · **5** Pong (o **F**, **I**, **S** y **T**), y **Espacio** repite el último.
- **Jugando Snake, Tetris o Pong:** **−** y **+** cambian el ancho del tablero (también hay botones en la página).

Si cambiás de pestaña o la ventana pierde el foco, el juego se pausa solo. Se sigue con cualquier tecla o con un clic en la página, y esa tecla o ese clic no cuentan como jugada. El Snake además espera medio segundo antes de seguir moviéndose.

Después de un clic en la barra de direcciones las teclas no le llegan a la página. Por eso, mientras la página no tiene el foco, la pestaña y la página dicen "clic en la página para seguir", y cuando lo recupera vuelven a decir "espacio". En la pantalla de game over no se pausa: al volver, **Espacio** reinicia directo.

## Parámetros de URL (para probar)

| Parámetro | Qué hace |
|---|---|
| `?play=flappy` / `invaders` / `snake` / `tetris` / `pong` | Arranca el juego directo (es el link que se comparte) |
| `?ancho=14` | Ancho inicial del tablero en el título (Snake, Tetris y Pong), en caracteres (4 a 40). Jugando se cambia con − y + |
| `?target=mirror` / `?target=tab` | Fuerza el modo espejo o el de pestaña |
| `?fps=12` | Cambia el tope de cuadros del favicon |
| `?kick=0` | Apaga el truco del título del Flappy, para comparar (~4-5 fps) |
| `?debug` | Deja `window.tabArcade` en la consola |

## La página

- **Video del menú:** `public/demo.mp4` (y `demo.webm` para los navegadores sin H.264), con `demo.jpg` de póster. Es la tira de pestañas de un Chrome real grabada a 3× mientras unos bots juegan, con un rótulo abajo. En el celu se recorta por la derecha para que la pestaña se vea más grande. Si pedís menos movimiento en el sistema, no arranca solo.
- **Compartir el puntaje:** al terminar una partida, la página muestra el puntaje con **Copiar**, **Publicar en X** y **WhatsApp**; en el celu, la hoja de compartir del sistema. El link lleva `?play=<juego>`, que abre ese juego directo. Con 0 puntos no se ofrece compartir.
- **En el celu:** arriba del menú se explica que esto se juega en la compu, con un botón **Mandátelo a la compu** (compartir o, si no se puede, copiar el link).
- **Vista previa al compartir el link:** las etiquetas Open Graph de `index.html` apuntan a `public/og.png` (1200×630). Tienen que ser URLs absolutas: si el sitio se muda (otro dominio, Vercel), hay que cambiar `og:url`, `og:image` y el `canonical`.
- **Ícono para iPhone:** `public/apple-touch-icon.png` (180×180), lo genera `npm run favicon`.

## Lo que medí

Google Chrome 158 con interfaz real. Grabé la tira de pestañas y conté cuántos cambios se veían.

**Favicon**

| Cómo se actualiza | Pedidos | Vistos |
|---|---|---|
| Solo cambiar `href` | 10 / 30 / 60 / 120 fps | 3,3 / 4,4 / 4,6 / 4,8 fps |
| Reemplazar el `<link>` | 10 / 30 / 60 fps | 3,5 / 4,4 / 4,8 fps (+~100 ms de latencia) |
| Agregar otro `<link>` | 10 fps | Ignorado |
| `href` + carácter invisible en el título | 15 / 30 / 60 fps | 14,8 / 29,8 / 56,8 fps |
| Jugando Flappy (con el truco, tope 30) | — | ~23–26 cambios/s (los cuadros repetidos no se mandan) |

- **Por qué hace falta el truco:** Chrome agrupa los cambios de la pestaña en tandas de ~200 ms. Un cambio de título repinta la pestaña al instante y de paso toma el favicon nuevo. El carácter es U+200B: no se ve (diferencia de 0 píxeles) y no agrega entradas al historial.
- **Por qué 16×16:** queda nítido al 100 % y al 200 % de escala, porque Chrome amplía múltiplos enteros sin suavizar. 32×32 se ve borroso al 100 %. A 125 % y 150 % Chrome reescala cualquier tamaño.

**Título**

- **Sin tandas:** los cambios de título no se agrupan (medí 22–30 por segundo). Jugando Snake se ven ~10 cambios/s: cada paso más el titileo de la comida.
- **Ancho de los caracteres:** todos los patrones Braille miden lo mismo (10 px con la fuente de Linux), incluido el vacío U+2800, que tampoco se recorta al principio.
- **Cuántos entran:** en una pestaña de ancho máximo se ven ~16 caracteres con esa fuente. Por defecto el tablero usa 14 (12 + los 2 bordes). En Windows la fuente es otra y con muchas pestañas abiertas entran menos: si no se ve el borde derecho `⢸`, se achica jugando con **−** (de 6 a 20 caracteres, de a 2). El ancho elegido queda guardado.

## Cómo funciona el Snake

- **Tablero:** cada carácter Braille es una grilla de 2×4 puntos, así que una línea de 12 caracteres es un tablero de 24×4.
- **Bordes:** el tablero va entre `⡇` y `⢸`. Es un toro: lo que sale por un lado entra por el otro, y solo se muere chocando con uno mismo. Con 4 filas, las paredes serían una trampa; y si la pestaña corta el tablero, nadie se muere contra una pared que no ve.
- **Comida:** titila, porque en monocromo es la única forma de distinguirla de la víbora.
- **Favicon:** muestra el puntaje con dígitos grandes. Se pone blanco al comer, dorado si estás superando tu récord y rojo al chocar. Después viene la misma pantalla de game over que el Flappy.
- **Giros:** se pueden encolar dos, para hacer una U rápida. Dar vuelta sobre sí misma no cuenta.

## Cómo funciona el Tetris

- **Pozo:** mide 4 de alto (lo que entra en un carácter Braille). La pieza I parada llena una columna justa.
- **Piezas:** las 7 clásicas, repartidas con la "bolsa de 7" para que no haya rachas largas de la misma. Al girar, si la pieza no entra se corre hasta 3 lugares, así la I acostada entra contra el borde.
- **Puntaje:** 1 / 3 / 5 / 8 puntos por borrar 1 / 2 / 3 / 4 columnas de una, multiplicado por el nivel. Cada 5 columnas sube el nivel y cae más rápido.
- **Favicon:** muestra la próxima pieza en color. Al borrar, muestra el puntaje un segundo. Con un pozo tan bajo, saber qué viene cambia todo.
- **En el celu** se rota al soltar el dedo y no al apoyarlo, así deslizar no rota la pieza.

## Cómo funcionan Pong e Invaders

- **Pong:** la pelota se mueve de a una celda y rebota arriba y abajo. Pegarle con el borde de la paleta la manda en diagonal hacia ese lado, y a veces sale derecha. La CPU calcula dónde va a llegar la pelota, pero a veces se equivoca (40 % al principio, 15 % como mínimo), porque si no, nunca le harías un punto. A medida que sumás, la CPU se mueve más rápido y se equivoca menos. A vos te perdona un poco: vale si tu paleta cubre la fila de donde viene la pelota o a la que va.
- **Invaders:** la formación marcha de costado y baja un píxel en cada borde. Va más rápido cuantos menos quedan, como en el original, y si llega a la nave perdés. Tenés un disparo por vez, y un disparo y una bomba se anulan si chocan. Las bombas suelen caer desde el invasor más cercano a la nave. Cada oleada empieza más abajo y tira más bombas.
- **Teclas mantenidas:** el motor ahora avisa cuando soltás una tecla, así la nave del Invaders se mueve mientras mantenés la flecha y frena al soltarla.

## Compatibilidad

| Navegador | Flappy e Invaders (favicon) | Snake, Tetris y Pong (título) |
|---|---|---|
| Chrome, Edge, Brave, Opera | Pestaña, 30 fps con el truco | Pestaña |
| Firefox (sin probar en uno real) | Pestaña, tope 10 fps (procesa íconos en tandas de 100 ms) | Pestaña |
| Safari | Espejo en la página (no actualiza el favicon) | Pestaña, con el puntaje al final del título |
| Celulares | Espejo | Espejo |

## Estructura

```
index.html                 menú agrupado (favicon / título), video, compartir, ancho del tablero, etiquetas Open Graph
bench/                     banco de pruebas del favicon (solo en dev)
public/                    favicon.png (reposo) · apple-touch-icon.png · og.png (vista previa) · demo.mp4/.webm/.jpg (video del menú)
src/
  main.ts                  menú, selector, espejo, resultado y compartir, ancho del tablero, cableado
  style.css
  engine/
    loop.ts                loop de paso fijo (60 Hz) con setTimeout
    tab-screen.ts          favicon + título: un solo <link>, sin repetidos, tope de fps, truco, restaurar
    pixels.ts              framebuffer RGBA y sprites como texto
    compat.ts              qué permite el navegador y dónde va cada juego (pestaña o espejo)
    input.ts               teclado, toque y deslizar → acciones
    focus-guard.ts         pausa con visibilitychange, blur y pagehide
    host.ts                une juego + loop + pestaña; pausa y salida
    storage.ts, random.ts  récords en localStorage, PRNG con semilla
  games/
    types.ts               interfaz común de juego
    common/hud.ts          dígitos, calavera, corona, pausa y game over compartidos
    common/text.ts         título de pausa según el foco de la página
    flappy/                flappy.ts (lógica) · render.ts · sprites.ts · index.ts (adaptador)
    snake/                 snake.ts (lógica) · braille.ts · render.ts · sprites.ts · index.ts
    tetris/                tetris.ts (lógica) · render.ts · index.ts
    pong/                  pong.ts (lógica) · render.ts · index.ts
    invaders/              invaders.ts (lógica) · render.ts · index.ts
  ui/mirror.ts             espejo ampliado (16×16 o la tira del tablero)
  ui/share.ts              textos y links para compartir (X, WhatsApp, copiar, hoja del sistema)
tests/                     vitest + bots
scripts/                   png.ts, sheet.ts, make-favicon.ts
```

## Ajustar la dificultad

- **Flappy:** `FLAPPY_DEFAULTS` en `src/games/flappy/flappy.ts` (`gapStart`, `flapSpeed`, `gravity`, `speedStart`, `pipeSpacing`, `pipeLip`).
- **Snake:** `SNAKE_DEFAULTS` en `src/games/snake/snake.ts` (`stepStartMs`, `stepMinMs`, `stepGainMs`, `startLength`).
- **Ancho de los tableros del título:** `BOARD` en `src/main.ts` (mínimo, máximo, paso y el de arranque).
- **Tetris:** `TETRIS_DEFAULTS` en `src/games/tetris/tetris.ts` (`gravityStartMs`, `gravityMinMs`, `gravityGainMs`, `linesPerLevel`).
- **Pong:** `PONG_DEFAULTS` en `src/games/pong/pong.ts` (`ballStartMs`, `cpuStartMs`, `cpuErrorStart`, `cpuErrorMin`, `lives`).
- **Invaders:** `INVADERS_DEFAULTS` en `src/games/invaders/invaders.ts` (`shipSpeed`, `bombEveryMs`, `marchBaseMs`, `marchPerAlienMs`, `lives`).

`npm test` corre 67 tests:
- **Flappy:** un bot tiene que pasar 150 tubos. Si deja de lograrlo, el juego quedó imposible.
- **Snake:** un bot que busca el camino más corto a la comida tiene que sumar al menos 20 en los tres tamaños.
- **Tetris:** un bot goloso, que mira una sola pieza, tiene que borrar al menos 15 columnas.
- **Pong:** siguiendo la pelota no se pierde nunca y se suman al menos 10 puntos en 3 minutos. Quedándose quieto, se pierde.
- **Invaders:** un bot que apunta y esquiva tiene que limpiar oleadas.
- **Motor y compartir:** el resultado se avisa al terminar y al reiniciar, en el game over no se pausa, la tecla que saca de la pausa no juega, el título de pausa depende del foco, y los links de X y WhatsApp llevan el texto y el juego.
- **Resto:** el Braille se codifica y decodifica, y los navegadores se detectan bien.

## Herramientas

- `npm test`: lógica de los dos juegos, Braille, detección de navegador, récords y bots.
- `npm run sheet`: genera `sheet.png` con los cuadros clave de los dos juegos ampliados.
- `npm run favicon`: regenera `public/favicon.png` y `public/apple-touch-icon.png` desde los sprites.
- **Banco de pruebas:** con `npm run dev`, abrí http://localhost:5173/bench/. Compara "solo href" contra el truco del título en tu navegador.

## Deploy

`vite.config.ts` usa `base: './'`, así que el mismo `dist/` funciona en Vercel (`/`) y en GitHub Pages (`/nombre-del-repo/`).

El sitio se publica solo en GitHub Pages con cada push a `main` (`.github/workflows/pages.yml`: tests, build y deploy).
