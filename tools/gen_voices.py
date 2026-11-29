"""
Genera con ElevenLabs las voces que faltan en public/voices/ a partir de src/game/lines.ts.

  python tools/gen_voices.py                 # todas las que faltan (Diego y Tipo)
  python tools/gen_voices.py tipo_01 tipo_08 # solo esas (las pisa si ya existen)
  python tools/gen_voices.py --takes 3 tipo_06

La clave se lee de la variable ELEVENLABS_API_KEY o del archivo .env.local (ignorado por git).
Cada toma cruda queda en assets-src/voices/<id>_<n>.mp3; la primera se procesa
(recorte de silencio inicial, -16 LUFS, pico -1 dB, 0,2 s de cola) y va a public/voices/<id>.mp3.
Para quedarte con otra toma: python tools/gen_voices.py --use 2 tipo_06
"""
import json, os, pathlib, re, subprocess, sys, urllib.request, urllib.error

root = pathlib.Path(__file__).resolve().parent.parent
out_dir = root / "public/voices"
raw_dir = root / "assets-src/voices"

VOICES = {
    # Nicolás - Calm & Natural (rioplatense)
    "Diego": "5v6YSGBv8Rbr7ufiFR1t",
    # Juanma - Deep Cinematic, Argentina (grave, pausado)
    "Tipo": "N6aRe3hk1YqaHDtQpTAH",
}
MODEL = "eleven_v3"


def api_key():
    k = os.environ.get("ELEVENLABS_API_KEY")
    env = root / ".env.local"
    if not k and env.exists():
        for line in env.read_text(encoding="utf-8").splitlines():
            if line.startswith("ELEVENLABS_API_KEY="):
                k = line.split("=", 1)[1].strip()
    if not k:
        sys.exit("Falta ELEVENLABS_API_KEY (variable de entorno o .env.local)")
    return k


def read_lines():
    src = (root / "src/game/lines.ts").read_text(encoding="utf-8")
    pat = re.compile(
        r"(\w+):\s*\{\s*speaker:\s*'(\w+)',\s*text:\s*'((?:[^'\\]|\\.)*)',\s*emotion:\s*'\[([^\]]*)\]',?\s*\}",
        re.S,
    )
    return {m.group(1): (m.group(2), m.group(3), m.group(4)) for m in pat.finditer(src)}


def tts(key, voice, text, dest: pathlib.Path):
    body = json.dumps(
        {
            "text": text,
            "model_id": MODEL,
            # v3: 0.0 creativo · 0.5 natural · 1.0 robusto
            "voice_settings": {"stability": 0.5, "similarity_boost": 0.75},
        }
    ).encode()
    req = urllib.request.Request(
        f"https://api.elevenlabs.io/v1/text-to-speech/{voice}?output_format=mp3_44100_128",
        data=body,
        headers={"xi-api-key": key, "Content-Type": "application/json", "Accept": "audio/mpeg"},
    )
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            dest.write_bytes(r.read())
    except urllib.error.HTTPError as e:
        sys.exit(f"ElevenLabs respondió {e.code}: {e.read().decode(errors='replace')[:400]}")


def process(src: pathlib.Path, dest: pathlib.Path):
    af = (
        "silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.05,"
        "areverse,silenceremove=start_periods=1:start_threshold=-50dB:start_silence=0.05,areverse,"
        "loudnorm=I=-16:TP=-1:LRA=11,apad=pad_dur=0.2"
    )
    subprocess.run(
        ["ffmpeg", "-y", "-loglevel", "error", "-i", str(src), "-af", af, "-ac", "1", "-ar", "44100", "-b:a", "128k", str(dest)],
        check=True,
    )


def main():
    args = sys.argv[1:]
    takes, use = 1, 0
    if "--takes" in args:
        i = args.index("--takes")
        takes = int(args[i + 1])
        del args[i : i + 2]
    if "--use" in args:
        i = args.index("--use")
        use = int(args[i + 1])
        del args[i : i + 2]
    lines = read_lines()
    ids = args or [i for i, (sp, _, _) in lines.items() if sp in VOICES and not (out_dir / f"{i}.mp3").exists()]
    raw_dir.mkdir(parents=True, exist_ok=True)
    if use:
        for i in ids:
            process(raw_dir / f"{i}_{use}.mp3", out_dir / f"{i}.mp3")
            print(f"{i}: toma {use}")
        return
    key = api_key()
    for i in ids:
        sp, text, emo = lines[i]
        if sp not in VOICES:
            print(f"{i}: {sp} no tiene voz asignada, la salteo")
            continue
        # el texto lleva la acotación como etiqueta de v3: "[en voz baja] Otra vez él."
        prompt = f"[{emo}] {text}"
        for n in range(1, takes + 1):
            tts(key, VOICES[sp], prompt, raw_dir / f"{i}_{n}.mp3")
        process(raw_dir / f"{i}_1.mp3", out_dir / f"{i}.mp3")
        print(f"{i}: ok ({takes} toma{'s' if takes > 1 else ''})  {prompt}")


if __name__ == "__main__":
    main()
