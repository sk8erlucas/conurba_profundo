# Créditos y licencias de assets

Registrar **cada** asset externo apenas se descarga.

## Modelos 3D

| Asset | Autor | Fuente | Licencia | Dónde se usa |
|---|---|---|---|---|
| 2009 Skoda Superb | BHP3D | https://sketchfab.com/3d-models/2009-skoda-superb-53dfe733a62a4a419a7e50ae1f58b54f | CC BY 4.0 | El auto (interior y exterior). Optimizado y retocado (interior oscurecido, gomas mate) |
| Person | scanontherun | https://sketchfab.com/3d-models/person-bcd49ca3bcfb43739fd90a8dbfcf5319 | CC BY 4.0 | El tipo de traje. Simplificado, escalado y con shader propio (desaturado, temblor) |

## Sonidos (Freesound)

Los originales van en `plan/new audio/` (no se suben al repo los WAV pesados: se bajan de los links). Lo que usa el juego está recortado y normalizado en `public/audio/`.

| Sonido | Autor | Fuente | Licencia | Dónde se usa |
|---|---|---|---|---|
| Gravel Steps | sunboy | https://freesound.org/s/164865/ | CC BY 4.0 | `steps.mp3`: 10 pasos recortados (los tuyos y los del tipo) |
| car door opening5 | supersnd | https://freesound.org/s/260078/ | CC0 | `door_open.mp3`: puertas y baúl |
| Car Door Close 06 | PNMCarrieRailfan | https://freesound.org/s/682345/ | CC BY-NC 4.0 | `door_close.mp3`: portazos. **No comercial**: si algún día el juego se vende, hay que reemplazarlo |
| 20260531 Raining in Bangkok 01 | kijjaz | https://freesound.org/s/856405/ | CC0 | `rain.mp3`: loop de lluvia de 40 s |

El resto del sonido (motor, viento, perros, radio, sustos, trabas, golpes) es sintetizado con Web Audio.

## Voces

| Asset | Autor | Licencia | Dónde se usa |
|---|---|---|---|
| Voces de Diego y del tipo | Generadas con ElevenLabs | Según el plan de ElevenLabs del autor | `public/voices/` |

## Age of Empires II: Definitive Edition

| Asset | Fuente | Dónde se usa |
|---|---|---|
| Logo, arte del menú (`library_hero`) e ícono | Página de Steam del juego (app 813780) | `public/aoe/`: el escritorio de la notebook, la pantalla de carga y el menú del Age al final |

> Age of Empires II: Definitive Edition © Microsoft Corporation. Conurba Profundo was created under Microsoft's "Game Content Usage Rules" using assets from Age of Empires II: Definitive Edition, and it is not endorsed by or affiliated with Microsoft.
>
> https://www.xbox.com/en-US/developers/rules

Condiciones de esas reglas: el juego es **gratis y sin publicidad**, no se cobra por él y no se usa el logo del Age como logo del juego. Se pueden pedir donaciones.

La música del menú del Age es una melodía original sintetizada. Si se pone el tema oficial en `public/aoe/theme.mp3`, el juego usa ese.

## Código de terceros

| Librería | Licencia |
|---|---|
| three.js | MIT |
| Preact / @preact/signals | MIT |
| Vite | MIT |

> CC BY 4.0: los créditos se muestran en la pantalla final del juego y tienen que estar en la página de itch.
