"""Arma itch/conurba-profundo-web.zip con el build (index.html en la raíz del zip)."""
import pathlib, zipfile, sys

root = pathlib.Path(__file__).resolve().parent.parent
dist = root / "dist"
out = root / "itch" / "conurba-profundo-web.zip"
if not (dist / "index.html").exists():
    sys.exit("No hay build: corré `npm run build` primero")
out.parent.mkdir(exist_ok=True)
with zipfile.ZipFile(out, "w", zipfile.ZIP_DEFLATED) as z:
    for f in sorted(dist.rglob("*")):
        if f.is_file():
            z.write(f, f.relative_to(dist).as_posix())  # barras "/" (itch las necesita)
print(f"OK -> {out} ({out.stat().st_size // 1024} KB)")
for n in zipfile.ZipFile(out).namelist():
    print("  ", n)
