# Assets 3D, texturas y sonido

## Regla de oro de licencias

- **CC0** → usar sin dar crédito. Ideal.
- **CC-BY** → usar dando crédito (pantalla de créditos + archivo `CREDITS.md`).
- **CC-BY-NC** → solo si el juego nunca se monetiza. Evitar.
- **"Standard/Royalty free" de tiendas** → leer cada uno.
- Registrar **cada asset** en `assets/CREDITS.md` apenas se baja (nombre, autor, URL, licencia). Si no, después es imposible.

## Fuentes de modelos (gratis)

| Fuente | Licencia | Qué sirve para nosotros |
|---|---|---|
| **Kenney.nl** (Car Kit, City Kit Roads/Suburban, Survival Kit) | CC0 | Autos, calles, casas, postes, base rápida low-poly |
| **Quaternius** | CC0 | Autos, personajes, props urbanos, animados |
| **Poly Pizza** (poly.pizza) | CC0 / CC-BY (mirar cada uno) | Buscador de miles de low-poly en GLB |
| **Sketchfab** (filtro "Downloadable" + licencia) | CC-BY mayormente | Lo más específico: colectivos, Falcon, Fiat 147, garitas, chapas, perros. Descarga directa en GLB |
| **itch.io** (tags `psx`, `ps1`, `cc0`, `horror`) | Varía | Packs PSX de terror: props urbanos, autos, faroles |
| **OpenGameArt** ("PSX style cars", etc.) | Varía, hay CC0 | Autos y props estilo PS1 |
| **Mixamo** (Adobe, cuenta gratis) | Uso libre en juegos | Personajes + animaciones (caminar, quedarse quieto mirando, correr) |
| **Generación con IA** (Meshy, Tripo, Hunyuan3D) | Según plan de cada servicio | Props argentinos que no existen gratis: kiosco con reja, puesto de choripán, carrito cartonero, garita del country. Revisar términos antes |

## Texturas, cielo e iluminación

| Fuente | Licencia | Uso |
|---|---|---|
| **Poly Haven** | CC0 | HDRIs de noche, texturas de asfalto, ladrillo, chapa |
| **ambientCG** | CC0 | Texturas PBR: asfalto roto, revoque, ladrillo hueco, tierra |
| **Fotos propias** | Tuyas | **Lo que más vende el "conurbano real"**: paredones, carteles pintados a mano, persianas de kioscos. Sacar fotos de noche/día y usarlas como textura |

## Sonido

| Fuente | Licencia | Uso |
|---|---|---|
| **Freesound.org** | CC0 / CC-BY (mirar cada uno) | Perros, motos, colectivo, grillos, zumbido de transformador, sirenas |
| **Sonniss GDC bundles** | Royalty-free | Packs grandes de SFX profesionales |
| **Grabaciones propias** con el celular | Tuyas | Ambiente real de barrio de noche, cumbia lejana, perros |
| **Sintetizado por código** (como midu) | — | Ruido de viento/zumbido con Web Audio, sin archivos |

## Lista de compras (props a buscar)

### Imprescindibles para la escena 1 (semáforo)
- [ ] Auto del jugador: interior con volante y tablero (vista primera persona) — `D-04`
- [ ] Semáforo argentino (los de poste con visera)
- [ ] Calle con asfalto roto, cordón, zanja/cuneta
- [ ] Poste de luz con farol de sodio (luz naranja) y cables
- [ ] Celular en mano (modelo simple o solo UI 2D) — `D-08`
- [ ] Algunas casas bajas con rejas, paredón con pintadas

### Para el resto del recorrido
- [ ] Colectivo (aunque sea estacionado/abandonado)
- [ ] Autos viejos: Falcon, 147, Taunus, Renault 12 (genéricos sin logos)
- [ ] Kiosco con reja / "ventanita"
- [ ] Perros callejeros (animados)
- [ ] Carrito cartonero
- [ ] Contenedor de basura, bolsas, gomas quemadas
- [ ] Paso a nivel / vías del tren
- [ ] Garita y barrera del country, paredón perimetral, cámaras
- [ ] Casa de Diego en el country (interior: PC con el juego abierto)
- [ ] Personajes: figura parada en la esquina, motochorro, vecino — `D-07`

## Estilo elegido: realista oscuro (D-06)

Esto cambia cómo elegimos assets:

- **Priorizar Sketchfab (filtro Downloadable + CC-BY/CC0), Poly Haven y ambientCG** sobre Kenney/Quaternius (esos son low-poly de colores, no pegan con realista). Kenney/Quaternius quedan solo para blockout de Fase 1.
- **Escaneos 3D / fotogrametría** (Sketchfab tiene muchos de calles, paredones, basura, autos viejos): se ven reales sin modelar.
- **Materiales PBR** completos (color, normal, rugosidad) para asfalto mojado, chapa oxidada, revoque descascarado.
- **La oscuridad nos ayuda**: lo que no ilumina el farol o los faros no hace falta que sea lindo. Gastar calidad solo en lo que se ve de cerca (interior del auto, semáforo, celular, lo que asusta).
- **Asfalto mojado** (reflejos de los faroles en charcos) = el truco que más "realista" se ve con poco esfuerzo.
- Fotos propias del conurbano (`D-09`) valen todavía más en realista.

## Pipeline de optimización

- [ ] Todo se pasa a **GLB**.
- [ ] `npx @gltf-transform/cli optimize in.glb out.glb --compress meshopt --texture-compress ktx2` (o webp).
- [ ] Texturas: 2048 px para lo que se ve de cerca (auto, celular), 1024 o menos para el resto.
- [ ] Unificar escala (1 unidad = 1 metro) y orientación en Blender antes de exportar.
- [ ] **Luz horneada en Blender (lightmaps)** para la escena fija: obligatoria en realista para que se vea bien sin matar los FPS. Las luces dinámicas quedan solo para faros del auto y linterna.
- [ ] LODs (versiones simples a lo lejos) con `gltf-transform simplify`.

## Ojo con

- **Marcas y logos reales** (Coca-Cola, YPF, líneas de colectivo reales, nombres de políticos en las pintadas): cambiarlos por inventados. Más seguro y más gracioso ("Kiosco El Turco 24hs").
- **Age of Empires**: se usa el arte oficial (logo, ícono, menú) bajo las *Game Content Usage Rules* de Microsoft, que lo permiten en juegos de fans gratis y sin publicidad, con el aviso de CREDITS.md. No usar el logo del Age como logo de nuestro juego.

## Tripo AI (plan gratis: 200 créditos/mes)

Para los modelos que no existen gratis. **Los créditos no se acumulan: planificar qué generar cada mes.**

### Reglas
- [ ] **Una prueba barata primero** (generación base sin texturas HD) y recién después la versión final.
- [ ] No gastar créditos en correcciones chicas: eso se arregla en Blender (escala, orientación, limpiar).
- [ ] Bajar siempre en **GLB** y pasar por `gltf-transform optimize`.
- [ ] Registrar cada modelo en `CREDITS.md` y revisar los términos de uso del plan gratis (licencia de uso de lo generado).

### Prioridad (en este orden)
1. [ ] **El tipo que hace dedo**: parado, brazo estirado con el pulgar arriba, buzo con capucha, jean gastado. Y una versión **sentada** para el acompañante.
2. [ ] **Interior del auto viejo**: tablero de un sedán de los 80 (volante, tablero analógico, espejo retrovisor).
3. [ ] **Auto exterior** genérico de los 80 sin logos (para autos abandonados en la calle).
4. [ ] **Props del barrio**: tanque de agua negro, garrafa, carrito cartonero, kiosco con reja.

### Prompt base (mantener igual en todos para que parezcan del mismo juego)
```
[objeto], realistic, worn and dirty, Argentine working-class suburb, 1980s-2000s,
night lighting neutral, PBR textures, game-ready, low-to-mid poly, no logos, no text
```
Ejemplo:
```
a man standing on the roadside hitchhiking with his right thumb up, dark hoodie with hood up,
worn jeans, sneakers, face in shadow, realistic, worn and dirty, Argentine working-class
suburb, PBR textures, game-ready, low-to-mid poly, no logos, no text
```

### Post-proceso
- [ ] Escala: 1 unidad = 1 metro (persona ≈ 1,75 m).
- [ ] Pivot en los pies, mirando a +Z.
- [ ] Texturas a 1024 px (2048 solo para el interior del auto).
- [ ] Para el tipo: separar la cabeza como hueso u objeto aparte (el juego la gira para que te siga con la mirada).
