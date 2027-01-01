"""Séchage en accéléré : des gousses vertes brunissent, se rident et s'affinent pendant que le soleil tourne.

python sechage.py <dossier> <total> [échelle] [échantillons]   (pip install bpy numpy)
Images de 1920 x 1350 : les deux formats de la vidéo y sont recadrés.
"""
import os
import sys
import time
import bpy
import numpy as np
from mathutils import Vector

out, total = sys.argv[1], int(sys.argv[2])
scale = float(sys.argv[3]) if len(sys.argv) > 3 else 1.0
samples = int(sys.argv[4]) if len(sys.argv) > 4 else 9
only = [int(x) for x in sys.argv[5].split(",")] if len(sys.argv) > 5 else range(total)
TAU = 2 * np.pi
DAYS = 3.35
rng = np.random.default_rng(11)
os.makedirs(out, exist_ok=True)


def ease(t, a, b):
    x = np.clip((t - a) / (b - a), 0, 1)
    return x * x * (3 - 2 * x)


def lerp(a, b, x):
    return a + (b - a) * x


def material(name):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    return m, m.node_tree, m.node_tree.nodes["Principled BSDF"]


# ---------------------------------------------------------------- gousses
N, M = 620, 200


class Pod:
    def __init__(self, x):
        self.x = x + rng.uniform(-0.10, 0.10)
        self.length = rng.uniform(15.5, 18)
        self.y0 = -self.length / 2 + rng.uniform(-1.1, 1.1)
        self.bend = rng.uniform(-0.55, 0.55, 3)
        self.lag = rng.uniform(-0.06, 0.06)
        self.size = rng.uniform(0.92, 1.08)
        self.flip = rng.random() < 0.25
        s, theta = np.linspace(0, 1, N), np.linspace(0, TAU, M, endpoint=False)
        self.S, self.T = np.meshgrid(s, theta, indexing="ij")
        L = self.S * self.length

        def wander(strength, low, high):
            w = np.zeros_like(L)
            for _ in range(5):
                w += strength * rng.uniform(0.4, 1) * np.sin(L * rng.uniform(low, high) + rng.integers(1, 4) * self.T + rng.uniform(0, TAU))
            return w

        fold = np.zeros_like(L)
        for k, amp, strength, low, high in ((6, 0.055, 0.5, 0.3, 1.1), (10, 0.050, 0.6, 0.4, 1.7), (18, 0.026, 0.8, 0.6, 2.6), (30, 0.012, 1.0, 1.0, 4.5)):
            fade = np.clip(0.55 + wander(0.28, 0.3, 1.5), 0, 1.2)
            fold -= amp * fade * (1 - np.abs(np.sin(self.T * k / 2 + wander(strength, low, high)))) ** 2.2
        self.fold = fold + 0.010 * np.clip(wander(0.5, 5, 13), -1, 1)
        # Côtes de la gousse fraîche : trois arêtes douces.
        self.rib = 0.022 * np.cos(self.T * 3 + 0.4)
        self.coord = np.stack([np.cos(self.T) * 2.2 + x * 7, np.sin(self.T) * 2.2, L * 0.55], -1)

        i, j = np.meshgrid(np.arange(N - 1), np.arange(M), indexing="ij")
        k = (j + 1) % M
        faces = np.stack([i * M + j, i * M + k, (i + 1) * M + k, (i + 1) * M + j], -1).reshape(-1, 4).tolist()
        self.mesh = bpy.data.meshes.new("gousse")
        self.mesh.from_pydata(self.points(0).reshape(-1, 3).tolist(), [], faces)
        a = self.mesh.attributes.new("peau", "FLOAT_VECTOR", "POINT")
        a.data.foreach_set("vector", self.coord.astype(np.float32).ravel())
        self.mesh.attributes.new("sec", "FLOAT", "POINT")
        self.mesh.polygons.foreach_set("use_smooth", [True] * len(self.mesh.polygons))
        obj = bpy.data.objects.new("gousse", self.mesh)
        bpy.context.scene.collection.objects.link(obj)
        self.mesh.materials.append(skin)

    def dryness(self, t):
        return float(np.clip(t * 1.04 + self.lag, 0, 1))

    def points(self, t):
        d = self.dryness(t)
        s = self.S
        tip = np.sqrt(np.clip(1 - np.exp(-s / 0.022), 0, 1)) * np.sqrt(np.clip(1 - np.exp(-(1 - s) / 0.05), 0, 1))
        swell = 0.66 + 0.34 * np.sin(np.pi * np.clip(s * 0.9 + 0.08, 0, 1))
        body = lerp(0.43, 0.27, ease(d, 0.08, 0.95)) * self.size
        r = body * tip * swell + (self.rib * (1 - ease(d, 0.1, 0.5)) + self.fold * ease(d, 0.15, 0.9)) * np.clip(tip, 0, 1)
        r = np.maximum(r, 0.003)
        # En séchant, la gousse se détend : elle se courbe et sa crosse se referme.
        curl = lerp(0.55, 1.0, ease(d, 0.2, 1))
        u = self.S[:, 0]
        cx = self.x + curl * (self.bend[0] * np.sin(u * 3.1) + self.bend[1] * np.sin(u * 5.3 + 1) + 2.0 * self.bend[2] * np.exp(-(1 - u) / 0.06))
        cy = self.y0 + u * self.length * lerp(1, 0.965, d) + self.length * 0.0175 * d
        if self.flip:
            cy = -cy
        cz = (body * swell[:, 0] * tip[:, 0]) * 0.96 + 0.05 * np.exp(-(1 - u) / 0.05)
        c = np.stack([cx, cy, cz], -1)
        tan = np.gradient(c, axis=0)
        tan /= np.linalg.norm(tan, axis=-1, keepdims=True)
        side = np.cross(np.array([0, 0, 1.0]), tan)
        side /= np.linalg.norm(side, axis=-1, keepdims=True)
        up = np.cross(tan, side)
        flat = lerp(1, 0.86, d)
        return c[:, None] + r[..., None] * (np.cos(self.T)[..., None] * side[:, None] + np.sin(self.T)[..., None] * up[:, None] * flat)

    def update(self, t):
        self.mesh.vertices.foreach_set("co", self.points(t).astype(np.float32).ravel())
        self.mesh.attributes["sec"].data.foreach_set("value", np.full(N * M, self.dryness(t), np.float32))
        self.mesh.update()


def skin_material():
    m, nt, p = material("peau")
    n, l = nt.nodes, nt.links
    coord = n.new("ShaderNodeAttribute"); coord.attribute_name = "peau"
    dry = n.new("ShaderNodeAttribute"); dry.attribute_name = "sec"
    big = n.new("ShaderNodeTexNoise"); big.inputs["Scale"].default_value = 1.1; big.inputs["Detail"].default_value = 7
    fine = n.new("ShaderNodeTexNoise"); fine.inputs["Scale"].default_value = 15; fine.inputs["Detail"].default_value = 8
    for tex in (big, fine):
        l.new(coord.outputs["Vector"], tex.inputs["Vector"])

    def math(op, a, b):
        node = n.new("ShaderNodeMath"); node.operation = op
        for i, v in enumerate((a, b)):
            if isinstance(v, (int, float)): node.inputs[i].default_value = v
            else: l.new(v, node.inputs[i])
        return node.outputs[0]

    # Le brun gagne par plaques : la sécheresse, décalée par un bruit.
    patch = math("ADD", dry.outputs["Fac"], math("MULTIPLY", math("SUBTRACT", big.outputs["Fac"], 0.5), 0.42))
    patch = math("ADD", patch, math("MULTIPLY", math("SUBTRACT", fine.outputs["Fac"], 0.5), 0.10))
    ramp = n.new("ShaderNodeValToRGB")
    stops = [(0.0, (0.060, 0.120, 0.018)), (0.14, (0.110, 0.140, 0.020)), (0.27, (0.165, 0.095, 0.020)), (0.42, (0.095, 0.034, 0.011)), (0.66, (0.032, 0.011, 0.005)), (0.95, (0.011, 0.0042, 0.0022))]
    for pos, color in stops[2:]:
        ramp.color_ramp.elements.new(pos).color = (*color, 1)
    e = ramp.color_ramp.elements
    e[0].position, e[0].color = 0.0, (*stops[0][1], 1)
    last = e[len(e) - 1]; last.position, last.color = 0.96, (*stops[-1][1], 1)
    mid = e.new(0.14); mid.color = (*stops[1][1], 1)
    l.new(patch, ramp.inputs["Fac"]); l.new(ramp.outputs["Color"], p.inputs["Base Color"])
    rough = n.new("ShaderNodeMapRange"); rough.inputs["To Min"].default_value = 0.34; rough.inputs["To Max"].default_value = 0.52
    l.new(fine.outputs["Fac"], rough.inputs["Value"]); l.new(rough.outputs["Result"], p.inputs["Roughness"])
    bump = n.new("ShaderNodeBump"); bump.inputs["Distance"].default_value = 0.04
    l.new(math("MULTIPLY", dry.outputs["Fac"], 0.6), bump.inputs["Strength"])
    l.new(fine.outputs["Fac"], bump.inputs["Height"]); l.new(bump.outputs["Normal"], p.inputs["Normal"])
    p.inputs["Specular IOR Level"].default_value = 0.3
    p.inputs["Coat Weight"].default_value = 0.10; p.inputs["Coat Roughness"].default_value = 0.25
    return m


def wood_material(color, dark):
    m, nt, p = material("bambou")
    n, l = nt.nodes, nt.links
    tex = n.new("ShaderNodeTexCoord"); scale_ = n.new("ShaderNodeMapping")
    scale_.inputs["Scale"].default_value = (0.25, 4, 4)
    rand = n.new("ShaderNodeObjectInfo")
    noise = n.new("ShaderNodeTexNoise"); noise.inputs["Scale"].default_value = 2; noise.inputs["Detail"].default_value = 8
    noise.noise_dimensions = "4D"
    mul = n.new("ShaderNodeMath"); mul.operation = "MULTIPLY"; mul.inputs[1].default_value = 40
    l.new(rand.outputs["Random"], mul.inputs[0]); l.new(mul.outputs[0], noise.inputs["W"])
    l.new(tex.outputs["Object"], scale_.inputs["Vector"]); l.new(scale_.outputs[0], noise.inputs["Vector"])
    ramp = n.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[0].color = 0.3, (*dark, 1)
    ramp.color_ramp.elements[1].position, ramp.color_ramp.elements[1].color = 0.7, (*color, 1)
    l.new(noise.outputs["Fac"], ramp.inputs["Fac"]); l.new(ramp.outputs["Color"], p.inputs["Base Color"])
    bump = n.new("ShaderNodeBump"); bump.inputs["Strength"].default_value = 0.25; bump.inputs["Distance"].default_value = 0.03
    l.new(noise.outputs["Fac"], bump.inputs["Height"]); l.new(bump.outputs["Normal"], p.inputs["Normal"])
    p.inputs["Roughness"].default_value = 0.55
    return m


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "CYCLES"
c = scene.cycles
c.samples, c.use_adaptive_sampling, c.adaptive_threshold = samples, True, 0.06
c.use_denoising, c.denoiser = True, "OPENIMAGEDENOISE"
c.max_bounces, c.diffuse_bounces, c.glossy_bounces = 4, 2, 2
c.seed = 3
scene.render.use_persistent_data = True
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"
world = bpy.data.worlds.new("w"); scene.world = world; world.use_nodes = True
sky = world.node_tree.nodes["Background"]

skin = skin_material()
pods = [Pod(x) for x in np.arange(-10.2, 10.3, 1.2)]

# La claie : des lattes de bambou, posées sur deux traverses.
slat = wood_material((0.190, 0.100, 0.046), (0.090, 0.043, 0.020))
bpy.ops.mesh.primitive_cylinder_add(vertices=28, radius=0.34, depth=60, rotation=(0, np.pi / 2, 0))
first = bpy.context.object
bpy.ops.object.transform_apply(location=False, rotation=True, scale=False)
first.data.polygons.foreach_set("use_smooth", [True] * len(first.data.polygons))
first.data.materials.append(slat)
for y in np.arange(-22, 30, 0.80):
    obj = bpy.data.objects.new("latte", first.data)
    obj.rotation_euler = (rng.uniform(0, TAU), rng.uniform(-0.003, 0.003), rng.uniform(-0.008, 0.008))
    obj.location = (rng.uniform(-3, 3), y + rng.uniform(-0.04, 0.04), -0.34 + rng.uniform(-0.05, 0.0))
    obj.scale = (1,) + (rng.uniform(0.9, 1.06),) * 2
    scene.collection.objects.link(obj)
bpy.data.objects.remove(first)
ground, _, gp = material("sol"); gp.inputs["Base Color"].default_value = (0.03, 0.014, 0.008, 1)
bpy.ops.mesh.primitive_plane_add(size=120, location=(0, 0, -4)); bpy.context.object.data.materials.append(ground)

sun = bpy.data.lights.new("soleil", "SUN"); sun.angle = 0.018
sun_obj = bpy.data.objects.new("soleil", sun); scene.collection.objects.link(sun_obj)
# Une feuille de palmier hors champ : son ombre tourne avec le soleil et raconte l'heure.
leaf_mat, _, _ = material("feuille")
verts, faces = [], []
for k in range(17):
    a = k / 16
    for side in (-1, 1):
        base = np.array([-17 + 17 * a, 3.0 * a * a, 0.0])
        end = base + np.array([3.2 + 2 * a, side * (5.8 - 3.2 * a), 0.4])
        n0 = len(verts)
        w = np.array([0.30, 0, 0])
        verts += [tuple(base - w), tuple(base + w), tuple((base + end) / 2 + w * 1.25), tuple(end), tuple((base + end) / 2 - w * 1.25)]
        faces.append((n0, n0 + 1, n0 + 2, n0 + 3, n0 + 4))
leaf = bpy.data.meshes.new("palme"); leaf.from_pydata(verts, [], faces); leaf.materials.append(leaf_mat)
palm = bpy.data.objects.new("palme", leaf); palm.location = (-2, 7, 9); palm.visible_camera = False
scene.collection.objects.link(palm)

cam = bpy.data.cameras.new("cam"); camera = bpy.data.objects.new("cam", cam)
scene.collection.objects.link(camera); scene.camera = camera
cam.lens = 60
cam.dof.use_dof = True; cam.dof.aperture_fstop = 1.1
scene.render.resolution_x, scene.render.resolution_y = 1920, 1350
scene.render.resolution_percentage = int(100 * scale)
scene.render.image_settings.file_format = "PNG"

for index in only:
    path = f"{out}/{index:03d}.png"
    if os.path.exists(path):
        continue
    t = index / (total - 1)
    for pod in pods:
        pod.update(t)
    day = (0.15 + t * DAYS) % 1
    # Lever à gauche, coucher à droite ; la nuit est un creux de lumière, jamais un noir.
    angle = lerp(-1.18, 1.18, day)
    height = np.cos(angle)
    direction = Vector((np.sin(angle), -0.42, -height * 0.9 - 0.16))
    sun_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    light = ease(height, 0.34, 0.62)
    sun.energy = 0.7 + 5.4 * light
    sun.color = (1, lerp(0.58, 0.90, light), lerp(0.30, 0.74, light))
    sky.inputs[0].default_value = (lerp(0.13, 0.30, light), lerp(0.13, 0.25, light), lerp(0.20, 0.20, light), 1)
    sky.inputs[1].default_value = lerp(0.6, 0.9, light)
    dist = lerp(27, 21.5, ease(t, 0, 1)); pitch = lerp(0.95, 0.80, t)
    target = Vector((lerp(0.6, -0.4, t), lerp(0.4, -0.8, t), 0.2))
    camera.location = target + Vector((lerp(-3.0, 1.5, t), -dist * np.cos(pitch), dist * np.sin(pitch)))
    camera.rotation_euler = (target - camera.location).to_track_quat("-Z", "Y").to_euler()
    cam.dof.focus_distance = (target - camera.location).length
    scene.render.filepath = path
    start = time.time()
    bpy.ops.render.render(write_still=True)
    print("image", index, round(time.time() - start, 1), flush=True)
