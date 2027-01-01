"""Séquence de l'accueil : l'essence coule d'une gousse, image par image (Blender, `pip install bpy numpy`).

python render.py <ecran|telephone> <dossier> <première> <dernière> <total> [échelle] [échantillons]
"""
import os
import sys
import time
import bpy
import numpy as np
from mathutils import Vector

device, out, first, last, total = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5])
scale = float(sys.argv[6]) if len(sys.argv) > 6 else 1.0
samples = int(sys.argv[7]) if len(sys.argv) > 7 else 48
TAU = 2 * np.pi
FLOOR = -11.0
rng = np.random.default_rng(7)


def ease(t, a, b):
    x = np.clip((t - a) / (b - a), 0, 1)
    return x * x * (3 - 2 * x)


def lerp(a, b, x):
    return a + (b - a) * x


def grid_mesh(name, pts, closed=True, caps=False, attrs=None):
    """pts : (n, m, 3), m fait le tour."""
    n, m, _ = pts.shape
    i, j = np.meshgrid(np.arange(n - 1), np.arange(m if closed else m - 1), indexing="ij")
    k = (j + 1) % m
    faces = np.stack([i * m + j, i * m + k, (i + 1) * m + k, (i + 1) * m + j], -1).reshape(-1, 4)
    verts = pts.reshape(-1, 3)
    faces = faces.tolist()
    if caps:
        faces += [list(range(m))[::-1], [(n - 1) * m + q for q in range(m)]]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(verts.tolist(), [], faces)
    for key, data in (attrs or {}).items():
        a = mesh.attributes.new(key, "FLOAT_VECTOR" if data.ndim == 3 else "FLOAT", "POINT")
        a.data.foreach_set("vector" if data.ndim == 3 else "value", data.astype(np.float32).ravel())
    mesh.polygons.foreach_set("use_smooth", [True] * len(mesh.polygons))
    mesh.update()
    return mesh


def add(name, mesh, material):
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(obj)
    mesh.materials.append(material)
    return obj


# ---------------------------------------------------------------- la gousse

def spine(s):
    """Axe de la gousse : la pointe en (0,0,0), le reste part vers le haut et la droite."""
    x = 0.04 * s + 0.055 * s**2 - 0.0012 * s**3 + 0.06 * np.sin(s * 0.9)
    z = s * 0.97 - 0.008 * s**2
    y = 0.05 * np.sin(s * 0.6)
    return np.stack([x, y, z], -1)


def frame(s):
    d = spine(s + 1e-3) - spine(s - 1e-3)
    d /= np.linalg.norm(d, axis=-1, keepdims=True)
    side = np.cross(np.array([0, 1.0, 0]), d)
    side /= np.linalg.norm(side, axis=-1, keepdims=True)
    return side, np.cross(d, side)


def base_radius(s):
    return lerp(0.30, 0.50, ease(s, 0, 4.5)) * np.sqrt(np.clip(1 - np.exp(-(s + 0.02) / 0.55), 0, 1)) * (1 + 0.05 * np.sin(s * 1.3) + 0.03 * np.sin(s * 3.1 + 1))


SLIT = -np.pi / 2 - 0.35  # face à la caméra, un peu à gauche


def around(a, b):
    return (a - b + np.pi) % TAU - np.pi


def tube(s, theta, r):
    c, (u, v) = spine(s), frame(s)
    return c[:, None] + r[..., None] * (np.cos(theta)[None, :, None] * u[:, None] + np.sin(theta)[None, :, None] * v[:, None])


def pod():
    s, theta = np.linspace(0, 19, 2600), np.linspace(0, TAU, 560, endpoint=False)
    S, T = np.meshgrid(s, theta, indexing="ij")
    # Plis irréguliers : des crêtes qui serpentent, se rejoignent et s'effacent.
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
    # Fente : deux lèvres et un sillon.
    a = around(T, SLIT + 0.10 * np.sin(S * 0.8))
    opened = ease(S, 7.5, 5.0) * ease(S, -0.1, 0.5)
    slit = opened * (-0.16 * np.exp(-((a / 0.13) ** 2)) + 0.035 * np.exp(-(((np.abs(a) - 0.30) / 0.12) ** 2)))
    r = np.maximum(base_radius(S) + wrinkle * np.clip(S * 1.5, 0.15, 1) + slit, 0.004)
    coord = np.stack([np.cos(T) * 2.2, np.sin(T) * 2.2, S * 0.55], -1)
    return grid_mesh("gousse", tube(s, theta, r), caps=True, attrs={"peau": coord, "fente": opened * np.exp(-((a / 0.17) ** 2))})


# ---------------------------------------------------------------- l'essence

def film(t):
    """Le filet qui descend dans la fente jusqu'à la pointe."""
    s, theta = np.linspace(0.0, 7.0, 500), np.linspace(0, TAU, 160, endpoint=False)
    S, T = np.meshgrid(s, theta, indexing="ij")
    front = lerp(5.2, -0.6, ease(t, -0.10, 0.20))
    a = around(T, SLIT + 0.10 * np.sin(S * 0.8))
    behind = ease(S, front - 0.05, front + 0.5) * ease(S, 6.6, 4.6)
    bead = np.exp(-(((S - front - 0.45) / 0.38) ** 2)) * ease(t, -0.1, 0.02) * ease(front, -0.5, 0.6)
    width = 0.20 + 0.05 * np.sin(S * 2.1 + 1) + 0.16 * bead + 0.9 * ease(S, 0.9, 0.0) * ease(front, 0.6, -0.5)
    # Près de la pointe, une pellicule fine : la goutte doit s'élargir sans bourrelet au-dessus d'elle.
    coat = lerp(0.2, 1, ease(S, 0.7, 2.2))
    h = coat * (0.075 + 0.10 * bead) * np.exp(-((a / width) ** 2)) * behind - 0.20 * (1 - np.exp(-((a / (width * 1.5)) ** 4)) * behind)
    r = np.maximum(base_radius(S) + h, 0.01)
    return grid_mesh("film", tube(s, theta, r), caps=True)


def front_z(t):
    swell = -0.95 * ease(t, 0.10, 0.34)
    fall = np.clip((t - 0.30) / 0.22, 0, 1)
    return swell + (FLOOR + 0.95) * fall**2.1


def thread_radius(z, t):
    """Rayon du filet : large sous la pointe, fin dans la chute."""
    settle = ease(t, 0.40, 0.62)
    thin = lerp(0.105, 0.092, settle) - 0.018 * np.clip(-z / 11, 0, 1)
    return thin * (1 + 0.012 * np.sin(z * 2.3 + t * 40)) + 0.11 * np.exp(z / 0.42) + 0.05 * np.exp(z / 1.5)


def drip(t):
    z0 = max(front_z(t), FLOOR + 0.02)
    if ease(t, 0.10, 0.34) <= 0:
        return None
    grown = ease(t, 0.09, 0.32)
    landed = front_z(t) <= FLOOR + 0.3
    theta = np.linspace(0, TAU, 96, endpoint=False)
    # Bord de l'essence sur la peau : plus haut du côté de la fente, jamais un anneau net.
    edge = 1.45 + 0.55 * np.cos(theta - SLIT) + 0.10 * np.sin(3 * theta + 1)
    top = 2.3
    rb = 0.31 + 0.15 * grown - 0.20 * ease(t, 0.34, 0.5)
    w = np.linspace(0, 1, 700)
    z = z0 + (top - z0) * (0.5 - 0.5 * np.cos(np.pi * w))
    u = z - z0
    skin = base_radius(np.maximum(z, 0)) * np.where(z > 0, 1, 0.5)
    neck = 0.315
    # Suspendue : une poire. Le rayon part de la gousse et ne fait que grandir jusqu'au ventre.
    pear = np.maximum(lerp(neck, max(rb, neck), ease(z, 0.9, z0 + rb)), np.where(z > 0.5, skin + 0.02, 0))
    hanging = lerp(skin, pear, ease(grown, 0.0, 0.35))
    # Partie : le haut s'effile en un filet, la goutte reste au bout.
    funnel = np.maximum(lerp(thread_radius(0, t), neck, ease(z, 0, 0.9)), skin + 0.02)
    thread = np.where(z > 0, funnel, thread_radius(np.minimum(z, 0), t))
    if not landed:
        thread = thread + np.maximum(rb - thread, 0) * ease(z, 0.25, -0.35) * np.exp(-((np.maximum(u - rb, 0) / (1.9 * rb)) ** 2))
    r = lerp(hanging, thread, ease(t, 0.31, 0.44))
    if not landed:
        r = r * np.sqrt(np.clip(1 - (1 - np.minimum(u / rb, 1)) ** 2, 0, 1))
    # En montant, la pellicule s'amincit puis passe sous la peau.
    sink = ease(z[:, None], edge[None] - 0.9, edge[None])
    r = np.maximum(r[:, None] - 0.11 * sink, 0.004)
    sway = 0.03 * np.sin(z * 0.7 + t * 9) * np.clip(-z / 4, 0, 1)
    axis = sway + np.where(z > 0, spine(np.maximum(z, 0))[:, 0], 0)
    pts = np.stack([axis[:, None] + r * np.cos(theta), r * np.sin(theta), np.repeat(z[:, None], len(theta), 1)], -1)
    return grid_mesh("goutte", pts, caps=True)


def pool(t):
    """La nappe : un relief polaire, avec le pied du filet au centre."""
    age = np.clip((t - 0.505) / (1 - 0.505), 0, 1)
    if age <= 0 or front_z(t) > FLOOR + 0.05:
        return None
    R = 0.35 + 3.0 * min(age / 0.25, 1) ** 0.5 * 0.75 + 15.0 * age**2.0
    theta = np.linspace(0, TAU, 360, endpoint=False)
    edge = R * (1 + ease(R, 0.5, 4) * (0.07 * np.sin(2 * theta + 0.6) + 0.05 * np.sin(3 * theta + 2.1) + 0.025 * np.sin(5 * theta + 4)))
    q = np.linspace(0, 1, 420) ** 1.7
    thick = 0.16 + 0.16 * ease(R, 0.5, 4)
    rho = q[:, None] * edge[None]
    d = edge[None] - rho
    h = thick * np.sqrt(np.clip(1 - (1 - np.clip(d / (thick * 1.8), 0, 1)) ** 2, 0, 1))
    h = h + 0.6 * np.exp(-((rho / 0.14) ** 0.85)) * ease(age, 0, 0.05)
    for radius, amp, phase in ((1.1, 0.035, 0.0), (1.9, 0.020, 1.3)):
        h += amp * np.sin((rho - age * 14) * TAU / radius + phase) * np.exp(-rho / 1.6) * np.clip(rho / 0.3, 0, 1) * np.clip(d / 0.6, 0, 1)
    pts = np.stack([rho * np.cos(theta), rho * np.sin(theta), FLOOR + h], -1)
    under = pts[-1:].copy()
    under[..., 2] = FLOOR - 0.05
    return grid_mesh("nappe", np.concatenate([pts, under]), caps=False)


# ---------------------------------------------------------------- matières et lumière

def material(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    return m, nt, nt.nodes["Principled BSDF"]


def pod_material():
    m, nt, p = material("peau")
    n, l = nt.nodes, nt.links
    attr = n.new("ShaderNodeAttribute"); attr.attribute_name = "peau"
    slit = n.new("ShaderNodeAttribute"); slit.attribute_name = "fente"
    big = n.new("ShaderNodeTexNoise"); big.inputs["Scale"].default_value = 2.4; big.inputs["Detail"].default_value = 9
    fine = n.new("ShaderNodeTexNoise"); fine.inputs["Scale"].default_value = 16; fine.inputs["Detail"].default_value = 8
    for tex in (big, fine):
        l.new(attr.outputs["Vector"], tex.inputs["Vector"])
    ramp = n.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[0].color = 0.32, (0.012, 0.005, 0.0025, 1)
    ramp.color_ramp.elements[1].position, ramp.color_ramp.elements[1].color = 0.72, (0.150, 0.056, 0.022, 1)
    l.new(big.outputs["Fac"], ramp.inputs["Fac"])
    mix = n.new("ShaderNodeMix"); mix.data_type = "RGBA"
    l.new(slit.outputs["Fac"], mix.inputs["Factor"])
    l.new(ramp.outputs["Color"], mix.inputs[6]); mix.inputs[7].default_value = (0.004, 0.0015, 0.0008, 1)
    l.new(mix.outputs[2], p.inputs["Base Color"])
    rough = n.new("ShaderNodeMapRange"); rough.inputs["To Min"].default_value = 0.36; rough.inputs["To Max"].default_value = 0.66
    l.new(fine.outputs["Fac"], rough.inputs["Value"]); l.new(rough.outputs["Result"], p.inputs["Roughness"])
    bump = n.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = 0.7; bump.inputs["Distance"].default_value = 0.05
    l.new(fine.outputs["Fac"], bump.inputs["Height"]); l.new(bump.outputs["Normal"], p.inputs["Normal"])
    p.inputs["Specular IOR Level"].default_value = 0.28
    p.inputs["Coat Weight"].default_value = 0.12; p.inputs["Coat Roughness"].default_value = 0.22
    return m


def essence_material():
    m, nt, p = material("essence")
    p.inputs["Base Color"].default_value = (1, 1, 1, 1)
    p.inputs["Roughness"].default_value = 0.02
    p.inputs["IOR"].default_value = 1.42
    p.inputs["Transmission Weight"].default_value = 1
    v = nt.nodes.new("ShaderNodeVolumeAbsorption")
    v.inputs["Color"].default_value = (0.95, 0.56, 0.15, 1)
    v.inputs["Density"].default_value = 2.6
    nt.links.new(v.outputs[0], nt.nodes["Material Output"].inputs["Volume"])
    return m


def backdrop_material():
    m, nt, p = material("fond")
    p.inputs["Base Color"].default_value = (0.070, 0.031, 0.016, 1)
    p.inputs["Roughness"].default_value = 0.62
    return m


def area(name, loc, target, size, power, color=(1, 0.90, 0.78)):
    data = bpy.data.lights.new(name, "AREA")
    data.shape, data.size, data.size_y = "RECTANGLE", size[0], size[1]
    data.energy, data.color = power, color
    obj = bpy.data.objects.new(name, data)
    obj.location = loc
    obj.visible_transmission = False
    obj.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    bpy.context.scene.collection.objects.link(obj)
    return obj


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
c = scene.cycles
c.samples, c.use_adaptive_sampling, c.adaptive_threshold = samples, True, 0.06
c.use_denoising, c.denoiser = True, "OPENIMAGEDENOISE"
c.max_bounces, c.transmission_bounces, c.glossy_bounces, c.diffuse_bounces = 10, 10, 4, 2
c.caustics_reflective = c.caustics_refractive = False
c.seed = 3
# Carte graphique si elle est là : 4 s par image au lieu de plusieurs minutes.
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
world.node_tree.nodes["Background"].inputs[0].default_value = (0.05, 0.026, 0.015, 1)
world.node_tree.nodes["Background"].inputs[1].default_value = 0.5

add("gousse", pod(), pod_material())
# Fond courbe : sol, arrondi, mur.
prof = [(-30, 0)] + [(6, 0)] + [(6 + 8 * np.sin(a), 8 - 8 * np.cos(a)) for a in np.linspace(0, np.pi / 2, 24)][1:] + [(14, 60)]
cyc = np.array([[(x, y, FLOOR + z) for x in (-60, 60)] for y, z in prof], float)
add("fond", grid_mesh("fond", cyc, closed=False), backdrop_material())
liquid = essence_material()

rim = area("contre", (-8, 6, 3), (0, 0, -2), (5, 12), 620, (1, 0.86, 0.72))
area("bande", (8, 1.5, 2), (0, 0, 0), (3, 14), 620, (1, 0.84, 0.66))
area("face", (-6, -9, 6), (0, 0, 0), (6, 6), 800, (1, 0.93, 0.85))
halo = area("halo", (0, 5, 0), (0, 14, 0), (3, 7), 560, (1, 0.72, 0.46))
area("sol", (0, 9, FLOOR + 9), (0, 0, FLOOR), (16, 5), 1100, (1, 0.86, 0.70)).visible_glossy = False

cam = bpy.data.cameras.new("cam"); camera = bpy.data.objects.new("cam", cam)
scene.collection.objects.link(camera); scene.camera = camera
cam.dof.use_dof = True
phone = device == "telephone"
scene.render.resolution_x, scene.render.resolution_y = (1080, 1920) if phone else (2560, 1440)
scene.render.resolution_percentage = int(100 * scale)
scene.render.image_settings.file_format = "PNG"


def place_camera(t):
    follow = ease(t, 0.26, 0.56)
    rise = ease(t, 0.56, 1.0)
    look = lerp(0.9, FLOOR + 1.9, follow) + lerp(0, -2.2, rise)
    dist = lerp(12.0, 17.5, follow) - 3 * rise - 1.2 * ease(t, 0, 0.3)
    pitch = lerp(0.02, 0.16, follow) + 0.42 * rise
    cam.lens = 58 if phone else 62
    if phone:
        dist *= 1.0
    camera.location = (0, -dist * np.cos(pitch), look + dist * np.sin(pitch))
    camera.rotation_euler = (Vector((0, 0, look)) - camera.location).to_track_quat("-Z", "Y").to_euler()
    cam.shift_x = lerp(0.02, 0.0, rise) if phone else lerp(-0.14, -0.06, rise)
    cam.shift_y = lerp(-0.16, -0.04, follow) if phone else 0
    cam.dof.focus_distance = dist
    cam.dof.aperture_fstop = 0.9


for index in range(first, last + 1):
    t = index / (total - 1)
    if os.path.exists(f"{out}/{index:03d}.png"):
        continue
    for name in ("film", "essence", "nappe"):
        if name in bpy.data.objects:
            old = bpy.data.objects[name]; mesh = old.data
            bpy.data.objects.remove(old); bpy.data.meshes.remove(mesh)
    parts = [bpy.data.objects.new("essence", film(t))]
    body = drip(t)
    if body:
        parts.append(bpy.data.objects.new("goutte", body))
    for part in parts:
        scene.collection.objects.link(part)
    with bpy.context.temp_override(active_object=parts[0], selected_editable_objects=parts, selected_objects=parts, object=parts[0]):
        bpy.ops.object.join()
    essence = parts[0]
    essence.data.materials.clear(); essence.data.materials.append(liquid)
    remesh = essence.modifiers.new("fusion", "REMESH")
    remesh.mode, remesh.voxel_size, remesh.use_smooth_shade = "VOXEL", 0.022, True
    smooth = essence.modifiers.new("lisse", "SMOOTH"); smooth.factor, smooth.iterations = 0.5, 10
    surface = pool(t)
    if surface:
        add("nappe", surface, liquid)
    place_camera(t)
    rim.data.energy = 620 * (1 - ease(t, 0.60, 0.85))
    halo.location.z = lerp(0, -5, ease(t, 0.26, 0.56))
    scene.render.filepath = f"{out}/{index:03d}.png"
    start = time.time()
    bpy.ops.render.render(write_still=True)
    print("image", index, round(time.time() - start, 1), flush=True)
