# Decisiones pendientes

Respondé acá mismo (marcá la opción o escribí al lado). ⭐ = mi recomendación.

## Técnica

### D-01 · Motor / stack
- [x] ⭐ **Three.js + Vite + Preact** (como midu, sin Astro: no hace falta para un juego de una página)
- [ ] Three.js + Astro + Preact (calcado a midu)
- [ ] React Three Fiber (Three.js con React)
- [ ] Godot / Unity exportado a web (más editor visual, menos control del navegador)

### D-02 · Renderer
- [x] ⭐ **WebGL** (corre en casi cualquier compu, ideal para que lo jueguen tus amigos)
- [ ] WebGPU (como midu, más moderno, necesita navegador nuevo)

### D-03 · Estructura del mundo
- [x] ⭐ **Tramos lineales cortos** encadenados (escenas tipo pasillo disfrazado de calle)
- [ ] Mapa abierto del conurbano con varias rutas
- [ ] Una sola locación grande (como midu)

### D-04 · ¿Cómo se mueve Diego?
- [x] ⭐ **En auto la mayor parte, y en algún momento se baja y camina** (el auto se rompe)
- [ ] Siempre en auto
- [ ] Siempre a pie
- [ ] En colectivo / remís (va de pasajero, no maneja)

### D-05 · Manejo del auto
- [x] **Sobre rieles**: solo **W avanza y S retrocede**. El auto dobla solo y sigue el camino. Primera persona, mouse para mirar, **click para accionar** cosas (botones del auto, celular, pantalla)
- [ ] Física real de auto (más difícil, más bugs)

### D-23 · Pantalla táctil del auto con GPS
- [x] Pantalla en el tablero con mapa y ruta marcada
- [x] Voz que va diciendo por dónde estás yendo ("Continúe por…", "En 100 metros gire…")
- [x] **Recalcula todo el tiempo y te ubica unos metros más atrás** de donde estás de verdad
- [x] Click en la pantalla → repite la indicación

### D-24 · Ambiente del conurbano
- [x] Barrios humildes, calles de tierra, casas tipo villa (ladrillo hueco sin revocar, techos de chapa, rejas, tanques negros)
- [x] Poca iluminación, de noche, **sin movimiento ni gente**

### D-06 · Estilo visual
- [ ] ⭐ **Retro PS1/PSX** (baja resolución, texturas pixeladas, temblor de vértices): esconde que los assets son baratos y da mucho miedo
- [x] Realista oscuro (más caro, assets de mejor calidad)
- [ ] Low-poly limpio

## Arte y contenido

### D-07 · ¿Qué es la amenaza?
- [ ] Nada sobrenatural, el miedo es el conurbano en sí (motochorros, perros, gente rara)
- [x] ⭐ **Mezcla**: empieza realista y se va volviendo sobrenatural
- [ ] Una criatura/entidad que te sigue
- [ ] Otra: ____

### D-08 · El celular
- [ ] UI 2D en pantalla con marco de celular
- [x] **Celular 3D que se agarra con click**, la pantalla dentro del mundo (click derecho lo guarda)

### D-09 · ¿Podés sacar fotos/grabar audio del conurbano real para texturas y sonido?
- [x] Sí
- [ ] No, todo de internet

### D-10 · ¿Qué pasa al apretar W en rojo?
- [x] El auto no se mueve y Diego piensa en voz alta ("está en rojo…")
- [x] El auto da un tironcito y frena solo
- [ ] Aparece un texto en pantalla
- [x] **Ambas** + si insistís mucho con W, pasa algo raro
- [ ] Otra: ____

### D-11 · Respuestas al grupo (además de "estoy en un rato")
Escribí las que quieras que aparezcan: ____

### D-12 · El mensaje cambiado por la estática
- [x] ~~El celular cambia el mensaje~~ → **corregido:** el mensaje se manda limpio, como un chat normal. Lo raro viene por micro-glitches, señal que se corta y lo que escriben los otros
- [ ] ¿Cambia según lo que elegiste?
- [x] Responden normal ("jajaja dale"), como si nada

### D-13 · Escenas del recorrido
Mirá la tabla en [03-guion-y-escenas.md](03-guion-y-escenas.md): ¿cuáles te gustan, cuáles volamos, qué falta?

### D-14 · Final
- [ ] Único
- [ ] Varios según decisiones
- [ ] Idea: ____

### D-19 · Personajes del grupo "Age of empires lovers"
Son amigos reales con el nombre cambiado un poco. Patrón: **el profe → the_teacher** (traducido al inglés, con chiste).

| Real | Propuesta A (inglés, como the_teacher) | Propuesta B (alternativa) | Elegido |
|---|---|---|---|
| El profe (Diego) | **the_teacher** | — | ✅ the_teacher |
| Lucho | the_fighter (luchar → fight) | **Luchex** | ✅ Luchex |
| Santi | the_saint | **santi_ago** | ✅ santi_ago |
| Pablo | the_apostle (San Pablo) | **Paul_ok** | ✅ Paul_ok |
| Gastón | the_spender (gastar → spend) | 加斯顿 (descartado) | ✅ **Gasoil** (corrección: nunca en chino) |
| Grippo | the_flu (gripe → flu) | **Gripal** | ✅ Gripal |

- [x] Apodos: variantes criollas (se pueden ajustar)
- [x] **Gastón está en China y escribe en chino**. Ideas:
  - [x] Escribe en chino **una sola vez** y Gripal le dice "tanto tiempo en China te cambió las letras otra vez" (nada de "traducí gastón")
  - [x] Es el único que **nota que algo anda mal**, pero lo dice en chino y Diego no lo entiende (si el jugador lo traduce después, da escalofríos)
  - [ ] Por la diferencia horaria allá es de día: "acá son las 11 de la mañana, ¿por qué está tan oscuro todo?"
- [ ] Antes de publicar: que los amigos estén de acuerdo con aparecer

### D-20 · Tono
- [ ] Terror serio puro
- [ ] ⭐ **Terror con humor conurbano** en los diálogos y carteles (sin romper el miedo)

## Producto

### D-15 · Idioma
- [ ] Solo castellano rioplatense
- [ ] Castellano + inglés

### D-16 · Dónde se publica
- [ ] Vercel / Netlify / Cloudflare Pages (gratis)
- [ ] itch.io
- [ ] Ambos
- [ ] ¿Dominio propio? (ej. conurbaprofundo.com.ar)

### D-17 · Repo
- [x] **Privado por ahora; en algún momento se hace público** (open source)
  - [ ] Antes de abrirlo: revisar que no haya secretos, que CREDITS.md esté completo y elegir licencia del código (ej. MIT)
  - [ ] Revisar licencias de assets: los CC-BY se pueden redistribuir con crédito; las voces de ElevenLabs según su plan
  - [ ] Subir los modelos originales o dejar los links de Sketchfab (hoy `assets-src/models/*.glb` está ignorado)

### D-18 · Plataformas
- [ ] Solo PC con teclado y mouse
- [ ] PC + joystick
- [ ] PC + celular

### D-21 · Duración
- [x] Corto (10–15 min, como un juego de jam)
- [ ] Medio (30–45 min)

### D-22 · Fecha objetivo
____

### D-25 · Celular (correcciones)
- [x] Al agarrar el celular se bloquea el manejo y la vista queda fija
- [x] Cursor visible (dedo) que se mueve con el mouse sobre la pantalla
- [x] Pantallas navegables con botón atrás: inicio, chats, fotos, ajustes (con linterna)
- [x] Micro-glitches sutiles cada tanto
- [x] Pérdida de señal por tramos ("Sin servicio", mensajes en espera)

### D-26 · Retrovisor y bucle
- [x] Tipo haciendo dedo que aparece primero **solo en el espejo**
- [x] Bucle: volvés al mismo tramo hasta que frenás y se sube
- [x] Diálogos aterradores con referencias al Age ("1200 de Elo")

### D-27 · GPS (correcciones)
- [x] Muestra distancia y tiempo restante
- [x] En un punto se rompe (estática / en blanco)
- [x] Más adelante: tiempo restante **NUNCA**

### D-28 · Voces y modelos
- [x] Voces con **ElevenLabs** → ver [05-voces-elevenlabs.md](05-voces-elevenlabs.md)
- [x] Modelos con **Tripo** (200 créditos/mes) → ver [02-assets-3d.md](02-assets-3d.md#tripo-ai-plan-gratis-200-créditosmes)
