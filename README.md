# Conurba Profundo 3D

Juego de terror en primera persona, en el navegador. **the_teacher** (Diego) tiene que cruzar el conurbano profundo de noche para llegar a su casa en el country a jugar al Age con los pibes.

> 🎧 Jugá con auriculares, solo y a oscuras.

## Correrlo

```bash
npm install
npm run dev
```

Abrí http://localhost:5173 y apretá **Arrancar**.

| Control | Acción |
|---|---|
| **W** | Avanzar (el auto dobla solo y sigue el camino) |
| **S** | Frenar / retroceder |
| **Mouse** | Mirar |
| **Click** | Usar: agarrar el celular, pantalla del GPS, luces, radio, bocina |
| **Con el celular en la mano** | El mouse mueve el dedo · **Click** toca · **Backspace** atrás · **1-2-3** respuestas rápidas · **Click derecho** guardar (mientras lo usás no se puede manejar) |
| **Esc** | Pausa |

## Estado

Prototipo de las **escenas 1 (el semáforo) y 2 (el tipo haciendo dedo)**. Arte procedural, sin modelos externos todavía. Ver el plan en [plan/](plan/README.md).

## Stack

- [Three.js](https://threejs.org) (WebGL) + post-proceso (bloom, grano, viñeta, aberración)
- [Preact](https://preactjs.com) + Signals para la interfaz encima del 3D
- [Vite](https://vite.dev) + TypeScript
- Audio 100% sintetizado con Web Audio API (paneo HRTF 3D). Voz del GPS con `speechSynthesis`.

## Estructura

```
src/
  main.tsx            arranque
  game/
    Game.ts           loop, render, interacción (raycast desde la mira)
    story.ts          guion: semáforo + chat, sin señal, espejo, bucle, acompañante
    lines.ts          todas las líneas habladas (guion para ElevenLabs)
    hitchhiker.ts     el tipo que hace dedo (parado y sentado)
    car.ts            auto en primera persona sobre rieles + espejo retrovisor real
    phone.ts          celular 3D: inicio, chats, fotos, mapas, ajustes (linterna); dedo/cursor
    gps.ts            pantalla táctil con mapa + voz + recálculo
    world.ts          barrio procedural: casas, calles, postes, cables, semáforo
    path.ts           recorrido y calles
    textures.ts       texturas generadas por código (ladrillo hueco, chapa, tierra…)
    audio.ts          motor, viento, perros, estática, radio, sustos
    post.ts           efectos de imagen
  ui/                 título, pausa, subtítulos, mira
plan/                 plan del proyecto, decisiones y fases
```

## Subir a itch.io

```bash
npm run package:itch
```

Genera `itch/conurba-profundo-web.zip`. Textos, portada y capturas en [itch/](itch/ITCH.md).

## Modo debug (para capturas)

`?debug` arranca sin pantalla de título. Parámetros extra:

- `&green` salta directo a manejar
- `&s=60` pone el auto a 60 m del inicio
- `&yaw=0.5&pitch=-0.3` hacia dónde mira la cámara (radianes)
- `&phone` arranca con el celular en la mano
- `&exp=1.4` exposición
- `&figure` muestra la silueta
- `&phone` (o `&phone=home`, `=photos`, `=settings`, `=chats`) con el celular en la mano; `&cx=270&cy=900` posición del dedo
- `&mirror` el tipo recién aparecido en el espejo · `&mirrorcam` ver lo que ve la cámara del espejo
- `&loop` dentro del bucle · `&passenger` con el tipo sentado al lado
- `&auto&speed=3` el juego se juega solo (sin render) y escribe en la consola cada cambio de estado: sirve para probar que la historia corre de punta a punta

Voces: poné `public/voices/<id>.mp3` (ids en `src/game/lines.ts`) y se reproducen solas.

Ejemplo: http://localhost:5173/?debug&green&s=120
