# Guion y escenas

## Premisa

Es de noche. **the_teacher** (Diego) tiene que llegar a su casa en un country re top para jugar al Age con el grupo **"Age of empires lovers"**. Para llegar tiene que cruzar el conurbano profundo. Y el conurbano de noche da mucho miedo.

## Reglas de tono (de tus correcciones)

- El miedo crece **de a poco**. Nada de golpes de efecto gratuitos.
- **Lo que mandás por el celular sale cambiado** (es la gracia): escribís "Estoy en un rato" y se manda "hoy no estoy". Sin estática fuerte, apenas un parpadeo. Los pibes contestan como si nada.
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
4. Chat que va escalando. **Lo que elegís se tipea bien, pero al enviarlo aparece otra cosa:**

   | Elegís | Se manda |
   |---|---|
   | Estoy en un rato | hoy no estoy |
   | Llego en 20, armen | no llego. no me esperen |
   | Voy manejando, ahora les escribo | no estoy manejando |
   | Por la ruta, la de siempre | por donde no hay vuelta |
   | Corto por adentro del barrio | me están llevando por adentro |
   | Ni idea, me lleva el GPS | no sé dónde estoy |
   | Ahí va 📍 | (ubicación en tiempo real) |
   | Para qué? | no me busquen |
   | Ya llego, tranqui | ya llegué |

   La primera vez Diego dice *"¿Qué…? Yo no escribí eso."*. Los pibes contestan normal ("jajaja qué decís", "dale gracioso").
   Gasoil escribe en chino una sola vez → *"Gasoil, tanto tiempo en China te cambió las letras otra vez"*. Cierra con *"diego estás solo en el auto?"*.

5. Se pone en **verde**. Guardás el celular (click derecho) y podés avanzar.

## Escena 2: el tipo de traje (bucle) ✅ implementada

**Modelo:** `person.glb`, un hombre de traje escaneado, retocado: más alto y flaco, desaturado y oscuro. Siempre gira para mirarte y tiembla en los sustos.

1. Después del semáforo **se va la señal** ("Sin servicio"). Lo que mandes queda en espera.
2. En Calle Las Tunas pasás un punto y **en el espejo retrovisor aparece un tipo de traje parado bajo un farol**. Mirando hacia adelante no estaba.
3. Las luces parpadean y **volvés al mismo tramo**. El GPS "vuelve para atrás" (recalcula, la distancia crece). Desde la 2ª vuelta el GPS se rompe.
4. Ahora está adelante, de frente, girando el cuerpo para seguirte. **El bucle se rompe solo si frenás al lado de él.**
5. **Se sube atrás, en el medio del asiento.** Solo se lo ve por el espejo retrovisor, enmarcado entre los dos apoyacabezas, mirándote. Cuando pasás bajo un farol se ilumina un instante.
6. Charla (Age, "1200 de Elo", "das vueltas y siempre volvés al mismo lugar"). GPS: **Tiempo restante: NUNCA**. Si lo mirás mucho por el espejo: *"Mirá la calle, maestro. No a mí."*
7. **Lo terrorífico:** susurra *"Nos están esperando"*… y el asiento de atrás aparece **vacío en el espejo**. Está asomado entre los asientos, con la cara al lado de la tuya. Si girás la cabeza lo ves de frente, tiembla, apagón… y desaparece. Si no girás, a los 7 segundos se apaga todo igual.
8. Diego: *"¿Dónde…? ¿Dónde está?"* · *"La puerta no se abrió… No se abrió."*
9. Vuelve la señal. Gasoil: *"en tu ubicación había dos puntitos. ahora hay uno solo."* · *"pero no es el tuyo."*
10. **¡PUM!** Revienta una rueda → *Continuará…* (arranque de la escena 3).

## Escena 3: la rueda pinchada (PLAN)

**Objetivo de diseño:** primera vez **fuera del auto**. El jugador pierde su refugio. El miedo sube un escalón: hasta ahora todo pasaba "del otro lado del vidrio".

### Lugar
El auto queda tirado en un tramo sin casas: **descampado** con pastizales, un paredón largo con pintadas, **un solo farol que parpadea** y a lo lejos la luz roja de la antena. Silencio total: los perros dejan de ladrar.

### Mecánicas nuevas
- [ ] **Bajarse del auto:** click en la manija de la puerta. Después, caminar en primera persona (WASD + mouse).
- [ ] **Linterna del celular** con una tecla (F), además del interruptor que ya existe en Ajustes. Batería que baja.
- [ ] **Cambiar la rueda paso a paso** (todo con click / mantener click):
  1. Ver cuál está pinchada (trasera derecha).
  2. Abrir el baúl (el modelo del auto ya tiene la tapa separada: se puede animar).
  3. Sacar crique, llave cruz y rueda de auxilio.
  4. Aflojar 4 tuercas (mantener click, chirrido metálico).
  5. Levantar el auto con el crique (mantener click; el auto sube de verdad).
  6. Sacar la rueda (las ruedas del modelo son piezas separadas), poner el auxilio, ajustar.
  7. Bajar, guardar y volver al auto.
- [ ] Colisión simple con el auto (no atravesarlo caminando).

### Escalada de terror (un susto por paso, cada uno peor)
| Paso | Qué pasa |
|---|---|
| Bajarse | Silencio. La **radio del auto se prende sola**, cumbia lenta y deformada. |
| Abrir el baúl | Entre las herramientas está **el saco del tipo de traje**, doblado. |
| Aflojar tuercas | Cada vez que el farol parpadea, al volver la luz **hay una figura de traje en la calle, cada vez más cerca**. Solo se mueve cuando no la mirás o cuando se apaga la luz. |
| Levantar con el crique | El auto **se balancea solo**, como si alguien se moviera adentro. Por la luneta se ve una silueta sentada en el medio del asiento de atrás. |
| Poner el auxilio | Vibra el celular: **"Vos" mandó una foto al grupo**. Es una foto tuya agachado cambiando la rueda, sacada desde atrás. Gasoil: *"diego no te des vuelta"*. |
| Clímax | Pasos que se acercan y una respiración pegada al oído (audio 3D). **Si te das vuelta: está a un metro.** Apagón. Si no te das vuelta, te toca el hombro (sacudón de cámara) y se apaga todo igual. |
| Volver al auto | La puerta está trabada: **las trabas suben y bajan solas**. Cuando abre, arrancás. El GPS vuelve a la normalidad: "Llegada 23:58". En el espejo, el asiento de atrás vacío… y **se escuchan golpes desde adentro del baúl.** |

### Decisiones para vos
- [ ] **D-29** ¿Una sola figura que se acerca o varias (todas iguales, una por farol)?
- [ ] **D-30** ¿Se puede "perder" (si te agarra, volvés al último paso) o es lineal y siempre se sigue?
- [ ] **D-31** ¿Darse vuelta en el clímax es una elección con consecuencia (otro final) o solo cambia el susto?
- [ ] **D-32** ¿Los golpes en el baúl abren la escena 4 (abrir el baúl) o quedan como misterio?

### Assets que hacen falta
- [ ] Crique, llave cruz, rueda de auxilio (Tripo o Sketchfab CC0/CC-BY).
- [ ] Saco de traje doblado (Tripo).
- [ ] Pastizal / descampado (texturas de Poly Haven + planos de pasto).
- [ ] Sonidos: tuercas, crique, pasos en tierra, respiración, trabas de puerta (Freesound o grabados).
- [ ] Voces nuevas de Diego (se suman a `lines.ts` → `plan/06-guion-voces.md`).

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
