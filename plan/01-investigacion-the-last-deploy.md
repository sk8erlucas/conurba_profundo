# Cómo está hecho *The Last Deploy* (halloween.dev)

Juego de terror de midudev lanzado para Halloween 2026. Premisa: *"Halloween, 23:37. Alguien que desapareció hace un año te pidió review de un PR."* Gratis, en el navegador, avisa *"Ponete auriculares. Jugá solo. Jugá a oscuras."*

El código no es público (el repo `midudev/halloween-issues` solo tiene issues). Lo que sigue sale de **inspeccionar el HTML y los bundles JS que sirve el sitio** (nombres de chunks, rutas de assets, strings del código). Marco qué está confirmado y qué es deducción.

## Stack (confirmado por los bundles)

| Pieza | Evidencia | Para qué |
|---|---|---|
| **Astro** | carpeta `/_astro/`, `index.astro_astro_type_script...js` | Página, build, rutas, i18n |
| **Preact + Signals** | `preact.module.js`, `signals.module.js`, `hooks.module.js` | Toda la UI encima del 3D (celular, chat, mail, terminal, settings) |
| **Three.js con renderer WebGPU** | `three.core.js`, `three.webgpu.js` | El 3D. Pide Chrome 111 / Safari 16.4 / Firefox 114+ |
| **Rolldown** (Vite nuevo) | `rolldown-runtime.js` | Bundler |
| **GLB comprimidos con meshopt + texturas KTX2** | `meshopt_decoder.module.js`, rutas `/models/` y `/ktx2/` | Modelos livianos que cargan rápido |
| **GLTFExporter + modo `?scene=baked` / `?bakeExport`** | chunks `baked.js`, `GLTFExporter.js` | Arma la escena en código, la "hornea" (luces precalculadas) y la exporta a un GLB final |
| **Post-proceso** | strings `bloom`, `grain`, `fog`, `vignette`, `dithering`, chunk `dof.js` | Bloom, grano de película, niebla, viñeta, profundidad de campo |
| **Pointer Lock** | `requestPointerLock` | Mirar con el mouse en primera persona |
| **Audio con Web Audio API pura** | `AudioContext`, `createPanner` con `HRTF`, `createConvolver`, ruido `pink`/`brown` generado | Sonido 3D posicional real con auriculares, reverb generada por código, ambiente de ruido sintetizado. Música en `.m4a` + `.mp3` de respaldo |
| **Extras** | `gamepad.js`, `save.js`, `achievements.js`, `i18n.js`, `orientation.js`, `visibility.js` | Joystick, guardado, logros, inglés/español, móvil, pausa al cambiar de pestaña |

## Diseño (deducido de los assets)

- **Una sola locación muy detallada** (la oficina) en vez de un mundo enorme. Todo el miedo está concentrado.
- **El terror pasa por las pantallas**: componentes `Chat`, `Mail`, `Terminal`, `DocReader`, `Finder`, `Photos`, `camera` y un **celular** (`/phone/frame.webp`, contactos como `/phone/daniela.webp`). La UI diegética (que existe dentro del mundo) es el corazón del juego.
- **Jump scares en 2D**: imágenes `.webp` (`/scare/corner-woman.webp`, `/scare/door-woman.webp`, `/scare/dark.webp`) que aparecen encima del 3D. Barato y efectivo.
- **Pantalla de título** con una imagen prerenderizada (`office-1600.webp`) mientras carga el 3D, y barra "Loading office… 6%".
- **Aviso de contenido** al inicio (luces que parpadean, sonidos fuertes).

## Qué le copiamos a midu ✅

- [ ] Three.js + UI en DOM (Preact o similar) encima del canvas.
- [ ] El celular como pieza central de la UI diegética (justo lo que pide la escena del semáforo).
- [ ] GLB comprimidos (meshopt/KTX2) + pipeline de optimización con `gltf-transform`.
- [ ] Luz horneada (baked) para que se vea lindo y corra en cualquier compu.
- [ ] Post-proceso: grano, niebla, viñeta, bloom en los faroles.
- [ ] Audio 3D con HRTF + ambiente sintetizado (perros a lo lejos, zumbido de transformador, cumbia lejana).
- [ ] Jump scares 2D baratos además de los 3D.
- [ ] Imagen de título mientras carga.
- [ ] Aviso "jugá con auriculares, a oscuras".

## Dónde nos diferenciamos ⚠️

- midu tiene **una habitación**. Nosotros queremos **un recorrido** (country ← conurbano). Eso es más caro. Propuesta: no hacer mundo abierto, sino **tramos lineales cortos** (escenas) con transición, como un "pasillo" disfrazado de calle. Ver `D-03` en decisiones.
- Él usa WebGPU (navegadores nuevos). Podemos elegir WebGL para más compatibilidad. Ver `D-02`.

## Fuentes

- https://halloween.dev/ (HTML y bundles JS inspeccionados el 2026-11-23)
- https://github.com/midudev/halloween-issues
- https://x.com/midudev/status/2116251454474256777 (anuncio: "Three.JS, Astro y Preact")
