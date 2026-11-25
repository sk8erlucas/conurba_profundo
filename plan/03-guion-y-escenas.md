# Guion y escenas

## Premisa

Es de noche. **the_teacher** (Diego) tiene que llegar a su casa en un country re top para jugar al Age con el grupo **"Age of empires lovers"**. Para llegar tiene que cruzar el conurbano profundo. Y el conurbano de noche da mucho miedo.

## Reglas de tono (de tus correcciones)

- El miedo crece **de a poco**. Nada de golpes de efecto gratuitos: el chat se comporta como un chat normal y lo raro se cuela de a poco.
- **Micro-glitches** (parpadeos, cortes de un instante) aparecen cada tanto para que *siempre* algo parezca andar mal, pero sin romper la lectura.
- Humor seco y conurbano en los diálogos. El humor baja la guardia y el susto pega más.
- **Gastón = "Gasoil"**. Su nombre nunca aparece en caracteres chinos. El chiste de China se usa **una sola vez**.

## Personajes del chat "Age of empires lovers"

| Real | En el juego | Rasgo |
|---|---|---|
| El profe (Diego) | the_teacher / "Vos" | El jugador |
| Lucho | Luchex | El que organiza |
| Santi | santi_ago | Bardero |
| Pablo | Paul_ok | Se ríe de todo |
| Gastón | **Gasoil** | Vive en China. Es el único que nota cosas |
| Grippo | Gripal | Seco, le contesta a todos |

---

## Escena 1: el semáforo en rojo ✅ implementada

**Lugar:** esquina del conurbano, de noche. Un semáforo, luz naranja de sodio, calle vacía, perros a lo lejos.

1. Fade in desde negro. Motor en ralentí. Semáforo **en rojo**.
2. **W** → el auto da un tironcito y frena. Diego: *"Está en rojo…"*. Si insistís 6 veces, el farol parpadea y por un instante hay alguien abajo del semáforo.
3. Vibra el celular. Lo agarrás con click. **Mientras tenés el celular en la mano no se puede manejar y la vista queda fija**: el mouse mueve un dedo/cursor sobre la pantalla.
4. Chat que va escalando (los mensajes salen **limpios**, se manda lo que elegiste):

   > **Luchex:** diego estas para jugar?
   > **santi_ago:** dale que armamos 3v3
   > **Gripal:** yo voy con francos, no me rompan las bolas
   > **Paul_ok:** el teacher siempre llega tarde jajaja
   > 👉 *Respondés:* "Estoy en un rato" / "Llego en 20, armen" / "Voy manejando, ahora les escribo"
   > **Luchex:** jajaja dale. por dónde venís?
   > 👉 *Respondés:* "Por la ruta, la de siempre" / "Corto por adentro del barrio" / "Ni idea, me lleva el GPS"
   > **santi_ago:** por adentro? de noche? sos valiente eh
   > **Gasoil:** 你们几点开始？我这边是中午
   > **Gripal:** Gasoil, tanto tiempo en China te cambió las letras otra vez
   > **Gasoil:** jajaja perdón, el teclado. decía a qué hora arrancan, acá es mediodía
   > **Paul_ok:** cuando llegue el profe, como siempre
   > **Luchex:** diego mandá ubicación así te vamos esperando
   > 👉 *Respondés:* "Ahí va 📍" (se manda ubicación en tiempo real) / "Para qué?" / "Ya llego, tranqui"
   > **santi_ago:** che, tu ubicación te marca parado en el mismo lugar hace 20 minutos
   > **Paul_ok:** el GPS de mierda ese
   > *(micro-glitch)*
   > **Gasoil:** diego estás solo en el auto?
   > **Gripal:** qué pregunta es esa
   > **Gasoil:** nada. me pareció.

5. Se pone en **verde**. Guardás el celular (click derecho) y podés avanzar.

## Escena 2: el tipo haciendo dedo (bucle) ✅ implementada

1. Después del semáforo **se va la señal** del celular ("Sin servicio"). Si escribís, el mensaje queda en "esperando conexión".
2. Doblás en Calle Las Tunas. Pasás un punto de la calle y **en el espejo retrovisor aparece un tipo parado haciendo dedo**. Mirando hacia adelante no estaba.
3. Seguís unos segundos. Las luces parpadean y **volvés al mismo tramo**. El GPS "vuelve para atrás": recalcula y la distancia crece.
4. Ahora el tipo está adelante, haciendo dedo y siguiéndote con la cabeza. Si no parás, el bucle se repite. Desde la segunda vuelta **el GPS se rompe**: estática y después nada.
   - Vuelta 1: *"¿Qué…? Ya pasé por acá."*
   - Vuelta 2: *"Otra vez él."*
   - Vuelta 3: *"¿Y si paro?"*
5. **El bucle se rompe solo si frenás al lado de él.** Se sube al auto (asiento del acompañante).
6. Conversación con el tipo, aterradora y con referencias al Age:
   > **Tipo:** Gracias, maestro. Hace rato que estaba ahí.
   > **Diego:** ¿Hasta dónde vas?
   > **Tipo:** Hasta donde vayas vos.
   > **Tipo:** ¿Vas al country? Linda zona. De ahí no sale nadie.
   > **Diego:** Voy a jugar al Age con unos amigos.
   > **Tipo:** Ah, el Age. Yo jugaba. Me quedé clavado en 1200 de Elo… años.
   > **Tipo:** Esto es igual, ¿viste? Das vueltas y vueltas y siempre volvés al mismo lugar.
   > **Tipo:** No le hagas caso a esa (*por el GPS*). No sabe nada.
   > **Tipo:** Dale, que tus amigos te están esperando. Nos están esperando.
7. El GPS vuelve, pero dice **Tiempo restante: NUNCA**.
8. Vuelve la señal y entran mensajes atrasados:
   > **Luchex:** diego?
   > **santi_ago:** te quedaste sin señal?
   > **Gasoil:** diego, quién está con vos en el auto?
   > **Gripal:** Gasoil qué decís
   > **Gasoil:** en su ubicación hay dos puntitos.
9. Fin del prototipo: *Continuará…*

## Escenas siguientes (borrador)

| # | Escena | Idea de miedo |
|---|---|---|
| 3 | Avenida vacía | Un colectivo sin luces pasa en sentido contrario. Adentro hay gente parada mirándote |
| 4 | El kiosco 24hs | El tipo te pide parar a comprar. El kiosquero no se mueve |
| 5 | Paso a nivel | Barrera baja, no pasa ningún tren, la campana suena igual |
| 6 | Perros | Jauría que sigue al auto. Si frenás, se callan todos a la vez |
| 7 | El auto se para | Hay que bajarse y caminar (linterna del celular) |
| 8 | Llegada al country | La garita está vacía, la barrera arriba. Silencio |
| 9 | La casa | La PC está prendida con el Age abierto. ¿El acompañante sigue con vos? |

## Final(es), a decidir (`D-14`)
- [ ] Final único o varios según las respuestas del celular
- [ ] ¿Diego llega? ¿Quién es el tipo? ¿El que llega es Diego?
