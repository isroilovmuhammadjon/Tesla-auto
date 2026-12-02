# Malibu from a detailed textured model (the user's Malibu-Blue.blend) -> www/models/malibu-hq.glb
#   Blender -b <Malibu-Blue.blend> --python scripts/cars/import_malibu_hq.py -- <repo>/www/models/malibu-hq.glb
# What it does:
#  - keeps only the car (drops the garage, lights, camera), bakes transforms
#  - turns it so the nose points along Blender +Y (the game's -z), right side along +X, wheels on z = 0
#  - removes the maker's badges on the nose and the boot lid (no brand marks in game assets)
#  - cuts the front-left wheel out as its own mesh (centred on its axle, the game spins and steers it; the
#    other three come from copies) and deletes the other three from the body
#  - splits head- and tail-lamp faces into their own materials so the game can light them (brake lights)
#  - decimates to a game budget and exports GLB with 1024 px JPEG textures
import bpy, bmesh, sys, math, mathutils
out = sys.argv[sys.argv.index('--') + 1] if '--' in sys.argv else '/tmp/malibu-hq.glb'

for o in list(bpy.data.objects):
    if not (o.type == 'MESH' and o.name.endswith('_BD')): bpy.data.objects.remove(o)
for o in bpy.data.objects:
    mw = o.matrix_world.copy(); o.parent = None; o.matrix_world = mw
rot = mathutils.Matrix.Rotation(-math.pi / 2, 4, 'Z')        # nose -X -> +Y
for o in bpy.data.objects:
    o.data.transform(rot @ o.matrix_world); o.matrix_world = mathutils.Matrix.Identity(4)

# wheel centres measured on the model (tyre contact patches): front x=-1.477, rear x=+1.319 before the turn
FRONT_Y, REAR_Y, R, ZC = 1.477, -1.319, 0.331, 0.331
TRACK = 0.0   # set from the cut wheel below

def sampler(img):
    W, H = img.size; px = img.pixels[:]
    def f(u, v):
        x = min(W - 1, max(0, int((u % 1) * W))); y = min(H - 1, max(0, int((v % 1) * H))); i = (y * W + x) * 4
        return px[i:i + 4]
    return f

def face_uv(bm, f, uvl):
    us = [l[uvl].uv for l in f.loops]; return sum(u[0] for u in us) / len(us), sum(u[1] for u in us) / len(us)

# badges and name script: small separate pieces inside these boxes (after the turn: +Y nose, +X right)
BADGES = [  # (xmin, xmax, ymin, ymax, zmin, zmax), all |x| boxes mirrored
    (0.0, 0.10, 2.40, 2.45, 0.55, 0.66),       # nose emblem
    (0.0, 0.10, -2.345, -2.32, 0.94, 1.03),    # boot-lid emblem
    (0.30, 0.57, -2.30, -2.22, 0.975, 1.005),  # name script on the boot lid (letters 2 cm high)
    (0.905, 0.93, 0.65, 0.93, 0.61, 0.65),     # name scripts on the front wings
]
def strip_badges(o):
    bm = bmesh.new(); bm.from_mesh(o.data); bm.faces.ensure_lookup_table(); seen = set(); dead = []
    for f in bm.faces:
        if f.index in seen: continue
        st = [f]; comp = []; seen.add(f.index)
        while st:
            g = st.pop(); comp.append(g)
            for e in g.edges:
                for h in e.link_faces:
                    if h.index not in seen: seen.add(h.index); st.append(h)
        vs = [v.co for g in comp for v in g.verts]
        mn = [min(v[i] for v in vs) for i in range(3)]; mx = [max(v[i] for v in vs) for i in range(3)]
        if max(mx[i] - mn[i] for i in range(3)) > 0.2: continue
        c = [(mn[i] + mx[i]) / 2 for i in range(3)]
        if any(b[0] <= abs(c[0]) <= b[1] and b[2] <= c[1] <= b[3] and b[4] <= c[2] <= b[5] for b in BADGES): dead += comp
    bmesh.ops.delete(bm, geom=dead, context='FACES'); bm.to_mesh(o.data); bm.free()
    print('badge faces removed from', o.name, len(dead))
for n in ('Index_0_1_BD', 'Index_0_2_BD', 'Index_0_2_SS_BD'): strip_badges(bpy.data.objects[n])

body = bpy.data.objects['Index_0_1_BD']
s2 = sampler(bpy.data.images['Image_2'])
bm = bmesh.new(); bm.from_mesh(body.data); uvl = bm.loops.layers.uv.active
kill, wheel = [], []
for f in bm.faces:
    c = f.calc_center_median()
    u, v = face_uv(bm, f, uvl); col = s2(u, v)
    if abs(c.y) > 2.2 and col[0] > 0.45 and col[1] < 0.4 and col[2] < 0.15: kill.append(f); continue   # badges
    for wy in (FRONT_Y, REAR_Y):
        if all(abs(p.co.x) > 0.55 and math.hypot(p.co.y - wy, p.co.z - ZC) < R + 0.012 for p in f.verts):
            (wheel if (wy == FRONT_Y and c.x < 0) else kill).append(f); break
print('badge+other wheels removed', len(kill), 'wheel faces', len(wheel))
# the front-left wheel into its own object
xs = [p.co.x for f in wheel for p in f.verts]; TRACK = -(min(xs) + max(xs)) / 2
print('WHEEL track', -TRACK, 'width', max(xs) - min(xs))
wbm = bmesh.new(); wuv = wbm.loops.layers.uv.new('UVMap'); vmap = {}
for f in wheel:
    vs = []
    for p in f.verts:
        if p not in vmap: vmap[p] = wbm.verts.new((p.co.x + TRACK, p.co.y - FRONT_Y, p.co.z - ZC))
        vs.append(vmap[p])
    try:
        nf = wbm.faces.new(vs); nf.material_index = f.material_index
        for l, ol in zip(nf.loops, f.loops): l[wuv].uv = ol[uvl].uv
    except ValueError: pass
bmesh.ops.delete(bm, geom=list(set(kill + wheel)), context='FACES')
bm.to_mesh(body.data); bm.free()
wme = bpy.data.meshes.new('wheel'); wbm.to_mesh(wme); wbm.free()
wme.materials.append(body.data.materials[0])
wobj = bpy.data.objects.new('wheel', wme); bpy.context.scene.collection.objects.link(wobj)

# lamps: faces of the lamp atlas on the nose / tail get their own copies of the material
lamp = bpy.data.objects['Index_0_2_BD']; s5 = sampler(bpy.data.images['Image_5'])
base = lamp.data.materials[0]
head = base.copy(); head.name = 'head'; tail = base.copy(); tail.name = 'tail'
lamp.data.materials.append(head); lamp.data.materials.append(tail)
for f in lamp.data.polygons:
    c = f.center
    uvs = [lamp.data.uv_layers.active.data[l].uv for l in f.loop_indices]; col = s5(sum(u[0] for u in uvs) / len(uvs), sum(u[1] for u in uvs) / len(uvs))
    if c.y < -1.9 and col[0] > 0.45 and col[1] < 0.2: f.material_index = 2
    elif c.y > 1.75 and 0.55 < c.z < 0.82: f.material_index = 1
# names the game looks for
body.name = 'body'; lamp.name = 'lamps'; bpy.data.objects['Index_0_2_SS_BD'].name = 'lamps2'; bpy.data.objects['Paint_Color_BD'].name = 'paint'
bpy.data.materials['Paint_Color'].name = 'paint'

for o, ratio in ((body, 0.22), (wobj, 0.35), (bpy.data.objects['paint'], 0.75), (lamp, 0.6), (bpy.data.objects['lamps2'], 0.6)):
    m = o.modifiers.new('dec', 'DECIMATE'); m.ratio = ratio; m.use_collapse_triangulate = True
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier='dec')
tot = 0
for o in bpy.data.objects:
    me = o.data; me.calc_loop_triangles(); tot += len(me.loop_triangles); print('tris', o.name, len(me.loop_triangles))
print('TOTAL', tot)
for im in bpy.data.images:
    if im.size[0] > 1024: im.scale(1024, 1024)
bpy.ops.export_scene.gltf(filepath=out, export_format='GLB', export_image_format='JPEG', export_jpeg_quality=82,
                          export_apply=True, export_yup=True, export_texcoords=True, export_normals=True,
                          export_materials='EXPORT', export_cameras=False, export_lights=False, export_animations=False)
print('WROTE', out)
