# Voces con ElevenLabs

## Cómo está preparado el juego

- Todas las líneas habladas están en **`src/game/lines.ts`**, cada una con un **id**, quién la dice, el texto y la emoción.
- El juego busca el audio en **`public/voices/<id>.mp3`**. Si existe lo reproduce; si no, muestra solo el subtítulo. Así se pueden ir sumando voces de a una sin romper nada.
- El chat del celular **no** lleva voz: es texto.

## Requisitos técnicos

| | |
|---|---|
| Formato | **MP3 44.1 kHz mono**, 128 kbps (ElevenLabs lo exporta así por defecto) |
| Nombre | exactamente el `id` de la línea: `tipo_01.mp3` |
| Carpeta | `public/voices/` |
| Volumen | normalizar a **-16 LUFS**, pico máximo -1 dB |
| Silencio | recortar silencio al principio y dejar ~0,2 s al final |

## Casting

| Personaje | Voz buscada | Ajustes sugeridos en ElevenLabs |
|---|---|---|
| **Diego** (the_teacher) — ✅ voz elegida: `5v6YSGBv8Rbr7ufiFR1t` | Hombre 30-40, rioplatense, cansado, más nervioso a medida que avanza | Stability 45%, Similarity 75%, Style 20% |
| **El tipo que hace dedo** — propuesta: `N6aRe3hk1YqaHDtQpTAH` (Juanma - Deep Cinematic, Argentina) | Hombre 45-60, grave, tranquilo de más, amable de una manera incómoda. Nunca sube el tono | Stability 70% (monótono a propósito), Style 35%, velocidad 0.9 |
| **GPS** | Hoy usa la voz del navegador (robótica). Opcional: voz femenina neutra de sistema | Stability 90%, Style 0% |

## Generar por API (`tools/gen_voices.py`)

```
python tools/gen_voices.py                  # todas las que faltan (Diego y Tipo)
python tools/gen_voices.py --takes 3 tipo_06  # 3 tomas, queda la 1ª
python tools/gen_voices.py --use 2 tipo_06    # quedarse con la 2ª
```

- La clave va en `.env.local` (`ELEVENLABS_API_KEY=...`), que está en `.gitignore`. **Nunca** en `plan/` ni en el código.
- Modelo `eleven_v3`; la acotación va como etiqueta (`[en voz baja] Otra vez él.`).
- Recorta silencios, normaliza a -16 LUFS / -1 dBTP y deja 0,2 s de cola (ffmpeg).
- ⚠️ **Plan free:** la API rechaza las voces de la biblioteca (Diego y el Tipo lo son) y no deja diseñar voces. Con el plan **Starter** anda tal cual; además el plan free no permite uso comercial y pide atribución. Con free: generarlas a mano en la web con [06-guion-voces.md](06-guion-voces.md).

## Pasos

- [ ] Elegir o diseñar las voces (Voice Library o Voice Design) con la tabla de casting.
- [ ] Generar cada línea de `src/game/lines.ts`, **2-3 tomas** de las importantes (`tipo_*`).
- [ ] Elegir la mejor toma y recortar silencios.
- [ ] Normalizar a -16 LUFS (Audacity: *Efecto → Normalización de sonoridad*).
- [ ] Guardar como `public/voices/<id>.mp3`.
- [ ] Probar en el juego.

## Guion de líneas

Lo genera el código para no tener dos copias: está en `src/game/lines.ts`. Las acotaciones entre corchetes (`[en voz baja]`, `[inquietante]`) sirven como guía de emoción en ElevenLabs; con los modelos v3 se pueden pegar tal cual en el texto.
