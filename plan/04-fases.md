# Fases de desarrollo

Cada fase termina con algo **jugable**. No pasar a la siguiente sin cerrar la anterior.

---

## Fase 0 — Decisiones y setup
**Meta:** proyecto creado, corre una escena vacía en el navegador.

- [ ] Responder todas las decisiones de [00-decisiones.md](00-decisiones.md)
- [x] `git init` (falta el repo en GitHub → `D-17`)
- [x] Crear proyecto según stack (`D-01`, `D-02`)
- [ ] Estructura de carpetas: `src/game/`, `src/ui/`, `public/models/`, `public/audio/`, `assets-src/` (originales sin optimizar)
- [x] Canvas Three.js a pantalla completa + render loop
- [x] Cámara en primera persona + Pointer Lock (mirar con mouse)
- [x] `CREDITS.md` creado
- [ ] Deploy de prueba (`D-16`) para ver que corre online

**Entregable:** abrís la URL y mirás alrededor en un plano gris.

---

## Fase 1 — Prototipo escena del semáforo (en cubos)
**Meta:** toda la mecánica de la escena 1 funcionando con cubos, sin arte.

- [x] Auto con interior procedural (tablero, volante, parantes); semáforo con visera; barrio procedural
- [x] Control del auto: **W avanza, S retrocede, dobla solo** sobre el camino (`D-05`)
- [x] Máquina de estados de la escena: `ROJO → MENSAJE → RESPONDIENDO → ESTÁTICA → VERDE`
- [x] Bloqueo de W en rojo + feedback (`D-10`)
- [x] **Celular 3D** que se agarra con click; pantalla = canvas como textura; click por UV (`D-08`)
- [x] Chat con mensajes que entran con delay y "escribiendo…"
- [x] Opciones de respuesta seleccionables
- [x] Efecto de estática en la pantalla del celular + sacudón de imagen + sonido
- [x] Mensaje cambiado + respuesta de los amigos
- [x] Semáforo a verde → se puede avanzar

- [x] **Pantalla táctil con GPS**: mapa, voz, recálculo que te deja metros atrás (`D-23`)
- [x] Perillas: luces, radio (cumbia sintetizada con estática), bocina
- [x] Evento raro si insistís con W: el farol parpadea y aparece una silueta
- [ ] **Playtest tuyo** de la escena

**Entregable:** la escena 1 se juega de punta a punta. ✅ Primera versión lista (2026-11-23).

---

## Fase 2 — Atmósfera
**Meta:** que dé miedo aunque todavía sea gris.

- [x] Oscuridad: luz ambiente casi nula, faroles de sodio naranjas, faros del auto
- [x] Niebla (`FogExp2`)
- [~] Post-proceso realista (`D-06`) — hecho: bloom, grano, viñeta, aberración; falta SSAO —: tone mapping ACES/AgX, grano sutil, viñeta, bloom en faroles y semáforo, aberración cromática leve, SSAO (opcional)
- [ ] Asfalto mojado con reflejos de los faroles
- [x] Audio base: Web Audio, ambiente en loop, ralentí del motor
- [x] Audio 3D posicional (HRTF): perro a la izquierda, moto que pasa
- [x] Celular: vibración, notificación, sonido de estática
- [x] Pantalla de título + aviso "jugá con auriculares, a oscuras"
- [ ] Pantalla de carga con progreso (hace falta cuando haya modelos GLB)

**Entregable:** escena 1 con clima. Probarla con alguien a oscuras.

---

## Fase 2b: Correcciones del primer playtest + Escena 2
- [x] Celular: bloquea el manejo y fija la vista; cursor/dedo visible; navegación con atrás
- [x] Celular: pantallas de inicio, chats, fotos, ajustes (linterna)
- [x] Chat natural (sin glitch al enviar) y conversación inicial más larga y más turbia
- [x] Micro-glitches sutiles; sin señal por tramos
- [x] Gastón → Gasoil; chiste de China una sola vez
- [x] GPS: distancia + tiempo restante; falla; "NUNCA"
- [x] Espejo retrovisor real (segunda cámara)
- [x] Escena 2: tipo haciendo dedo, bucle, se sube al auto, diálogos
- [x] Sistema de voces listo para ElevenLabs (`src/game/lines.ts` + `public/voices/`)
- [ ] Generar las voces en ElevenLabs (ver [05-voces-elevenlabs.md](05-voces-elevenlabs.md))
- [ ] Generar el tipo y el interior del auto en Tripo (ver [02-assets-3d.md](02-assets-3d.md))
- [ ] Playtest de las escenas 1 y 2

---

## Fase 2c: Modelos reales + correcciones del 2º playtest
- [x] Auto real (`2009_skoda_superb.glb`, CC-BY): interior con pantalla central = GPS
- [x] Tipo de traje (`person.glb`, CC-BY) retocado para dar miedo
- [x] Lo que mandás sale cambiado ("Estoy en un rato" → "hoy no estoy")
- [x] Celular más cerca de la cara
- [x] El tipo se sube **atrás** y se lo ve por el espejo
- [x] Se asoma al lado tuyo y desaparece
- [x] Cliffhanger: revienta la rueda
- [x] `plan/06-guion-voces.md` generado desde `lines.ts` (formato `[[emoción]] texto`)
- [x] Primera voz de ElevenLabs en el juego (`diego_rojo_1`)
- [x] ~~Sacar los logos de la marca~~: se quedan (juego no comercial)
- [ ] Generar el resto de las voces

## Fase 2e: Correcciones del 3º playtest + optimización
- [x] El celular **suena** (dos tonos) cuando llega un mensaje y no lo estás mirando
- [x] Si lo dejás antes del verde, **vuelve a sonar y vibrar cada tanto** y te dice dónde está
- [x] Al ponerse en verde, **bocinazo de un auto de atrás** (sonido 3D)
- [x] Si no avanzás: "Apretá W para avanzar" (o "Guardá el celular y apretá W"), con bocinazos cada 6 s
- [x] 10 voces de Diego en el juego (voz `5v6YSGBv8Rbr7ufiFR1t`), normalizadas a -16 LUFS
- [x] Optimización sin perder calidad:
  - celular y GPS solo se redibujan cuando cambian (antes subían texturas a la GPU 30 veces por segundo)
  - espejo a 30 fps
  - 15 → 11 luces en el shader (un foco delantero en vez de dos, una luz para el semáforo, 3 faroles reales)
  - zumbido de faroles con paneo barato (HRTF solo para sonidos sueltos)
  - resolución máxima 1,5x en pantallas retina + **resolución adaptable** si la compu no da abasto
  - MSAA real en el post-proceso (antes el antialias no se aplicaba)
  - en pausa dibuja a 10 fps
- [ ] Probar en una notebook común y ajustar `MAX_PR` si hace falta (`?pr=1` para forzar)

## Fase 2f: El tipo camina + bajarse del auto (2026-11-26)
- [x] El tipo ya no se teletransporta: **camina hasta la puerta de atrás**, se escucha la puerta (sonido 3D), el auto se hunde y aparece en el espejo
- [x] Pasos en 3D mientras se acerca
- [x] Asomado entre los asientos: **cara normal**, sin deformación ni golpe de sonido; solo quieto, demasiado cerca, en silencio
- [x] Puerta del conductor animada (bisagra) + **manija interior** ("Bajarse")
- [x] Después del reventón: el auto queda inclinado, Diego dice que hay que bajar, ayuda si no encontrás la manija
- [x] Caminar afuera: WASD, Shift corre, mouse mira, pasos, colisión con el auto y la puerta abierta, no te deja alejarte
- [x] Linterna del celular con **F** (sin batería todavía)
- [x] Afuera: los perros se callan, el motor se escucha opaco
- [x] Mirar la rueda trasera derecha de cerca → "La de atrás. Reventada…" → Continuará
- [x] Vidrios del auto oscuros (desde afuera se veían grises)
- [x] `tools/gen_voices.py`: genera las voces que faltan con la API de ElevenLabs (clave en `.env.local`, fuera de git)
- [ ] Generar las voces: **la cuenta free no permite voces de la biblioteca por API** (ver [05-voces-elevenlabs.md](05-voces-elevenlabs.md))
- Atajos de prueba: `?debug&passenger` (el tipo camina y sube), `?debug&stranded` (recién reventada), `?debug&out` (ya afuera)


## Fase 2g: Escena 3 (la rueda), 4º playtest y repo público (2026-11-29)
- [x] Semáforo más corto: **dos respuestas y pasa a verde**. El resto de la charla entra manejando (notificaciones en el celular + subtítulo) y el chiste de China pasó al chat de la notebook
- [x] Al bajarse, **Diego agarra el celular** del asiento (se ve) y lo lleva en la mano: abajo a la derecha, con la pantalla de la linterna; la luz sale del celular
- [x] Gomas mate (ya no reflejan la linterna) y **goma reventada visible**: aplastada, abombada, con un tajo y jirones
- [x] Pasos, puertas y lluvia con **grabaciones de Freesound** (ver CREDITS.md)
- [x] 13 voces nuevas incorporadas (y `diego_gasoil` regrabada)
- [x] **Arte oficial del Age** en la notebook: ícono, pantalla de carga y menú (Game Content Usage Rules). Si se pone `public/aoe/theme.mp3`, suena el tema oficial
- [x] **Escena 3 jugable**: baúl (con el saco del tipo) → 4 tuercas (cada una, un parpadeo y la figura más cerca en la calle) → crique (el auto se balancea, hay alguien sentado atrás) → auxilio → "Vos" manda una foto tuya de espaldas, Gasoil: *"diego no te des vuelta"* → pasos y respiración atrás (si te das vuelta está a un metro; si no, te habla al oído) → apagón → las trabas suben y bajan → arriba del auto, **golpes desde el baúl**
- [x] La radio se prende sola al bajarse
- [x] README, LICENSE (MIT para el código) y repo público
- [ ] Voces nuevas de la escena 3 (ver ⬜ en `06-guion-voces.md`)
- [ ] Escena 4: el baúl

## Fase 2h: 5º playtest (2026-12-01)
- [x] El zip de itch estaba viejo (26/11): se regenera con `npm run package:itch` (ver pasos en `itch/ITCH.md`)
- [x] Al bajarse, Diego agarra el celular del asiento y **se lo guarda en el bolsillo** (ya no queda delante de la cara)
- [x] Caminando: **F** saca el celular con la linterna (y apagarla lo guarda) · **C** lo levanta para leer, sin dejar de mirar con el mouse
- [x] Sin subtítulos con el texto de los mensajes: el celular **vibra** y avisa que hay mensajes; si no los leés, quedan sin leer. Diego solo contesta lo de Gasoil ("¿Solo?…") si lo leyó
- [x] **La foto es real**: se renderiza la escena desde atrás tuyo, con flash, con Diego agachado junto a la rueda. Sale desde tu celular (vos no la mandaste) y te enterás porque Luchex pregunta. Si no lo mirás, Diego lo saca solo
- [x] La mira se vuelve una **manito** sobre lo que se puede usar, con un mouse chiquito con el botón izquierdo marcado (titila si hay que mantener)
- [x] Texturas de foto (Poly Haven, CC0): **asfalto**, **pastizal** y **tierra**
- [x] **Fuegos en la calle**: cubiertas quemándose con llamas, brasas, chispas, humo, luz que tiembla y sonido 3D. Uno en la recta del bucle, otro en un baldío y otro detrás del auto varado (la figura aparece contra el fuego)
- [x] **El ñandú del vecino**: patio con alambrado, cartel "CUIDADO CON EL ÑANDÚ", lamparita; te sigue con el cuello y brama cuando pasás
- [x] Tema oficial del Age (del video de título del juego instalado) en `public/aoe/theme.mp3`
- [x] 6 voces nuevas de la escena 3 (`diego_saco`, `diego_figura`, `diego_adentro`, `diego_foto`, `diego_trabas`, `diego_baul`)
- [ ] Voz que falta: `tipo_oido`
- [ ] Escena 4: el baúl

## Fase 2d: Escena 3, la rueda (ver [03-guion-y-escenas.md](03-guion-y-escenas.md#escena-3-la-rueda-pinchada-plan))
- [x] Responder D-29 a D-32 (una figura, lineal, un final, el baúl abre la escena 4)
- [x] Caminar fuera del auto + colisión simple
- [~] Linterna con tecla (F) — falta la batería
- [ ] Cambio de rueda paso a paso (baúl, tuercas, crique, auxilio)
- [ ] Escalada de sustos por paso
- [ ] Assets: crique, llave cruz, auxilio, saco, descampado, sonidos

---

## Fase 3 — Arte de la escena 1
**Meta:** la esquina del conurbano se ve real.

- [ ] Bajar y registrar assets de la "lista imprescindible" de [02-assets-3d.md](02-assets-3d.md)
- [ ] Pipeline Blender → GLB → `gltf-transform optimize`
- [ ] Hornear luces (lightmaps) de la esquina en Blender
- [ ] Medir FPS en una compu floja: si no llega a 60, bajar texturas/sombras antes de seguir
- [ ] Interior del auto (volante, tablero, espejo retrovisor)
- [ ] Semáforo, poste, cables, casas, paredón con pintadas
- [ ] Texturas de fotos propias (si `D-09` = sí)
- [ ] Celular final (modelo 3D o UI 2D) (`D-08`)
- [ ] Estática final como shader

**Entregable:** escena 1 terminada. **Primer hito publicable** (se puede mostrar en redes).

---

## Fase 4 — El recorrido
**Meta:** encadenar escenas 2 a 9 (según `D-13`).

- [ ] Sistema de escenas/tramos con carga progresiva (la siguiente se carga mientras jugás la actual)
- [ ] Transiciones (fundido a negro, túnel de árboles, curva)
- [ ] Sistema de eventos/triggers por posición ("al pasar por acá, sucede X")
- [ ] Sistema de diálogo/chat reutilizable (el grupo sigue escribiendo durante el viaje)
- [ ] Escena por escena: blockout → mecánica → atmósfera → arte (repetir Fases 1-3 en chico)
- [ ] Bajarse del auto y caminar (si `D-05` lo incluye)
- [ ] NPCs y amenazas (`D-07`)
- [ ] Jump scares 2D y 3D

**Entregable:** el juego de principio a fin.

---

## Fase 5 — Final y pulido
- [ ] Final(es) (`D-14`)
- [ ] Guardado de progreso (localStorage)
- [ ] Menú de opciones: volumen, sensibilidad del mouse, brillo, calidad gráfica
- [ ] Idiomas (`D-15`)
- [ ] Créditos (con todos los CC-BY)
- [ ] Optimización: medir FPS en compu floja, bajar texturas, luces horneadas
- [ ] Soporte móvil/joystick (si `D-18`)
- [ ] Playtest con 3-5 personas, anotar dónde se asustan y dónde se aburren

---

## Fase 6 — Lanzamiento
- [ ] **Hacer público el repo** (ver `D-17` en decisiones)
- [ ] Dominio (`D-16`)
- [ ] Imagen OG para compartir, título y descripción
- [ ] Trailer corto / gif de la escena del semáforo
- [ ] Publicar en itch.io además de la web propia (opcional)
- [ ] Revisar licencias de todos los assets una última vez
