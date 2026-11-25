"""
Inspecciona un GLB en Blender (modo consola) y renderiza vistas previas.

  blender -b -P tools/blender_inspect.py -- <modelo.glb> <carpeta_salida> [vistas]

vistas: lista separada por comas de nombre=x,y,z:tx,ty,tz:lente (coordenadas de Blender, Z arriba)
Si no se pasan vistas, hace 4 automáticas alrededor del modelo.
"""
import bpy, sys, os, math
from mathutils import Vector

argv = sys.argv[sys.argv.index("--") + 1:]
src, out = argv[0], argv[1]
views_arg = argv[2] if len(argv) > 2 else ""
os.makedirs(out, exist_ok=True)

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=src)

meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
mn = Vector((1e9, 1e9, 1e9))
mx = Vector((-1e9, -1e9, -1e9))
for o in meshes:
    for c in o.bound_box:
        w = o.matrix_world @ Vector(c)
        mn = Vector(map(min, mn, w))
        mx = Vector(map(max, mx, w))
print(f"BBOX min={tuple(round(v,3) for v in mn)} max={tuple(round(v,3) for v in mx)} size={tuple(round(v,3) for v in (mx-mn))}")
for o in meshes:
    bb = [o.matrix_world @ Vector(c) for c in o.bound_box]
    lo = Vector(map(min, *bb)); hi = Vector(map(max, *bb))
    mats = ",".join(s.material.name for s in o.material_slots if s.material)
    print(f"MESH {o.name:40s} verts={len(o.data.vertices):7d} min={tuple(round(v,2) for v in lo)} max={tuple(round(v,2) for v in hi)} mats={mats}")

scene = bpy.context.scene
scene.render.engine = "BLENDER_WORKBENCH"
scene.display.shading.light = "STUDIO"
scene.display.shading.color_type = "TEXTURE"
scene.render.resolution_x = 960
scene.render.resolution_y = 600
scene.render.film_transparent = False
world = bpy.data.worlds.new("w")
scene.world = world

cam_data = bpy.data.cameras.new("cam")
cam = bpy.data.objects.new("cam", cam_data)
scene.collection.objects.link(cam)
scene.camera = cam

center = (mn + mx) / 2
size = (mx - mn).length
views = []
if views_arg:
    for v in views_arg.split(";"):
        name, rest = v.split("=")
        p, t, lens = rest.split(":")
        views.append((name, Vector(map(float, p.split(","))), Vector(map(float, t.split(","))), float(lens)))
else:
    for i, ang in enumerate([30, 120, 210, 300]):
        a = math.radians(ang)
        p = center + Vector((math.cos(a) * size, math.sin(a) * size, size * 0.35))
        views.append((f"auto{i}", p, center, 50))

for name, p, t, lens in views:
    cam.location = p
    d = t - p
    cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    cam_data.lens = lens
    cam_data.clip_start = 0.01
    scene.render.filepath = os.path.join(out, name + ".png")
    bpy.ops.render.render(write_still=True)
print("DONE")
