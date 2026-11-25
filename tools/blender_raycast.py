"""
Tira rayos desde una cámara a píxeles de la imagen y dice qué toca (para ubicar cosas del modelo).

  blender -b -P tools/blender_raycast.py -- <modelo.glb> "x,y,z" "tx,ty,tz" lente ancho alto "nombre=px,py;nombre2=px,py"
"""
import bpy, sys, math
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:]
src = argv[0]
pos = Vector(map(float, argv[1].split(",")))
tgt = Vector(map(float, argv[2].split(",")))
lens = float(argv[3]); W = int(argv[4]); H = int(argv[5])
pts = [p.split("=") for p in argv[6].split(";")]

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)
dg = bpy.context.evaluated_depsgraph_get()
rot = (tgt - pos).to_track_quat("-Z", "Y")
sensor = 36.0
half_w = math.atan(sensor / 2 / lens)
for name, px in pts:
    x, y = map(float, px.split(","))
    nx = (x / W) * 2 - 1
    ny = 1 - (y / H) * 2
    dx = math.tan(half_w) * nx
    dy = math.tan(half_w) * ny * (H / W)
    d = (rot @ Vector((dx, dy, -1))).normalized()
    hit, loc, nrm, idx, obj, _ = bpy.context.scene.ray_cast(dg, pos, d)
    if hit:
        print(f"HIT {name}: blender=({loc.x:.3f},{loc.y:.3f},{loc.z:.3f}) three=({loc.x:.3f},{loc.z:.3f},{-loc.y:.3f}) normal_three=({nrm.x:.2f},{nrm.z:.2f},{-nrm.y:.2f}) obj={obj.name}")
    else:
        print(f"MISS {name}")
