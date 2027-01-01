"""Ralenti de l'accueil : une goutte d'essence perle au bout d'une gousse, tombe et fait des ondes (Blender, `pip install bpy numpy`).

python render.py <ecran|telephone> <formes.npz> <dossier> <première> <dernière> [échelle] [échantillons] [pas]
Reprend où il s'est arrêté : les images déjà présentes sont sautées.
"""
import os
import sys
import time
import bpy
import numpy as np
from mathutils import Vector

device, shapes, out, first, last = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4]), int(sys.argv[5])
scale = float(sys.argv[6]) if len(sys.argv) > 6 else 1.0
samples = int(sys.argv[7]) if len(sys.argv) > 7 else 160
stride = int(sys.argv[8]) if len(sys.argv) > 8 else 1
data = np.load(shapes, allow_pickle=True)
FORMS, SURFACE = data["formes"], -float(data["sol"])
TAU, POD = 2 * np.pi, 1.55                 # POD : grossissement de la gousse
rng = np.random.default_rng(7)
phone = device == "telephone"


def ease(t, a, b):
    x = np.clip((t - a) / (b - a), 0, 1)
    return x * x * (3 - 2 * x)


def grid_mesh(name, pts, closed=True, caps=False, attrs=None):
    n, m, _ = pts.shape
    i, j = np.meshgrid(np.arange(n - 1), np.arange(m if closed else m - 1), indexing="ij")
    k = (j + 1) % m
    faces = np.stack([i * m + j, i * m + k, (i + 1) * m + k, (i + 1) * m + j], -1).reshape(-1, 4)
    mesh = bpy.data.meshes.new(name)
    mesh.vertices.add(n * m)
    mesh.vertices.foreach_set("co", pts.reshape(-1).astype(np.float32))
    ends = [list(range(m))[::-1], [(n - 1) * m + q for q in range(m)]] if caps else []
    loops = np.concatenate([faces.ravel(), *[np.array(e) for e in ends]]).astype(np.int32)
    sizes = np.concatenate([np.full(len(faces), 4), np.full(len(ends), m)]).astype(np.int32)
    mesh.loops.add(len(loops)); mesh.loops.foreach_set("vertex_index", loops)
    mesh.polygons.add(len(sizes)); mesh.polygons.foreach_set("loop_start", np.concatenate([[0], np.cumsum(sizes)[:-1]]).astype(np.int32))
    for key, values in (attrs or {}).items():
        a = mesh.attributes.new(key, "FLOAT_VECTOR" if values.ndim == 3 else "FLOAT", "POINT")
        a.data.foreach_set("vector" if values.ndim == 3 else "value", values.astype(np.float32).ravel())
    mesh.update(calc_edges=True)
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    return mesh


def add(name, mesh, material):
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    mesh.materials.append(material)
    return obj


def revolve(name, path, turns, axis=None, relief=None):
    """Fait tourner un profil (r, z) autour de l'axe ; `axis` décale l'axe selon z."""
    theta = np.linspace(0, TAU, turns, endpoint=False)
    a, b = path[:, 0], path[:, 1]          # faces tournées vers l'air, sinon le verre est à l'envers
    if (a * np.roll(b, -1) - np.roll(a, -1) * b).sum() < 0:
        path = path[::-1]
    r = np.repeat(path[:, :1], turns, 1)
    if relief:
        r = r + relief(path[:, 1], theta)
    r = np.maximum(r, 1e-4)
    x = r * np.cos(theta) + (axis(path[:, 1])[:, None] if axis else 0)
    return grid_mesh(name, np.stack([x, r * np.sin(theta), np.repeat(path[:, 1:2], turns, 1)], -1), caps=True)


# ---------------------------------------------------------------- la gousse

def _bend():
    """La gousse part de la goutte, monte, se referme en crochet, puis son long corps file vers la droite."""
    s = np.linspace(-0.01, 26, 5000)
    # angle depuis la verticale : presque droit au bout mouillé, puis la boucle, puis le corps qui redescend un peu
    angle = -0.12 - 0.70 * ease(s, 0.1, 1.3) + 2.80 * ease(s, 1.0, 3.5) - 0.34 * ease(s, 3.3, 7.0) + 0.07 * np.sin(s * 0.9) * ease(s, 4, 7)
    h = s[1] - s[0]
    x, z = np.cumsum(np.sin(angle)) * h, np.cumsum(np.cos(angle)) * h
    at = np.searchsorted(s, 0)
    return s, x - x[at], z - z[at]


BEND = _bend()


def spine(s):
    return np.stack([np.interp(s, BEND[0], BEND[1]), 0.05 * np.sin(s * 0.6), np.interp(s, BEND[0], BEND[2])], -1)


def base_radius(s):
    """Une queue fine qui s'évase au bout, comme celle de la gousse du haut, puis le corps qui s'épaissit."""
    return (0.19 + 0.06 * np.exp(-((s - 0.12) / 0.16) ** 2) + 0.21 * ease(s, 0.9, 5.5)) * np.sqrt(np.clip(1 - np.exp(-(s + 0.01) / 0.05), 0, 1)) * (1 + 0.04 * np.sin(s * 1.3) + 0.02 * np.sin(s * 3.1 + 1))


def behind(s):
    """Une seconde gousse derrière, sa propre boucle relevée, qui croise la première."""
    t = np.linspace(-0.01, 26, 5000)
    angle = 3.3 - 3.5 * ease(t, -0.3, 1.5) - 0.34 * ease(t, 1.8, 6) + 0.07 * np.sin(t * 0.9)
    h = t[1] - t[0]
    x, z = np.cumsum(np.cos(angle)) * h, np.cumsum(np.sin(angle)) * h
    return np.stack([3.5 + np.interp(s, t, x), 1.9 + 0.08 * np.sin(s * 0.7), 3.3 + np.interp(s, t, z)], -1)


def behind_radius(s):
    return (0.15 + 0.06 * np.exp(-((s - 0.1) / 0.14) ** 2)) * np.sqrt(np.clip(1 - np.exp(-(s + 0.004) / 0.04), 0, 1)) + 0.19 * ease(s, 0.5, 4.5) + 0.012 * np.sin(s * 1.9)


def pod(spine=spine, base_radius=base_radius):
    s, theta = np.linspace(0, 24, 3600), np.linspace(0, TAU, 560, endpoint=False)
    S, T = np.meshgrid(s, theta, indexing="ij")

    def wander(strength, low, high):
        w = np.zeros_like(S)
        for _ in range(5):
            w += strength * rng.uniform(0.4, 1) * np.sin(S * rng.uniform(low, high) + rng.integers(1, 4) * T + rng.uniform(0, TAU))
        return w
    wrinkle = np.zeros_like(S)
    for k, amp, strength, low, high in ((3, 0.050, 0.35, 0.2, 0.8), (6, 0.060, 0.45, 0.3, 1.1), (10, 0.050, 0.55, 0.4, 1.6), (17, 0.026, 0.7, 0.5, 2.4), (29, 0.012, 0.9, 0.8, 4.0)):
        fade = np.clip(0.55 + wander(0.28, 0.3, 1.4), 0, 1.2)
        ridge = np.abs(np.sin(T * k / 2 + wander(strength, low, high))) if k % 2 == 0 else 0.5 + 0.5 * np.sin(T * k + wander(strength, low, high))
        wrinkle -= amp * fade * (1 - ridge) ** 2.2
    wrinkle += 0.010 * np.clip(wander(0.5, 5, 13), -1, 1)
    r = np.maximum(base_radius(S) + wrinkle * np.clip(S * 0.9, 0.05, 1), 0.004)
    d = spine(s + 1e-3) - spine(s - 1e-3); d /= np.linalg.norm(d, axis=-1, keepdims=True)
    u = np.cross(np.array([0, 1.0, 0]), d); u /= np.linalg.norm(u, axis=-1, keepdims=True)
    v = np.cross(d, u)
    pts = spine(s)[:, None] + r[..., None] * (np.cos(theta)[None, :, None] * u[:, None] + np.sin(theta)[None, :, None] * v[:, None])
    coord = np.stack([np.cos(T) * 2.2, np.sin(T) * 2.2, S * 0.55], -1)
    return grid_mesh("gousse", pts * POD, caps=True, attrs={"peau": coord})


def lean(z):
    """Axe de l'essence sur la gousse : il suit la pointe au-dessus de zéro."""
    s = np.maximum(z, 0) / POD / 0.97
    return spine(s)[:, 0] * POD


WET = 1.9                                  # hauteur de peau mouillée, au plus haut


def coat(path):
    """Prolonge la goutte vers le haut : une pellicule qui s'amincit le long de la peau."""
    z = np.linspace(WET, 0, 260, endpoint=False)
    skin = base_radius(z / POD / 0.97) * POD
    film = skin + 0.012 + 0.05 * np.exp(-z / 0.8)
    film = np.maximum(film, path[0, 0] + (film - path[0, 0]) * ease(z, 0, 1.3))
    full = np.concatenate([np.stack([film, z], -1), path])
    d = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(full, axis=0).T))])
    s = np.linspace(0, d[-1], 900)
    r, zz = np.interp(s, d, full[:, 0]), np.interp(s, d, full[:, 1])
    n = int(0.5 / s[1])
    k = np.exp(-0.5 * (np.arange(-n, n + 1) * s[1] / 0.17) ** 2); k /= k.sum()
    near = np.exp(-(((zz - 0.1) / 0.55) ** 4))
    smooth = lambda a: a * (1 - near) + near * np.convolve(np.pad(a, n, mode="edge"), k, "valid")
    return np.stack([smooth(r), smooth(zz)], -1)


def edge(z, theta):
    """Bord irrégulier : la pellicule passe sous la peau plus ou moins haut selon le côté."""
    top = 1.25 + 0.24 * np.cos(theta + 1.9) + 0.10 * np.sin(2 * theta + 0.7) + 0.05 * np.sin(5 * theta)
    return -0.16 * ease(z[:, None], top[None] - 0.9, top[None])


# ---------------------------------------------------------------- matières et lumière

def material(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    return m, m.node_tree, m.node_tree.nodes["Principled BSDF"]


def pod_material():
    m, nt, p = material("peau")
    n, l = nt.nodes, nt.links
    attr = n.new("ShaderNodeAttribute"); attr.attribute_name = "peau"
    big = n.new("ShaderNodeTexNoise"); big.inputs["Scale"].default_value = 2.4; big.inputs["Detail"].default_value = 9
    fine = n.new("ShaderNodeTexNoise"); fine.inputs["Scale"].default_value = 16; fine.inputs["Detail"].default_value = 8
    for tex in (big, fine):
        l.new(attr.outputs["Vector"], tex.inputs["Vector"])
    ramp = n.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[0].color = 0.32, (0.006, 0.0026, 0.0015, 1)
    ramp.color_ramp.elements[1].position, ramp.color_ramp.elements[1].color = 0.72, (0.050, 0.018, 0.008, 1)
    l.new(big.outputs["Fac"], ramp.inputs["Fac"]); l.new(ramp.outputs["Color"], p.inputs["Base Color"])
    rough = n.new("ShaderNodeMapRange"); rough.inputs["To Min"].default_value = 0.12; rough.inputs["To Max"].default_value = 0.58
    l.new(fine.outputs["Fac"], rough.inputs["Value"]); l.new(rough.outputs["Result"], p.inputs["Roughness"])
    bump = n.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = 0.85; bump.inputs["Distance"].default_value = 0.05
    l.new(fine.outputs["Fac"], bump.inputs["Height"]); l.new(bump.outputs["Normal"], p.inputs["Normal"])
    p.inputs["Specular IOR Level"].default_value = 0.5
    p.inputs["Coat Weight"].default_value = 0.2; p.inputs["Coat Roughness"].default_value = 0.2
    return m


def essence_material(density):
    m, nt, p = material("essence")
    p.inputs["Base Color"].default_value = (1, 1, 1, 1)
    p.inputs["Roughness"].default_value = 0.0
    p.inputs["IOR"].default_value = 1.36
    p.inputs["Transmission Weight"].default_value = 1
    v = nt.nodes.new("ShaderNodeVolumeAbsorption")
    v.inputs["Color"].default_value = (0.985, 0.80, 0.40, 1)
    v.inputs["Density"].default_value = density
    nt.links.new(v.outputs[0], nt.nodes["Material Output"].inputs["Volume"])
    return m


def bokeh():
    """Le décor : un sous-bois brun et miel, déjà flou, que la goutte renverse comme une loupe."""
    w, h = 1600, 1000
    y, x = np.mgrid[0:h, 0:w].astype(np.float32); x = x / h - 0.8; y = y / h      # y vers le haut
    image = np.zeros((h, w, 3), np.float32)
    glow = np.exp(-(((x - 0.01) / 0.24) ** 2 + ((y - 0.42) / 0.17) ** 2))
    image += np.array([0.022, 0.0105, 0.0055]) + glow[..., None] * np.array([0.40, 0.185, 0.075])
    r = np.random.default_rng(11)
    for _ in range(46):
        cx, cy, size = r.normal(0, 0.2), r.normal(0.44, 0.10), r.uniform(0.010, 0.036)
        d = np.hypot(x - cx, y - cy) / size
        disc = 1 / (1 + np.exp((d - 1) * 11)) * (0.80 + 0.20 * np.clip(d, 0, 1) ** 4)
        tone = np.array([[1.0, 0.62, 0.28], [0.95, 0.74, 0.46], [0.75, 0.36, 0.14]][r.integers(3)])
        image += disc[..., None] * tone * r.uniform(0.03, 0.30)
    image *= (0.06 + 0.94 * ease(y, 14 / 45, 0.40))[..., None]     # horizon fondu
    image[y < 13.8 / 45] = 0.004                # sous la surface, rien ne brille
    bm = bpy.data.images.new("decor", w, h, float_buffer=True)
    bm.pixels.foreach_set(np.concatenate([image, np.ones((h, w, 1))], -1).astype(np.float32).ravel())
    bm.pack()
    m = bpy.data.materials.new("decor"); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    tex = nt.nodes.new("ShaderNodeTexImage"); tex.image = bm; tex.extension = "EXTEND"
    emit = nt.nodes.new("ShaderNodeEmission"); emit.inputs["Strength"].default_value = 1.0
    end = nt.nodes.new("ShaderNodeOutputMaterial")
    nt.links.new(tex.outputs["Color"], emit.inputs["Color"]); nt.links.new(emit.outputs[0], end.inputs["Surface"])
    return m


def area(name, loc, target, size, power, color=(1, 0.90, 0.78)):
    lamp = bpy.data.lights.new(name, "AREA")
    lamp.shape, lamp.size, lamp.size_y = "RECTANGLE", size[0], size[1]
    lamp.energy, lamp.color = power, color
    obj = bpy.data.objects.new(name, lamp)
    obj.location = loc
    obj.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(obj)
    return obj


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
c = scene.cycles
c.samples, c.use_adaptive_sampling, c.adaptive_threshold = samples, True, 0.02
c.use_denoising, c.denoiser = True, "OPENIMAGEDENOISE"
c.max_bounces, c.transmission_bounces, c.glossy_bounces, c.diffuse_bounces = 14, 14, 6, 2
c.caustics_reflective = c.caustics_refractive = False
c.seed = 3
prefs = bpy.context.preferences.addons["cycles"].preferences
for kind in ("OPTIX", "CUDA", "HIP", "METAL"):
    try:
        prefs.compute_device_type = kind
    except TypeError:
        continue
    prefs.refresh_devices()
    if any(d.type == kind for d in prefs.devices):
        for d in prefs.devices:
            d.use = d.type == kind
        c.device, c.denoising_use_gpu = "GPU", True
        break
scene.render.use_persistent_data = True
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"
world = bpy.data.worlds.new("w"); scene.world = world; world.use_nodes = True
world.node_tree.nodes["Background"].inputs[0].default_value = (0.30, 0.150, 0.072, 1)
world.node_tree.nodes["Background"].inputs[1].default_value = 1.0

skin = pod_material()
add("gousse", pod(), skin)
add("gousse2", pod(behind, behind_radius), skin)
W, B = 72, 45                            # le décor, loin derrière
wall = np.array([[(x, 26, z) for x in (-W / 2, W / 2)] for z in (SURFACE - 14, SURFACE - 14 + B)], float)
back = add("decor", grid_mesh("decor", wall, closed=False), bokeh())
uv = back.data.uv_layers.new(name="uv")
for loop in back.data.loops:
    q = back.data.vertices[loop.vertex_index].co
    uv.data[loop.index].uv = (q.x / W + 0.5, (q.z - SURFACE + 14) / B)
liquid, bath = essence_material(0.85), essence_material(1.3)

# Fond sombre sous le bain : la lumière n'y entre que par la surface, seuls les bords minces s'allument.
deep = bpy.data.materials.new("fond"); deep.use_nodes = True
deep.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.006, 0.003, 0.0015, 1)
deep.node_tree.nodes["Principled BSDF"].inputs["Specular IOR Level"].default_value = 0
ring = np.linspace(0, TAU, 64, endpoint=False)
add("fond", grid_mesh("fond", np.stack([np.stack([q * np.cos(ring), q * np.sin(ring), np.full(64, SURFACE - z)], -1) for q, z in ((0.01, 3.4), (60, 3.4), (68, 0.4))])), deep)

area("contre", (-14, 11, 11), (0, 0, -2.5), (6.5, 14), 2100, (1, 0.88, 0.74))
area("bande", (21, 2, 4), (0, 0, -1), (4.8, 15), 2500, (1, 0.86, 0.70))
area("face", (-5, -9, 6), (0, 0, -1), (4, 4), 360, (1, 0.94, 0.87)).visible_glossy = False
area("peau", (5, -5, 11), (6, 0, 4), (0.9, 13), 800, (1, 0.84, 0.70))

cam = bpy.data.cameras.new("cam"); camera = bpy.data.objects.new("cam", cam)
scene.collection.objects.link(camera); scene.camera = camera
scene.render.resolution_x, scene.render.resolution_y = (1080, 1920) if phone else (2560, 1440)
scene.render.resolution_percentage = int(100 * scale)
scene.render.image_settings.file_format = "PNG"
dist, pitch = (72, 0.13) if phone else (66, 0.12)
look = -2.9 if phone else -2.5
cam.lens = 85 if phone else 80
cam.clip_end = 300
camera.location = (0, -dist * np.cos(pitch), look + dist * np.sin(pitch))
camera.rotation_euler = (Vector((0, 0, look)) - camera.location).to_track_quat("-Z", "Y").to_euler()
# La goutte tombe dans la moitié haute sur téléphone, à droite du texte sur ordinateur.
cam.shift_x, cam.shift_y = (0.14, -0.18) if phone else (-0.13, 0.083)
cam.dof.use_dof, cam.dof.focus_distance, cam.dof.aperture_fstop = True, dist * np.cos(0), 0.55

# La gouttelette lancée vers le haut par la rupture du filet rejoint l'essence de la pointe dès qu'elle la touche :
# le calcul, lui, la laisse traverser la gousse.
def tiny(shape):
    return shape[:, 0].max() < 0.2


absorbed = next(i for i, (drops, _) in enumerate(FORMS) if any(tiny(d) and d[:, 1].max() > drops[0][:, 1].min() for d in drops[1:]))

os.makedirs(out, exist_ok=True)
for index in range(first, last + 1, stride):
    path = f"{out}/{index:03d}.png"
    if os.path.exists(path):
        continue
    for obj in [o for o in scene.objects if o.name.startswith("essence")]:
        mesh = obj.data
        bpy.data.objects.remove(obj); bpy.data.meshes.remove(mesh)
    drops, pools = FORMS[index]
    drops = [d for k, d in enumerate(drops) if k == 0 or index < absorbed or not tiny(d)]
    for k, shape in enumerate(drops):
        add(f"essence{k}", revolve("goutte", coat(shape), 200, lean, edge) if k == 0 else revolve("goutte", shape, 200), liquid)
    for k, line in enumerate(pools):
        if line[-1, 0] > 5:                # le bain : l'onde, puis l'eau plate jusqu'à l'horizon, et un fond
            far = np.stack([np.geomspace(line[-1, 0] + 0.1, 70, 40), np.zeros(40)], -1)
            line = np.concatenate([line, far, [[70, -7], [1e-4, -7]]])
            line = line + np.array([0, SURFACE])
            add(f"essence_bain{k}", revolve("bain", line, 900), bath)
        else:
            add(f"essence_eclat{k}", revolve("goutte", line + np.array([0, SURFACE]), 200), liquid)
    scene.render.filepath = path
    start = time.time()
    bpy.ops.render.render(write_still=True)
    print("image", index, round(time.time() - start, 1), flush=True)
