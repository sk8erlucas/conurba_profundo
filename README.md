# Conurba Profundo

Juego de terror en primera persona, en el navegador. Son las 23:12 y **the_teacher** (Diego) tiene que cruzar el conurbano profundo de noche para llegar a su casa en el country y jugar al Age con los pibes. El grupo de WhatsApp no para de escribir. Lo que él manda sale cambiado. Y en el costado de la calle hay un tipo de traje haciendo dedo.

> 🎧 Jugá con auriculares, solo y a oscuras.

Hecho con three.js, Preact y TypeScript. Juego gratis, hecho por fans, sin fines comerciales.

## Qué se puede jugar

1. **El semáforo**: rojo eterno, el celular vibra en el asiento de al lado y el grupo te pregunta dónde estás.
2. **El tipo haciendo dedo**: aparece en el espejo, el camino da la vuelta sobre sí mismo y la única forma de salir es frenar al lado de él. Se sube atrás.
3. **La rueda**: revienta una goma en un descampado. Hay que bajarse, con la linterna del celular, y cambiarla: el baúl, las tuercas, el crique… y lo que pasa mientras tanto.
4. **La casa**: llegás. La notebook, el chat de amigos y el Age.

## Correrlo

```bash
npm install
npm run dev
```

Abrí http://localhost:5173 y apretá **Arrancar**.

| Control | Acción |
|---|---|
| **W / S** | Manejar: avanzar (el auto dobla solo) / frenar y retroceder |
| **Mouse** | Mirar |
| **Click** | Usar: celular, pantalla del GPS, luces, radio, bocina, puertas (la mira se vuelve una manito cuando hay algo para usar) |
| **Mantener click** | Acciones largas (aflojar tuercas, levantar el auto) |
| **Con el celular en la mano** | El mouse mueve el dedo · **Click** toca · **Backspace** atrás · **1-2-3** respuestas rápidas · **Click derecho** guardar |
| **A pie** | **WASD** caminar · **Shift** correr · **F** linterna del celular · **C** sacar el celular para leerlo (y guardarlo) |
| **Esc** | Pausa |

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:4aa1acc5b7464eeeb5fb919b9fb30c55a17f2360f61098d08f05aa7041d974ce -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:1cd65e97e59c04dfeb628eedfb6a489a3874a7de30d8c0902ccbdb5928f7128c -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:01f6a63665548d8101e1f545262c67873c9885970fa37a6634a3b6871bd6338b -->

Apretá **H** para recibir una pista para el momento actual. <!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:7d0dd2dae2c45f988bad8831bffb7cef8aa87b4406a6f7339d341eeaf91113fd -->

Desde el asiento del conductor, mirá el apoyabrazos izquierdo: los cuatro mandos suben o bajan cada **ventanilla** por separado.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

El volumen y el brillo se pueden ajustar en la pantalla inicial y durante la pausa.

<!-- /coderabbit-ai-generated:v1 -->

## Stack

- [three.js](https://threejs.org) (WebGL) con post-proceso propio (bloom, grano, viñeta, aberración)
- [Preact](https://preactjs.com) + Signals para la interfaz encima del 3D
- [Vite](https://vite.dev) + TypeScript
- Web Audio API: casi todo el sonido es sintetizado y espacializado (HRTF); pasos, puertas y lluvia son grabaciones de Freesound
- Texturas de asfalto, tierra y pastizal de [Poly Haven](https://polyhaven.com) (CC0)
- Voces generadas con ElevenLabs (`tools/gen_voices.py`, la clave va en `.env.local`, fuera de git)

## Estructura

```
src/
  main.tsx            arranque
  game/
    Game.ts           loop, render, interacción (raycast desde la mira), manejar / caminar / sentarse
    story.ts          el guion: semáforo, chat, el tipo, el bucle, la rueda, la casa
    lines.ts          todas las líneas habladas (de acá sale plan/06-guion-voces.md)
    hitchhiker.ts     el tipo de traje
    car.ts            auto sobre rieles, espejo retrovisor real, puerta, goma reventada, crique
    tirekit.ts        escena 3: herramientas y zonas del auto
    phone.ts          celular 3D: chats, fotos, mapas, ajustes, linterna
    gps.ts            pantalla del auto con mapa y voz
    walk.ts           caminar en primera persona con colisión
    home.ts           la casa del final
    laptop.ts         la notebook: escritorio, chat de amigos y el Age
    world.ts          barrio procedural: casas, calles, postes, cables, semáforo
    props.ts          fuegos en la calle y el ñandú del vecino
    rain.ts           lluvia y relámpagos
    audio.ts          todo el sonido
    post.ts           efectos de imagen
  ui/                 título, pausa, subtítulos, mira
public/
  models/ voices/ audio/ aoe/ textures/
plan/                 plan del proyecto, decisiones, guion y fases
tools/                scripts (voces, inspección de modelos)
```

## Modo debug

`?debug` arranca sin pantalla de título y expone `window.game` en la consola. Parámetros:

| Parámetro | Qué hace |
|---|---|
| `&green` | Directo a manejar |
| `&s=60` | El auto a 60 m del inicio |
| `&yaw=0.5&pitch=-0.3` | Hacia dónde mira la cámara (radianes) |
| `&phone` (`=home`, `=photos`, `=settings`, `=chats`) | Con el celular en la mano; `&cx=270&cy=900` posición del dedo |
| `&mirror` · `&loop` · `&passenger` | El tipo en el espejo · dentro del bucle · con el tipo sentado atrás |
| `&stranded` · `&out` | Recién reventada la rueda · ya afuera del auto |
| `&tire=2&flash` | Parado frente a la goma reventada, con la linterna |
| `&tirechange=trunk` (`nuts`, `jack`, `swap`, `locked`, `photo`) | En un paso del cambio de rueda (`photo`: llega la foto desde atrás) |
| `&look=fire` (`fire1`, `fire2`, `nandu`) `&d=6` | Parado en la calle mirando un fuego o el ñandú |
| `&home` · `&house` · `&desk` | Llegando a casa · adentro · en la notebook |
| `&age` (`=loading`) | El menú del Age en la notebook |
| `&rain=0.8` · `&exp=1.4` · `&pr=1` | Lluvia · exposición · resolución |
| `&auto&speed=3` | Simula el semáforo y el viaje hasta la rueda sin render |
| `&steps=8` | Simula varios pasos por cuadro (capturas en un navegador sin GPU) |

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:353cbc1a49fb91b28b8347ec1d96637b06ad9b63cace432556670608506271a0 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:d2bb6c54d18c3f202b909d0dc3ebacbf337de4e3affbc84c6e3ac1ad8538a3b9 -->

Con `&country` se puede probar la entrada al country.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:a98b62e28002c9b108b2e5e04a831ebd04b4030b8b5497fc1db782d7ae8c1451 -->

<!-- coderabbit-ai-generated:v1 -->

<!-- coderabbit-ai-generated-section:v1:eeff3d6692438260b7634b80a9a2931953263349494a1241f943e0040daf920f -->

El modo `&auto` escribe los cambios de estado en la consola.

<!-- /coderabbit-ai-generated:v1 -->

<!-- /coderabbit-ai-generated:v1 -->

Ejemplo: http://localhost:5173/?debug&green&s=120

## Subir a itch.io

```bash
npm run package:itch
```

Genera `itch/conurba-profundo-web.zip`. Textos, portada y capturas en [itch/](itch/ITCH.md).

## Licencias

- **Código**: MIT (ver [LICENSE](LICENSE)).
- **Assets** (modelos, sonidos, voces, arte del Age): cada uno con su licencia, ver [CREDITS.md](CREDITS.md). Algunos son **no comerciales**.

Age of Empires II: Definitive Edition © Microsoft Corporation. Conurba Profundo was created under Microsoft's "[Game Content Usage Rules](https://www.xbox.com/en-US/developers/rules)" using assets from Age of Empires II: Definitive Edition, and it is not endorsed by or affiliated with Microsoft.
