# Guion y escenas

## Premisa

Es de noche. **the_teacher** (Diego) tiene que llegar a su casa en un country re top para jugar al Age con el grupo **"Age of empires lovers"**. Para llegar tiene que cruzar el conurbano profundo. Y el conurbano de noche da mucho miedo.

## Escena 1 — El semáforo en rojo (definida)

**Lugar:** esquina del conurbano, de noche. Un semáforo solo, luz naranja de sodio que titila, calle vacía, perros a lo lejos.

### Flujo

1. Fade in desde negro. Motor en ralentí. Semáforo **en rojo**.
2. El jugador aprieta **W** → el auto da un **tironcito y frena solo**, y Diego piensa en voz alta (subtítulo): *"está en rojo…"*. Si insistís mucho, **pasa algo raro** (idea: el semáforo parpadea y por un frame hay alguien parado abajo; o suena una bocina detrás y no hay nadie en el retrovisor).
3. Después de unos segundos (o al tercer intento de W) vibra el celular.
4. Aparece el celular con el chat **"Age of empires lovers"** (apodos en `D-19`):
   > **Luchex:** diego estas para jugar?
   > **santi_ago:** dale que armamos 3v3
   > **加斯顿:** 你们什么时候开始？ *(Gastón desde China: "¿a qué hora arrancan?")*
   > **Gripal:** traducí gastón
5. El jugador elige una respuesta:
   - "Estoy en un rato"
   - "Llego en 20, armen"
   - "Voy manejando, ahora les escribo"
   - [?] más opciones → `D-11`
6. **Al enviar, el celular hace estática** (glitch, ruido, la pantalla se rompe en píxeles) y **el mensaje que se manda es otro**, inquietante pero sutil:
   - "no llego"
   - "hay alguien en la esquina"
7. Los amigos responden normal, como si nada: *"jajaja dale"*. Solo Gastón escribe algo en chino: el grupo lo toma de chiste ("traducí gastón"), pero en realidad **es el único que se da cuenta** (ej. 那不是迭戈 = "ese no es Diego"). El jugador puede traducirlo más adelante y ahí da escalofríos.
8. El semáforo **se pone en verde**. W ya funciona. Arranca el recorrido.

### Checklist de la escena
- [ ] Bloqueo de W mientras está en rojo
- [ ] Trigger del mensaje (tiempo o intentos)
- [ ] UI del celular (chat estilo WhatsApp sin marca)
- [ ] Selector de respuestas (mouse y teclado 1/2/3)
- [ ] Efecto de estática (shader / CSS) + sonido de interferencia
- [ ] Mensaje "cambiado" que se envía
- [ ] Respuestas de los amigos
- [ ] Semáforo a verde + desbloqueo
- [ ] Audio: ralentí, perros, zumbido del farol, vibración del celular

## Escenas siguientes (borrador, a charlar)

Ideas sueltas para "seguir la trama". Nada está decidido. Ver `D-13`.

| # | Escena | Idea de miedo |
|---|---|---|
| 2 | Avenida vacía | Un colectivo sin luces pasa en sentido contrario. Adentro hay gente parada mirándote |
| 3 | Desvío por calle de tierra | Calle cortada ("hay obra"). GPS dice "recalculando" y te manda por adentro del barrio |
| 4 | El kiosco 24hs | Hay que parar a comprar algo (¿la birra para el Age?). El kiosquero no se mueve |
| 5 | Paso a nivel | Barrera baja, no pasa ningún tren, la campana suena igual. Algo cruza las vías |
| 6 | Perros | Jauría que sigue al auto. Si frenás, se callan todos a la vez |
| 7 | El auto se para | Sin nafta / pinchadura. Hay que bajarse y caminar. Primera persona a pie |
| 8 | Llegada al country | La garita está vacía, la barrera arriba. El country está en silencio |
| 9 | La casa | La PC está prendida con el Age abierto. En el chat del grupo los mensajes los mandaste "vos" toda la noche |

## Final(es) — a decidir (`D-14`)
- [ ] Final único o varios según las respuestas del celular
- [ ] ¿Diego llega? ¿Los amigos existen? ¿El que llega es Diego?
