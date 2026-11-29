"""
Genera plan/06-guion-voces.md a partir de src/game/lines.ts (la única fuente de verdad).
Marca con ✅ las líneas que ya tienen audio en public/voices/<id>.mp3.

  python tools/export_lines.py
"""
import pathlib, re

root = pathlib.Path(__file__).resolve().parent.parent
src = (root / "src/game/lines.ts").read_text(encoding="utf-8")
voices = root / "public/voices"

pat = re.compile(
    r"(\w+):\s*\{\s*speaker:\s*'(\w+)',\s*text:\s*'((?:[^'\\]|\\.)*)',\s*emotion:\s*'\[([^\]]*)\]',?\s*\}",
    re.S,
)
lines = [(m.group(1), m.group(2), m.group(3), m.group(4)) for m in pat.finditer(src)]

ORDER = ["Diego", "Tipo", "GPS"]
INFO = {
    "Diego": "Hombre 30-40, rioplatense, cansado, cada vez más nervioso. **Voz de ElevenLabs: `5v6YSGBv8Rbr7ufiFR1t`**",
    "Tipo": "Hombre 45-60, grave, tranquilo de más, amable de una manera incómoda. Nunca sube el tono. **Voz propuesta: `N6aRe3hk1YqaHDtQpTAH`** (Juanma - Deep Cinematic, Argentina).",
    "GPS": "**Opcional** (hoy usa la voz del navegador). Voz de sistema femenina, neutra y plana.",
}

out = [
    "# Guion de voces (para ElevenLabs)",
    "",
    "> Generado automáticamente desde `src/game/lines.ts` con `python tools/export_lines.py`. No editar a mano: cambiá `lines.ts` y volvé a generar.",
    "",
    "**Cómo usarlo:** copiá la línea de cada bloque tal cual en ElevenLabs. Bajá el audio como **MP3** y guardalo en `public/voices/` con el nombre que dice el título (por ejemplo `diego_rojo_1.mp3`). El juego lo reproduce solo.",
    "",
    "✅ = ya tiene audio · ⬜ = falta",
    "",
]
for sp in ORDER:
    group = [l for l in lines if l[1] == sp]
    if not group:
        continue
    done = sum((voices / f"{l[0]}.mp3").exists() for l in group)
    out += [f"## {sp}  ({done}/{len(group)})", "", INFO[sp], ""]
    for lid, _, text, emo in group:
        mark = "✅" if (voices / f"{lid}.mp3").exists() else "⬜"
        text = text.replace("\\'", "'")
        out += [f"### {mark} `{lid}.mp3`", "", "```", f"[[{emo}]] {text}", "```", ""]

(root / "plan/06-guion-voces.md").write_text("\n".join(out), encoding="utf-8")
print(f"OK: {len(lines)} líneas -> plan/06-guion-voces.md")
