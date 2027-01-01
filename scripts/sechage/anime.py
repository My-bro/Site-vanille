"""Séchage photoréaliste animé : les gousses brunissent presque ensemble, du vert au noir, en maigrissant.

    python anime.py <dossier> [960x540] [échantillons] [images, ex. 0,1,2] [nombre total d'images]

Une unité vaut un centimètre. À chaque image, toutes les gousses sont reposées dans le même ordre, donc sans se traverser.
Références regardées : photos de séchage et d'étuvage de sambavanilla.com.
"""
import os, sys, math
import bpy
import numpy as np
from mathutils import Vector
OUT, SIZE, SPP = os.path.abspath(sys.argv[1]), sys.argv[2] if len(sys.argv) > 2 else "960x540", int(sys.argv[3]) if len(sys.argv) > 3 else 64
TOTAL = int(sys.argv[5]) if len(sys.argv) > 5 else 20
FRAMES = [int(v) for v in sys.argv[4].split(",")] if len(sys.argv) > 4 and sys.argv[4] != "tout" else range(TOTAL)
os.makedirs(OUT, exist_ok=True)
RX, RY = map(int, SIZE.split("x"))
here = os.path.dirname(os.path.abspath(__file__))
base = next(p for p in (here + "/render.py", here + "/../final/sechage.py") if os.path.exists(p))
src = open(base, encoding="utf8").read()
src = src[src.index("TAU = 2 * np.pi"):src.index("DAY = 19.")].replace("os.makedirs(OUT, exist_ok=True)", "").replace("NS, NT = 760, 224", "NS, NT = 620, 168")
exec(compile(src, base, "exec"))
rng = np.random.default_rng(23)


def smooth_noise(x, y, freq, octaves, seed):
    """Bruit doux en cosinus, pour les plis du tissu."""
    r, out = np.random.default_rng(seed), np.zeros(np.broadcast(x, y).shape)
    for o in range(octaves):
        for _ in range(7):
            a, k = r.uniform(0, TAU), freq * 2 ** o * r.uniform(.6, 1.4)
            out += np.sin((x * np.cos(a) + y * np.sin(a)) * k + r.uniform(0, TAU)) / 7 / 1.9 ** o
    return out


# ---------------------------------------------------------------- matières

def pod_photo():
    g = Nodes("gousse photo")
    peau, sec, creux, own = g.attr("peau", "Vector"), g.attr("sec"), g.attr("creux"), g.attr("ton")
    big = g.noise(peau, 1.3, 5, (1, 1, .35)); spots = g.noise(peau, 5, 9, (1, 1, .5)); fibre = g.noise(peau, 10, 9, (1, 1, .07)); fine = g.noise(peau, 95, 8, (1, 1, .30))
    shift = g.math("MULTIPLY", g.math("ADD", g.math("MULTIPLY", g.math("SUBTRACT", spots, .5), .62), g.math("ADD", g.math("MULTIPLY", g.math("SUBTRACT", fibre, .5), .40), g.math("MULTIPLY", g.math("SUBTRACT", big, .5), .45))), g.range(sec, 0, .2, .30, 1))
    age = g.math("ADD", g.math("ADD", sec, shift), own, True)
    colour = g.ramp(age, [(0, "36480f"), (.07, "4a5717"), (.16, "656821"), (.27, "7c6a28"), (.38, "67461c"), (.52, "55290f"), (.72, "32170c"), (1, "150905")])
    scab = g.math("MULTIPLY", g.range(g.noise(peau, 15, 5, (1, 1, .8)), .63, .69, 0, .75), g.range(sec, 0, .8, .8, .25))
    colour = g.new("MixRGB", {"Fac": scab, "Color1": colour, "Color2": (*srgb("3e2a17"), 1)}).outputs[0]
    young = g.range(sec, 0, .35, 1, 0)
    pale = g.math("MULTIPLY", g.range(g.noise(peau, 30, 4, (1, 1, .55)), .56, .70, 0, .42), young)
    colour = g.new("MixRGB", {"Fac": pale, "Color1": colour, "Color2": (*srgb("8a9148"), 1)}).outputs[0]
    veil = g.math("MULTIPLY", g.range(g.noise(peau, 3, 6, (1, 1, .10)), .48, .68, 0, .55), young)
    colour = g.new("MixRGB", {"Fac": veil, "Color1": colour, "Color2": (*srgb("2c3b10"), 1)}).outputs[0]
    # Poussière et fibres séchées : claires, surtout sur les crêtes.
    dust = g.math("MULTIPLY", g.range(g.noise(peau, 20, 9, (1, 1, .5)), .60, .84, 0, .12), g.range(creux, 0, .6, 1, .35))
    colour = g.new("MixRGB", {"Fac": dust, "Color1": colour, "Color2": (*srgb("93785a"), 1)}).outputs[0]
    hsv = g.new("HueSaturation", {"Color": colour, "Value": g.math("MULTIPLY", g.range(creux, 0, 1, 1.05, .5), g.range(fibre, .3, .7, .78, 1.2)), "Hue": g.math("ADD", g.range(big, .3, .7, .488, .512), g.math("MULTIPLY", own, -.22)), "Saturation": g.range(spots, .3, .7, .8, 1.08)})
    h = g.math("ADD", g.math("MULTIPLY", fibre, 1.0), g.math("ADD", g.math("MULTIPLY", fine, .45), g.math("MULTIPLY", spots, .35)))
    bump = g.new("Bump", {"Height": h, "Distance": .05, "Strength": g.range(sec, .05, .8, .22, .85)})
    rough = g.math("ADD", g.range(sec, .1, .9, .42, .36), g.math("ADD", g.math("MULTIPLY", g.math("SUBTRACT", spots, .5), .7), g.math("MULTIPLY", dust, 1.1)))
    g.plug(g.bsdf, {"Base Color": hsv.outputs["Color"], "Normal": bump.outputs["Normal"], "Roughness": g.math("MAXIMUM", rough, .30), "IOR": 1.45, "Coat Weight": g.math("MULTIPLY", g.range(sec, .25, .8, .06, .62), g.range(big, .35, .65, .45, 1)), "Coat Roughness": g.range(spots, .3, .7, .13, .27), "Coat IOR": 1.40, "Coat Tint": (1, .88, .74, 1), "Specular Tint": (1, .88, .76, 1), "Specular IOR Level": g.range(sec, .2, 1, .40, .09),
                    "Subsurface Weight": g.range(sec, 0, .6, .30, .03), "Subsurface Radius": (.9, 1.0, .25), "Subsurface Scale": .12})
    return g.mat


def wool():
    g = Nodes("laine")
    brin, ton = g.attr("brin", "Vector"), g.attr("ton")
    fibre = g.noise(brin, 1, 7, (3.5, 34, 1)); stain = g.noise(brin, .35, 6, (1, 1, 1)); fine = g.noise(brin, 30, 5)
    tint = g.math("ADD", g.math("MULTIPLY", ton, .55), g.math("ADD", g.math("MULTIPLY", stain, .35), g.math("MULTIPLY", g.math("SUBTRACT", fibre, .5), .5)))
    colour = g.ramp(tint, [(.12, "3a2f27"), (.45, "625242"), (.8, "8c7962")])
    bump = g.new("Bump", {"Height": g.math("ADD", fibre, fine), "Distance": .02, "Strength": .8})
    g.plug(g.bsdf, {"Base Color": colour, "Normal": bump.outputs["Normal"], "Roughness": .95, "Specular IOR Level": .15, "Sheen Weight": .25, "Sheen Roughness": .5, "Sheen Tint": (.8, .66, .5, 1)})
    return g.mat


# ---------------------------------------------------------------- la couverture

HALF, NB = 19., 1700
def folds(x, y):
    f = .34 * smooth_noise(x, y, .16, 2, 4) + .05 * smooth_noise(x, y, 1.1, 2, 5)
    line = y * .94 + x * .28 - 6.2 + .8 * np.sin(x * .22)   # un pli franc au fond
    return f + 1.15 * np.exp(-(line / .95) ** 2)

ax = np.linspace(-HALF, HALF, NB); X, Y = np.meshgrid(ax, ax, indexing="ij")
Z = folds(X, Y); yarn = .17
wx, wy = X + .05 * smooth_noise(X, Y, .5, 2, 8), Y + .05 * smooth_noise(X, Y, .5, 2, 9)
ix, iy = np.floor(wx / yarn).astype(int), np.floor(wy / yarn).astype(int)
fx, fy = (wx / yarn) % 1 - .5, (wy / yarn) % 1 - .5
over = ((ix + iy) % 4) < 2   # sergé : deux dessus, deux dessous
prof = np.where(over, np.sqrt(np.clip(1 - (fx * 1.9) ** 2, 0, 1)), np.sqrt(np.clip(1 - (fy * 1.9) ** 2, 0, 1)))
table = np.random.default_rng(3).normal(.5, .17, 4096)
me = grid_mesh("couverture", NB, NB); set_points(me, np.stack([X, Y, Z + .052 * prof - .04 + .012 * np.where(over, table[ix % 4096], table[iy % 4096 - 7])], -1))
set_attr(me, "ton", np.clip(np.where(over, table[ix % 4096], table[(iy + 900) % 4096] - .12), 0, 1)[..., None])
set_attr(me, "brin", np.stack([np.where(over, wy, wx), np.where(over, wx, wy), over * 31.], -1))
cloth = wool(); me.materials.append(cloth); link("couverture", me)
# Le duvet : des dizaines de milliers de fibres courtes, c'est lui qui fait la laine.
count, k = 150000, 5
px, py = rng.uniform(-HALF, HALF, (2, count)); a = rng.uniform(0, TAU, count); size = rng.lognormal(-1.55, .5, count).clip(.06, .9); bend = rng.normal(0, 1.5, count); up = rng.uniform(.15, .75, count)
pts = np.zeros((count, k, 3)); p = np.stack([px, py], -1)
for q in range(k):
    u = q / (k - 1); ang = a + bend * u; pts[:, q, :2] = p; p = p + np.stack([np.cos(ang), np.sin(ang)], -1) * (size / (k - 1))[:, None]
    pts[:, q, 2] = .0 + size * up * np.sin(np.pi * u * .75)
pts[..., 2] += folds(px, py)[:, None]
hair = bpy.data.hair_curves.new("duvet"); hair.add_curves([k] * count)
hair.attributes["position"].data.foreach_set("vector", pts.astype(np.float32).ravel())
rad = hair.attributes.get("radius") or hair.attributes.new("radius", "FLOAT", "POINT"); rad.data.foreach_set("value", np.tile(np.linspace(.0045, .0015, k), count).astype(np.float32))
hair.materials.append(plain("duvet", "8a745a", .8)); link("duvet", hair)

# ---------------------------------------------------------------- les gousses, posées l'une après l'autre

CELL = .06; NG = int(2 * HALF / CELL); gx = np.linspace(-HALF, HALF, NG)
bare = folds(*np.meshgrid(gx, gx, indexing="ij")) + .02; ground = bare.copy()
skin = pod_photo()

def settle(pod, t, cx, cy, ton):
    """Pose la gousse sur ce qui est déjà là : elle épouse les bosses en restant souple."""
    sec = np.clip(t * 1.5 - .5 * pod.late, 0, 1); p = float(ss(.08, 1, t)); wet = np.clip(ss(.15, .95, sec), 0, 1)
    r0 = pod.radius()[:, None]; deep = np.clip(r0 / pod.girth, 0, 1) ** .8
    r = np.maximum(r0 * mix(1, .74 + pod.lumps, wet) + deep * (pod.fold * mix(.06, 1.0, wet) + pod.plump * (1 - wet)), r0 * .12)
    x, y, a = pod.axis(p); x, y = x + cx, y + cy
    c, q = np.cos(pod.th)[None], np.sin(pod.th)[None]; side = r * c * mix(1, 1.08, p); dz = r * q * mix(.96, .76, p)
    vx, vy = x[:, None] - np.sin(a)[:, None] * side, y[:, None] + np.cos(a)[:, None] * side
    i, j = np.clip(((vx + HALF) / CELL).astype(int), 0, NG - 1), np.clip(((vy + HALF) / CELL).astype(int), 0, NG - 1)
    low = q < -.1; need = np.where(low, ground[i, j] - dz, -9).max(1)
    w = 46; roof = np.lib.stride_tricks.sliding_window_view(np.pad(need, w, mode="edge"), 2 * w + 1).max(1)
    w2 = 120; ker = np.hanning(2 * w2 + 1); z = np.convolve(np.pad(roof, w2, mode="edge"), ker / ker.sum(), "valid") - .05
    vz = z[:, None] + dz
    np.maximum.at(ground, (i.ravel(), j.ravel()), vz.ravel())
    set_points(pod.mesh, np.stack([vx, vy, vz], -1)); set_attr(pod.mesh, "sec", sec[..., None]); set_attr(pod.mesh, "creux", (pod.cavity * wet)[..., None])
    set_attr(pod.mesh, "ton", np.full((NS, NT, 1), ton))

spots_, heap = [], []
for i in range(84):
    r = np.random.default_rng(500 + i); pod = Pod(r, skin, i % 9)
    L = r.normal(15.2, 1.9); L = float(np.clip(L, 10.5, 19)); pod.s = pod.s * L / pod.length; pod.length = L
    pod.girth = float(np.clip(r.normal(.385, .05), .28, .50)); pod.heading = math.radians(r.normal(-27, 6) if r.random() > .07 else r.uniform(-60, 10)); pod.curve = r.normal(0, .011)
    pod.curl = r.choice([-1, 1], p=[.2, .8]) * (r.uniform(.2, 1.0) if r.random() > .22 else r.uniform(1.3, 2.6))
    pod.sway = [(r.uniform(.2, .8), r.uniform(0, TAU), r.normal(0, .020)) for _ in range(3)]
    best, far = None, -1   # étalement : on garde le plus isolé de quelques essais
    for _ in range(9):
        c = r.uniform((-17, -11), (17, 11)); d = min([abs((c[0] - s[0]) * .92 + (c[1] - s[1]) * .38) + .25 * abs(c[1] - s[1]) for s in spots_] or [9])
        if d > far: best, far = c, d
    spots_.append(best); heap.append((pod, best, r.uniform(0, .11), r.normal(0, .035)))

def pose_all(f):
    """Toutes les gousses au même âge à peu de chose près : un lot sèche ensemble."""
    global ground
    ground = bare.copy(); u = f / (TOTAL - 1)
    for pod, place, late, ton in heap:
        settle(pod, float(np.clip((u * 1.07 - late) / 1.0, 0, 1)), *place, ton)

# Miettes, brins de tige et éclats de feuille sèche.
crumbs = bpy.data.curves.new("brindilles", "CURVE"); crumbs.dimensions, crumbs.bevel_depth, crumbs.bevel_resolution = "3D", .022, 1
for _ in range(150):
    x, y = rng.uniform(-15, 15, 2); a, n, L = rng.uniform(0, TAU), 5, rng.lognormal(-1.3, .6); z = bare[int((x + HALF) / CELL), int((y + HALF) / CELL)]
    sp = crumbs.splines.new("POLY"); sp.points.add(n - 1)
    for q, pt in enumerate(sp.points): pt.co = (x + math.cos(a + .25 * q) * L * q / n, y + math.sin(a + .25 * q) * L * q / n, z + .02, 1); pt.radius = rng.uniform(.3, 1.1)
crumbs.materials.append(plain("brindille", "6e5234", .85)); link("brindilles", crumbs)

# ---------------------------------------------------------------- soleil, ciel et appareil photo

az, el = math.radians(118), math.radians(36)
d = Vector((math.cos(az) * math.cos(el), math.sin(az) * math.cos(el), math.sin(el)))
sun = bpy.data.lights.new("soleil", "SUN"); sun.energy, sun.angle, sun.color = 4.6, math.radians(.6), (1, .90, .76); so = link("soleil", sun); so.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler()
world = bpy.data.worlds.new("ciel"); scene.world = world; world.use_nodes = True; nt = world.node_tree
sky = nt.nodes.new("ShaderNodeTexSky"); kinds = [e.identifier for e in sky.bl_rna.properties["sky_type"].enum_items]; print("ciels", kinds)
sky.sky_type = next(k for k in ("MULTIPLE_SCATTERING", "NISHITA", "SINGLE_SCATTERING") if k in kinds); sky.sun_disc = False; sky.sun_elevation, sky.sun_rotation = el, math.pi / 2 - az
warm = nt.nodes.new("ShaderNodeHueSaturation"); warm.inputs["Saturation"].default_value = .22; nt.links.new(sky.outputs[0], warm.inputs["Color"])
# Balance des blancs réglée à l'ombre claire : le ciel voilé ne bleuit plus les gousses.
tint = nt.nodes.new("ShaderNodeVectorMath"); tint.operation = "MULTIPLY"; nt.links.new(warm.outputs[0], tint.inputs[0]); tint.inputs[1].default_value = (1.16, 1.0, .80)
nt.links.new(tint.outputs[0], nt.nodes["Background"].inputs[0]); nt.nodes["Background"].inputs[1].default_value = float(os.environ.get("CIEL", .085))
cam = bpy.data.cameras.new("appareil"); co = link("appareil", cam); scene.camera = co; cam.lens, cam.sensor_width = 85, 36
wide = RX > RY; tgt = Vector((0, .2 if wide else -1.2, .5)); dist = 58 if wide else 43; pitch = math.radians(39 if wide else 53)
co.location = tgt + Vector((-.20, -1, 0)).normalized() * dist * math.cos(pitch) + Vector((0, 0, dist * math.sin(pitch))); co.rotation_euler = (tgt - co.location).to_track_quat("-Z", "Y").to_euler(); co.rotation_euler.rotate_axis("Z", math.radians(-2.5))
# Les distances sont en centimètres : f/8 réel s'écrit 8 / 100.
cam.dof.use_dof, cam.dof.focus_distance, cam.dof.aperture_fstop, cam.dof.aperture_blades = True, dist - .6, 8 / 100, 9

scene.render.engine = "CYCLES"; prefs = bpy.context.preferences.addons["cycles"].preferences; prefs.compute_device_type = "OPTIX"; prefs.refresh_devices()
for dev in prefs.devices: dev.use = dev.type == "OPTIX"
c = scene.cycles; c.device, c.samples, c.use_adaptive_sampling, c.adaptive_threshold = "GPU", SPP, True, .008
c.use_denoising, c.denoiser, c.denoising_use_gpu, c.denoising_prefilter = True, "OPENIMAGEDENOISE", True, "ACCURATE"; c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.sample_clamp_indirect = 10, 5, 4, 8
scene.render.resolution_x, scene.render.resolution_y = RX, RY; scene.view_settings.view_transform = "AgX"; scene.view_settings.look = "AgX - Medium High Contrast"; scene.view_settings.exposure = float(os.environ.get("EXPO", 1.75))
scene.render.image_settings.file_format = "PNG"; scene.render.image_settings.color_depth = "16"; scene.render.use_persistent_data = True
import time
for f in FRAMES:
    if os.path.exists(f"{OUT}/{f:03d}.png"): continue   # reprise après un arrêt
    t0 = time.time(); pose_all(f); t1 = time.time()
    az = math.radians(mix(108, 128, f / (TOTAL - 1))); d = Vector((math.cos(az) * math.cos(el), math.sin(az) * math.cos(el), math.sin(el)))
    so.rotation_euler = (-d).to_track_quat("-Z", "Y").to_euler(); sky.sun_rotation = math.pi / 2 - az
    scene.render.filepath = f"{OUT}/{f:03d}.png"; bpy.ops.render.render(write_still=True); print("image", f, "pose", round(t1 - t0, 1), "calcul", round(time.time() - t1, 1), flush=True)
