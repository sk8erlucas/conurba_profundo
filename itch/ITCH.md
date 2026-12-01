# Subir Conurba Profundo a itch.io

Todo lo que hay que cargar en **itch.io → Dashboard → Create new project**, campo por campo.

## Archivos de esta carpeta

| Archivo | Para qué |
|---|---|
| `conurba-profundo-web.zip` | El juego. Se sube en **Uploads**. Se regenera con `npm run package:itch` |
| `cover.png` | **Cover image** (630×500) |
| `screenshots/*.png` | **Screenshots** (1280×720). Subilas en este orden: 01-semaforo, 02-celular, 05-el-tipo, 03-espejo, 04-asomado (la 00, pantalla de título, es opcional) |

---

## Campos del formulario

**Title**
```
Conurba Profundo
```

**Project URL**
```
conurba-profundo
```

**Short description or tagline**
```
Son las 23:12. Los pibes te esperan para jugar al Age. Solo tenés que cruzar el conurbano.
```

**Classification:** `Games`

**Kind of project:** `HTML`

**Release status:** `In development` (es un prototipo de la escena 1)

**Pricing:** `No payments` (o `$0 or donate`, como prefieras)

### Uploads
1. Subí `conurba-profundo-web.zip`.
2. Tildá **This file will be played in the browser**.

### Embed options
| Opción | Valor |
|---|---|
| Embed in page | **Manually set size** → **1280 × 720** |
| Mobile friendly | ❌ No (necesita teclado y mouse) |
| Automatically start on page load | ❌ No (el navegador necesita un click para el audio y el mouse) |
| Fullscreen button | ✅ Sí |
| Enable scrollbars | ❌ No |
| SharedArrayBuffer support | ❌ No hace falta |

### Description
Copiá esto en el campo **Description**. itch acepta este formato al pegarlo.

---

> 🎧 **Ponete auriculares. Jugá solo. Jugá a oscuras.**

Son las **23:12**. Diego, *the_teacher*, tiene que llegar a su casa en el country para jugar al Age con los pibes del grupo. El problema es el camino: para llegar hay que cruzar todo el **conurbano profundo**, de noche.

Calles de tierra. Casas de ladrillo hueco y techos de chapa. Un farol cada tanto. Ni un alma en la calle.

Y el semáforo está en rojo.

**Qué vas a encontrar**
- Un viaje en primera persona dentro de un auto viejo, por un barrio que se genera con código.
- Un celular que podés agarrar, con el chat del grupo *"Age of empires lovers"*... que no siempre manda lo que vos escribís.
- Un GPS que te va diciendo por dónde ir, y que recalcula. Todo el tiempo. Siempre unos metros más atrás.
- Un tipo de traje que primero aparece solo en el espejo retrovisor. Y que después se sube.
- Sonido 3D: con auriculares vas a saber de qué lado ladran los perros.

**Controles**
| | |
|---|---|
| **W / S** | Avanzar / retroceder (el auto dobla solo) |
| **Mouse** | Mirar |
| **Click** | Usar: celular, pantalla del GPS, luces, radio, bocina |
| **Con el celular en la mano** | El mouse mueve el dedo · **Click** toca · **Backspace** atrás · **1-2-3** respuestas rápidas |
| **A pie** | **WASD** caminar · **Shift** correr · **F** linterna del celular · **C** mirar el celular |
| **Click derecho** | Guardar el celular |
| **Esc** | Pausa |

**Estado:** prototipo jugable de principio a fin: el semáforo, el tipo haciendo dedo, la rueda y la llegada a casa. Próximamente: lo que había en el baúl.

⚠️ *Contiene sonidos fuertes, luces que parpadean y sustos.*

Hecho con Three.js, Preact y Web Audio. Funciona en Chrome, Edge y Firefox de escritorio.

**Créditos:** modelos de Sketchfab bajo CC BY 4.0: «2009 Skoda Superb» por BHP3D, «Person» por scanontherun. Sonidos de Freesound: «Gravel Steps» por sunboy (CC BY 4.0), «Car Door Close 06» por PNMCarrieRailfan (CC BY-NC 4.0), puerta y lluvia CC0. Texturas de Poly Haven (CC0). Voces generadas con ElevenLabs.

Age of Empires II: Definitive Edition © Microsoft Corporation. Conurba Profundo was created under Microsoft's "Game Content Usage Rules" using assets from Age of Empires II: Definitive Edition, and it is not endorsed by or affiliated with Microsoft.

---

### Details

**Genre:** `Horror`

**Tags** (itch permite hasta 10):
```
horror, first-person, atmospheric, psychological-horror, driving, short, 3d, singleplayer, spanish, walking-simulator
```

**App store links:** vacío

**Custom noun:** vacío

**Community:** `Comments` (sirve para recibir feedback del playtest)

**Visibility & access:**
- Primero **Draft**: lo abrís vos y probás que ande.
- Cuando ande, **Restricted** (con contraseña) si querés que primero lo prueben solo los pibes.
- Al final, **Public**.

### Metadata (sección "More")
| Campo | Valor |
|---|---|
| Language | Spanish |
| Inputs | Keyboard, Mouse |
| Average session | A few minutes |
| Accessibility | Subtitles |
| Content disclosures / warnings | Flashing lights, loud sounds, jump scares |

### Uso de IA
itch.io pregunta si el proyecto tiene contenido generado con IA. Contestalo con sinceridad. El código, y con él todo el arte y el sonido procedural, se escribió con ayuda de Claude. Ninguna imagen ni audio sale de un generador de imágenes o de audio.

---

## Checklist antes de publicar
- [ ] Probar el juego en la página de itch en modo **Draft** (mouse, sonido, celular, GPS).
- [ ] Probar el botón de pantalla completa.
- [ ] **Avisarles a los pibes** que aparecen con apodo (Luchex, santi_ago, 加斯顿, Gripal, Paul_ok) y que estén de acuerdo.
- [ ] Subir la portada y las capturas.
- [ ] Revisar [CREDITS.md](../CREDITS.md) si se sumó algún asset externo.
- [ ] Recién ahí, pasarlo a **Public** o **Restricted**.

## Actualizar el juego después
1. `npm run package:itch` (compila y arma el zip; fijate la fecha de `itch/conurba-profundo-web.zip`).
2. En itch: **Edit game → Uploads**: borrá el zip viejo y subí el nuevo (o usá `butler`).
3. En el upload nuevo volvé a tildar **This file will be played in the browser** y apretá **Save** abajo de todo. Sin el Save, itch sigue sirviendo el anterior.
4. Para probar, abrí la página en una ventana de incógnito (o Ctrl+F5): el navegador puede tener cacheado el `index.html` viejo.
