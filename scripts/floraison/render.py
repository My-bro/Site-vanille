"""Stop motion d'une vanille (Vanilla planifolia) qui pousse et fleurit, modélisée et rendue avec Blender.

    python render.py <dossier> [1080x1920] [échantillons] [images, ex. 20,50,79]
"""
import math, sys, random
import numpy as np
import bpy
from mathutils import Vector

OUT = sys.argv[1]; RX, RY = map(int, (sys.argv[2] if len(sys.argv) > 2 else "1080x1920").split("x"))
SPP = int(sys.argv[3]) if len(sys.argv) > 3 else 128
N = 80
FRAMES = [int(f) for f in sys.argv[4].split(",")] if len(sys.argv) > 4 else range(N)
rad = math.radians
V = lambda *a: np.array(a, float)
unit = lambda v: v / (np.linalg.norm(v) + 1e-12)
def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
mix = lambda a, b, t: a + (b - a) * t
def srgb(h):
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]); return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# --- Matières ---------------------------------------------------------------
def material(name, rough=.45, sss=0., coat=0., bump=None, translucent=0., mottling=.12, spec=.5):
    m = bpy.data.materials.new(name); m.use_nodes = True
    t = m.node_tree; n, l = t.nodes, t.links; b = n["Principled BSDF"]
    col = n.new("ShaderNodeVertexColor"); col.layer_name = "Col"
    co = n.new("ShaderNodeTexCoord"); noise = n.new("ShaderNodeTexNoise"); noise.inputs["Scale"].default_value = 9; noise.inputs["Detail"].default_value = 6
    l.new(co.outputs["UV"], noise.inputs["Vector"])
    hsv = n.new("ShaderNodeHueSaturation"); mr = n.new("ShaderNodeMapRange"); mr.inputs["To Min"].default_value = 1 - mottling * 2; mr.inputs["To Max"].default_value = 1 + mottling * 2
    l.new(noise.outputs["Fac"], mr.inputs["Value"]); l.new(mr.outputs["Result"], hsv.inputs["Value"]); l.new(col.outputs["Color"], hsv.inputs["Color"])
    l.new(hsv.outputs["Color"], b.inputs["Base Color"])
    b.inputs["Roughness"].default_value = rough; b.inputs["Coat Weight"].default_value = coat; b.inputs["Coat Roughness"].default_value = .25
    b.inputs["Specular IOR Level"].default_value = spec
    b.inputs["Subsurface Weight"].default_value = sss; b.inputs["Subsurface Radius"].default_value = (.06, .07, .02); b.inputs["Subsurface Scale"].default_value = .6
    if bump:
        scale, strength = bump
        mp = n.new("ShaderNodeMapping"); mp.inputs["Scale"].default_value = scale; l.new(co.outputs["UV"], mp.inputs["Vector"])
        nb = n.new("ShaderNodeTexNoise"); nb.inputs["Scale"].default_value = 1; nb.inputs["Detail"].default_value = 8; l.new(mp.outputs["Vector"], nb.inputs["Vector"])
        bp = n.new("ShaderNodeBump"); bp.inputs["Strength"].default_value = strength; bp.inputs["Distance"].default_value = .02
        l.new(nb.outputs["Fac"], bp.inputs["Height"]); l.new(bp.outputs["Normal"], b.inputs["Normal"])
    if translucent:
        tr = n.new("ShaderNodeBsdfTranslucent"); l.new(hsv.outputs["Color"], tr.inputs["Color"])
        mx = n.new("ShaderNodeMixShader"); mx.inputs[0].default_value = translucent
        l.new(b.outputs["BSDF"], mx.inputs[1]); l.new(tr.outputs["BSDF"], mx.inputs[2]); l.new(mx.outputs["Shader"], n["Material Output"].inputs["Surface"])
    return m

M_LEAF = material("feuille", .42, .05, .35, ((3, 46, 1), .16), .14, .1)
M_STEM = material("tige", .4, .15, .25, ((60, 9, 1), .12), 0, .12)
M_PETAL = material("petale", .5, .25, .05, ((4, 40, 1), .14), .32, .05)
M_LIP = material("labelle", .55, .08, 0, ((26, 26, 1), .2), .3, .05)
M_BARK = material("ecorce", .9, 0, 0, ((38, 5, 1), 1.0), 0, .35, .2)
M_SOIL = material("terre", .95, 0, 0, ((60, 60, 1), .8), 0, .3, .15)

# --- Maillages --------------------------------------------------------------
dyn = []
def add(name, verts, faces, cols, uvs, mat, sub=1, solid=0., keep=False):
    me = bpy.data.meshes.new(name); me.from_pydata(np.asarray(verts).tolist(), [], faces); me.materials.append(mat)
    ca = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT"); c = np.ones((len(verts), 4)); c[:, :3] = cols; ca.data.foreach_set("color", c.ravel())
    uv = me.uv_layers.new(name="UV"); idx = np.empty(len(me.loops), int); me.loops.foreach_get("vertex_index", idx); uv.data.foreach_set("uv", np.asarray(uvs)[idx].ravel())
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons)); me.update()
    ob = bpy.data.objects.new(name, me); scene.collection.objects.link(ob)
    if solid: s = ob.modifiers.new("s", "SOLIDIFY"); s.thickness = solid; s.offset = 0
    if sub: s = ob.modifiers.new("d", "SUBSURF"); s.levels = s.render_levels = sub
    if not keep: dyn.append(ob)
    return ob

def grid_faces(nu, nv, wrap=False):
    f = []
    for i in range(nu - 1):
        for j in range(nv if wrap else nv - 1):
            k = (j + 1) % nv; f.append((i * nv + j, i * nv + k, (i + 1) * nv + k, (i + 1) * nv + j))
    return f

def tube(name, pts, radii, color, mat=None, sides=20, sub=1, vrep=None, keep=False, lump=None):
    pts = np.asarray(pts, float); n = len(pts); T = np.gradient(pts, axis=0); T /= np.linalg.norm(T, axis=1)[:, None]
    ref = V(0, -1, .2) if abs(T[0][1]) < .8 else V(1, 0, 0)
    u = unit(np.cross(T[0], ref)); verts, uvs, cols = [], [], []
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]
    color = np.asarray(color, float); color = np.repeat(color[None], n, 0) if color.ndim == 1 else color
    for i in range(n):
        u = unit(u - T[i] * u.dot(T[i])); w = np.cross(T[i], u)
        for j in range(sides):
            a = 2 * math.pi * j / sides; r = radii[i] * (lump(s[i], a) if lump else 1)
            verts.append(pts[i] + (u * math.cos(a) + w * math.sin(a)) * r); uvs.append((j / sides, s[i])); cols.append(color[i])
    f = grid_faces(n, sides, True); f.append(tuple(range(sides))[::-1]); f.append(tuple((n - 1) * sides + j for j in range(sides)))
    return add(name, verts, f, cols, uvs, mat or M_STEM, sub, keep=keep)

def bez(a, b, c, d, n=18):
    t = np.linspace(0, 1, n)[:, None]; return (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d

LEAF_D, LEAF_L, LEAF_Y = srgb("234816"), srgb("4b7a27"), srgb("9dbb50")
def leaf(base, side, size, o, rng, az=.35, twist=52):
    """Feuille charnue : enroulée contre la tige, puis elle s'ouvre, bascule et retombe."""
    if o <= .01: return
    nu, nv = 26, 13; L = size * (.12 + .88 * o ** .8); W = L * mix(.2, .3, o)
    h = unit(V(side, -az, 0)); up = V(0, 0, 1); a0 = rad(mix(82, 38, o) + rng.normal(0, .8)); droop = rad(mix(8, 74, o))
    p = base.copy(); roll = mix(3.1, .42, ss(0, .9, o)); verts, cols, uvs = [], [], []
    tw = rad(twist * ss(.1, .8, o)) ; du = 1 / (nu - 1)
    young = 1 - ss(.35, 1, o); hue = .5 + .5 * math.sin(size * 97 + side); dark, light = mix(LEAF_D, srgb("2e4a1c"), hue), mix(LEAF_L, srgb("5d7a2c"), hue)
    for i in range(nu):
        u = i * du; al = a0 - droop * u ** 1.25
        T = h * math.cos(al) + up * math.sin(al); B0 = unit(np.cross(up, h)) * (1 if side > 0 else -1); N0 = unit(np.cross(T, B0))
        if N0[2] < 0: N0 = -N0
        tt = tw * (1 - .25 * u); fw = B0 if B0[1] > 0 else -B0   # la face se tourne vers l'objectif
        B = fw * math.cos(tt) + N0 * math.sin(tt); Nn = N0 * math.cos(tt) - fw * math.sin(tt)
        w = W * .5 * (math.sin(math.pi * min(1, (u * .97 + .012)) ** .82) ** .72) * (1 - .35 * u ** 6) + .008
        for j in range(nv):
            v = 2 * j / (nv - 1) - 1; be = v * roll; R = w / max(roll, 1e-3)
            wave = .012 * size * math.sin(7 * u + 2.2 * v + side) * abs(v) * o
            verts.append(p + B * R * math.sin(be) + Nn * (R * (1 - math.cos(be)) + wave + .018 * size * abs(v) ** .5 * o))
            rib = math.exp(-(v / .09) ** 2)
            cols.append(mix(mix(mix(dark, light, .22 + .25 * abs(v) ** 3), LEAF_Y, .7 * young), LEAF_Y, .28 * rib)); uvs.append((u, v * .5 + .5))
        p = p + T * L * du
    add("feuille", verts, grid_faces(nu, nv), cols, uvs, M_LEAF, 1, .016 * size)

P_BASE, P_TIP, P_BUD = srgb("b4c552"), srgb("e0e59a"), srgb("7f9f3a")
def basis(A, up=V(0, 0, 1)):
    A = unit(A); X = unit(np.cross(up, A)); return A, X, np.cross(A, X)

def tepal(o0, A, X, Y, psi, L, W, o, k, rng, dry=0):
    """Un pétale ou un sépale. o = 0 : serré en bouton. o = 1 : grand ouvert."""
    nu, nv = 22, 9; e = X * math.cos(psi) + Y * math.sin(psi); tg = -X * math.sin(psi) + Y * math.cos(psi)
    c = o0 + e * .018 * L / .5; verts, cols, uvs = [], [], []
    jit = rng.normal(0, .6)
    for i in range(nu):
        u = i / (nu - 1); closed = 27 * (1 - 2.14 * u); opened = mix(48, 82, ss(0, .35, u)) + 24 * k * u ** 1.6 + jit
        ph = rad(mix(closed, opened, o)); T = e * math.sin(ph) + A * math.cos(ph); Nn = -e * math.cos(ph) + A * math.sin(ph)
        w = W * .5 * (math.sin(math.pi * (u * .955 + .035) ** 1.25) ** .9) + .004; Rc = mix(.085 * L / .5, .30 * L / .5, ss(0, .8, o))
        for j in range(nv):
            v = 2 * j / (nv - 1) - 1; be = v * w / Rc
            ruf = .009 * L * math.sin(9 * u + 5 * psi) * v * v * o
            verts.append(c + tg * Rc * math.sin(be) + Nn * (Rc * (1 - math.cos(be)) + ruf))
            col = mix(mix(P_BASE, P_TIP, ss(.1, .9, u)), P_BUD, .75 * (1 - ss(.05, .75, o)) + .12 * (1 - u) + .18 * math.exp(-(v / .14) ** 2) * (1 - u)); cols.append(mix(col, mix(srgb("8a5a2c"), srgb("4f2f18"), u), dry)); uvs.append((u, v * .5 + .5))
        c = c + T * L / (nu - 1)
    add("petale", verts, grid_faces(nu, nv), cols, uvs, M_PETAL, 1, .011 * L / .5)

LIP_IN, LIP_RIM, LIP_OUT = srgb("d79c08"), srgb("e6ea96"), srgb("ccd270")
def lip(o0, A, X, Y, S, o, rng):
    """Le labelle : une trompette au bord frangé, jaune dedans."""
    if o < .12: return
    q = ss(.12, .95, o); nt, na = 20, 72; verts, cols, uvs = [], [], []
    for i in range(nt):
        t = i / (nt - 1)
        for j in range(na):
            a = 2 * math.pi * j / na; low = .5 - .5 * math.sin(a)   # 1 en bas
            R = S * (.045 + .075 * ss(0, .6, t) + mix(.01, .085 + .045 * low, q) * ss(.68, 1, t) ** 1.5)
            fr = ss(.78, 1, t) * q
            R += S * fr * (.014 * math.sin(a * 11 + 1) + .008 * math.sin(a * 23 + 2)); ax = S * (.46 + .05 * low) * mix(.72, 1, q) * (t - .16 * ss(.8, 1, t) * q * (t - .55)) + S * fr * (.016 * math.sin(a * 17) + .009 * math.sin(a * 29 + .6))
            verts.append(o0 + A * ax + (X * math.cos(a) + Y * math.sin(a) * .94) * R - Y * S * .05 * t * t)
            deep = 1 - ss(.45, .97, t); cols.append(mix(mix(LIP_RIM, LIP_IN, .30 * low * (1 - deep)), LIP_IN, .9 * deep)); uvs.append((a / 6.283, t))
    add("labelle", verts, grid_faces(nt, na, True), cols, uvs, M_LIP, 1, .009 * S)
    c0, c1 = o0 + A * S * .08 + Y * S * .03, o0 + A * S * .36 + Y * S * .012   # la colonne
    tube("colonne", [mix(c0, c1, t) for t in np.linspace(0, 1, 9)], [S * r for r in (.03, .032, .033, .034, .036, .04, .043, .036, .014)], srgb("f3efc9"), M_LIP, 16)
    for z in range(5):   # la touffe de poils
        b0 = o0 + A * S * (.24 + .03 * z) - Y * S * .09; tube("poils", [b0 + X * S * .012 * (z - 2), b0 + X * S * .016 * (z - 2) + Y * S * .03 + A * S * .01], [S * .008, S * .003], LIP_IN, M_LIP, 6, 0)

def flower(pos, A, S, o, rng, dry=0):
    A, X, Y = basis(A); spread = .5 * S
    for psi, L, W, k in ((90, 1.04, .30, .7), (17, .98, .27, .9), (163, .98, .27, .8), (-52, 1.02, .30, 1.0), (-128, 1.02, .30, .85)):
        tepal(pos, A, X, Y, rad(psi + 3 * math.sin(psi)), spread * L * mix(.9, 1.08, o), spread * W * 1.12 * mix(.85, 1.12, o), o, k, rng, dry)
    lip(pos, A, X, Y, S * .76, o * (1 - .8 * dry), rng)

# --- Décor fixe --------------------------------------------------------------
R0 = np.random.default_rng(7)
ph = R0.uniform(0, 6.28, 12)
def bark(s, a):
    return 1 + .07 * math.sin(3 * a + 1.3 * s + ph[0]) + .05 * math.sin(7 * a + .8 * s * 3 + ph[1]) + .03 * math.sin(13 * a - 5 * s + ph[2]) + .025 * math.sin(19 * a + 9 * s)
zs = np.linspace(-.4, 5.2, 110)
bc = np.array([mix(srgb("4a3424"), srgb("7a5f48"), .5 + .5 * math.sin(5 * z + math.sin(13 * z))) for z in zs])
tube("tuteur", [(.03 * math.sin(1.3 * z), .03 * math.cos(z), z) for z in zs], [.155 - .006 * z for z in zs], bc, M_BARK, 64, 1, keep=True, lump=bark)
n = 90; xs = np.linspace(-5, 5, n); gv, gc, gu = [], [], []
for y in xs:
    for x in xs:
        d = math.hypot(x, y); z = .20 * math.exp(-(d / .9) ** 2) + .05 * math.sin(3 * x + ph[3]) * math.sin(2.6 * y + ph[4]) + R0.normal(0, .014) - .06
        gv.append((x, y, z)); gc.append(srgb("2c1a10")); gu.append((x, y))
add("sol", gv, grid_faces(n, n), gc, gu, M_SOIL, 2, keep=True)
def clod(r, rng, flat):
    nu, nv = 7, 10; vs, cs, us = [], [], []
    for i in range(nu):
        th = math.pi * i / (nu - 1)
        for j in range(nv):
            a = 2 * math.pi * j / nv; k = r * (1 + rng.normal(0, .14)); vs.append((k * math.sin(th) * math.cos(a), k * math.sin(th) * math.sin(a) * mix(1, .45, flat), k * math.cos(th) * mix(.8, .18, flat))); us.append((a, th))
    return vs, grid_faces(nu, nv, True), us
protos = []
for i in range(14):
    flat = float(i >= 8); vs, f, us = clod(.06 if flat else .045, R0, flat); c = srgb(("3a2416", "24140c", "4b3120")[i % 3]) if not flat else srgb(("6b4a30", "84603f", "4f3522")[i % 3])
    o_ = add("motte", vs, f, [c] * len(vs), us, M_BARK if flat else M_SOIL, 1, keep=True); o_.hide_render = True; protos.append(o_.data)
for i in range(1500):
    d = abs(R0.normal(0, 1.5)) + .1; a = R0.uniform(0, 6.283); x, y = d * math.cos(a), d * math.sin(a)
    if y < -4: continue
    ob = bpy.data.objects.new("m", protos[R0.integers(14)]); scene.collection.objects.link(ob); k = R0.uniform(.35, 1.25)
    mod = ob.modifiers.new("d", "SUBSURF"); mod.levels = mod.render_levels = 1
    ob.location = (x, y, .20 * math.exp(-(d / .9) ** 2) + .05 * math.sin(3 * x + ph[3]) * math.sin(2.6 * y + ph[4]) - .05); ob.rotation_euler = R0.uniform(-.5, .5, 2).tolist() + [R0.uniform(0, 6.28)]; ob.scale = (k,) * 3

# Fond brun de la boutique, avec une lueur douce
def emission(name, build):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; build(t); return m
def backdrop(t):
    n, l = t.nodes, t.links; n.remove(n["Principled BSDF"]); e = n.new("ShaderNodeEmission"); co = n.new("ShaderNodeTexCoord"); mp = n.new("ShaderNodeMapping")
    mp.inputs["Location"].default_value = (-.54, -.52, 0); g = n.new("ShaderNodeTexGradient"); g.gradient_type = "SPHERICAL"; mp.inputs["Scale"].default_value = (1.9, 1.9, 1); mp.vector_type = "TEXTURE"
    mp.inputs["Location"].default_value = (.46, .47, 0); mp.inputs["Scale"].default_value = (.30, .30, 1)
    r = n.new("ShaderNodeValToRGB"); r.color_ramp.interpolation = "EASE"; r.color_ramp.elements[0].color = (*srgb("2c1e16"), 1); r.color_ramp.elements[1].color = (*srgb("664a38"), 1)
    l.new(co.outputs["UV"], mp.inputs["Vector"]); l.new(mp.outputs["Vector"], g.inputs["Vector"]); l.new(g.outputs["Fac"], r.inputs["Fac"]); l.new(r.outputs["Color"], e.inputs["Color"]); l.new(e.outputs["Emission"], n["Material Output"].inputs["Surface"])
add("fond", [(-14, 6, -6), (14, 6, -6), (14, 6, 12), (-14, 6, 12)], [(0, 1, 2, 3)], [(1, 1, 1)] * 4, [(0, 0), (1, 0), (1, 1), (0, 1)], emission("fond", backdrop), 0, keep=True)

world = bpy.data.worlds.new("w"); scene.world = world; world.use_nodes = True; world.node_tree.nodes["Background"].inputs[0].default_value = (*srgb("5a4030"), 1); world.node_tree.nodes["Background"].inputs[1].default_value = .35
def area(name, loc, target, size, power, color):
    d = bpy.data.lights.new(name, "AREA"); d.size = size; d.energy = power; d.color = color; ob = bpy.data.objects.new(name, d); scene.collection.objects.link(ob); ob.location = loc
    ob.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler(); return ob
key = area("cle", (-3.4, -3.2, 5.6), (0, 0, 2), 1.6, 420, (1, .90, .76)); area("contre", (3.0, 2.6, 4.2), (0, 0, 2.2), 1.5, 380, (1, .82, .60)); area("douce", (3.5, -4.5, 2.0), (0, 0, 2), 4, 90, (.86, .92, 1))
cam = bpy.data.cameras.new("cam"); co = bpy.data.objects.new("cam", cam); scene.collection.objects.link(co); scene.camera = co; cam.lens = 70; cam.sensor_fit = "VERTICAL"; cam.sensor_height = 24; cam.dof.use_dof = True

# --- La plante ----------------------------------------------------------------
LMAX = 3.95
def path(s, g, sway):
    s = np.asarray(s, float); k = np.minimum(1, s / .45)
    x = .215 * np.sin(2.15 * s + .2) * k; y = -.225 - .05 * np.cos(2.15 * s * 1.7); z = s * .95 + .05
    free = np.clip((s - (g - .75)) / .75, 0, 1) ** 2 * min(1, g / 1.3)
    return np.stack([x + free * .17 * math.sin(sway), y - free * .16 * (1 + .4 * math.cos(sway * 1.3)), z - free * .10], -1)
NODES = [(.34 + .375 * i, 1 if i % 2 else -1) for i in range(10)]
STEM = srgb("4c7528"); STEM_Y = srgb("8fb04a")
FS = 2.33   # hauteur du rameau fleuri

def build(f):
    for ob in dyn:
        me = ob.data; bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)
    dyn.clear(); rng = np.random.default_rng(1000 + f); w = float(ss(59, 79, f)); f = min(f / 57, 1) * 107 + max(0, f - 57) * .05
    g = mix(.06, LMAX, (f / 66) ** 1.12 if f < 66 else 1) + (.0016 * (f - 66) if f > 66 else 0); g = min(g, LMAX + .05)
    if f < 66: g += rng.normal(0, .008)
    sway = f * .21; s = np.linspace(0, g, max(10, int(g * 34))); pts = path(s, g, sway)
    back = g - s; r = .058 * np.clip(back / .55, 0, 1) ** .55 * (1 - .05 * s) + .007
    for ns, _ in NODES: r = r * (1 + .16 * np.exp(-((s - ns) / .035) ** 2))
    tube("liane", pts, r, mix(STEM_Y, STEM, np.clip(back / .9, 0, 1)[:, None]), M_STEM, 20)
    at = lambda q: path(q, g, sway)
    for i, (ns, sd) in enumerate(NODES):
        if g < ns + .03: continue
        o = float(ss(0, 1.25, g - ns)) if f < 66 else float(ss(0, 1.25, g - ns + (f - 66) * .022)); size = (.62, .74, .86, .9, .92, .86, .9, .84, .72, .6)[i]
        az = (.25, .45, .15, .4, .1, .5, -.1, .35, .3, .3)[i]
        leaf(at(ns) + V(sd * .03, -.02, 0), sd, size, max(o, .03), rng, az, (48, 58, 44, 56, 50, 40, 46, 54, 50, 50)[i])
        rt = float(ss(.25, 1.1, g - ns))   # racines aériennes qui s'accrochent
        if rt > .05:
            a = at(ns); b = V(-sd * .17, -.05, a[2] - .05 - .03 * (i % 3)); q = bez(a, a + V(-sd * .07, -.05, .01), b + V(0, -.09, .03), b, 12); m = max(3, int(12 * rt)); tube("racine", q[:m], np.linspace(.015, .009, m), srgb("a8a06a"), M_STEM, 8)
    tip = at(g); T = unit(at(g) - at(g - .06)); # pousse terminale
    leaf(tip - T * .05, -NODES[min(len(NODES) - 1, max(0, int((g - .34) / .375)))][1], .30, .16, rng, .5, 30)

    # Le rameau fleuri
    rf = float(ss(48, 74, f))
    if rf > .01:
        a = at(FS); end = a + V(-.13, -.44, .10) * rf; ax = bez(a, a + V(-.02, -.16, .04) * rf, end - V(-.02, -.14, 0) * rf, end, 16)
        tube("rameau", ax, np.linspace(.036, .028, 16) * mix(.5, 1, rf), mix(STEM_Y, STEM, .6), M_STEM, 16)
        main = float(ss(74, 99, f)); main = main + .012 * math.sin(f) * (main > .9); buds = [
            (1.0, V(.07, -.24, .05), V(.10, -.97, .12), 1.16, main, 0),
            (.86, V(-.30, -.05, .20), V(-.62, -.42, .66), .80, .05 + .30 * float(ss(88, 107, f)), 6),
            (.80, V(.27, .02, .27), V(.52, -.40, .78), .68, .03 + .05 * float(ss(92, 107, f)), 9),
            (.93, V(-.25, -.08, -.17), V(-.60, -.52, -.55), .60, .02, 12), (.97, V(.0, -.05, .30), V(-.05, -.42, .92), .50, .0, 14)]
        for u, off, A, S, o, late in buds:
            k = float(ss(54 + late, 80 + late * .6, f))
            if k < .03: continue
            p0 = ax[int(u * 15)]; A = unit(A + rng.normal(0, .008, 3)); p = p0 + off * mix(.25, 1, k); L = np.linalg.norm(off) * mix(.25, 1, k)
            stalk = bez(p0, p0 + unit(off) * L * .35, p - A * L * .5, p - A * .012, 16); girth = np.linspace(.019, .030 * S ** .5, 16) * mix(.5, 1, k); tint = mix(STEM_Y, P_BUD, .5)
            # Nouée, la fleur se referme et sèche au bout de l'ovaire, qui devient la gousse.
            pw = float(ss(0, .9, w * 1.12 - .008 * late)); q = ss(0, 1, pw)
            if pw > 0:
                fan = V(off[0] * .85 + (.10 if late == 14 else 0), -.16 + off[1] * .25, 0); Lp = (1.12, .98, .90, .80, .68)[(0, 6, 9, 12, 14).index(late)]
                hang = bez(p0, p0 + unit(fan + V(0, 0, .10)) * .16, p0 + fan * .9 + V(0, 0, -.30 * Lp), p0 + fan * (1.05 + .3 * math.sin(late + 1)) + V(.05 * math.cos(late * 1.7), -.03, -Lp), 16)
                stalk = mix(stalk, hang, q); ut = np.linspace(0, 1, 16)
                body = .017 + .027 * ss(.10, .34, ut) * (1 - .45 * ss(.80, 1, ut)); girth = mix(girth, body, q); tint = mix(tint, srgb("5f8a2e"), q)
                p = stalk[-1]; A = unit(mix(A, unit(stalk[-1] - stalk[-2]), q)); o = o * (1 - .96 * ss(0, .6, pw)) + .10 * float(ss(.5, 1, pw)); S = S * mix(1, .24, float(ss(.1, .95, pw)))
            tube("gousse", stalk, girth, tint, M_STEM, 14)
            flower(p, A, S * mix(.25, 1, k), o, rng, float(ss(.05, .7, pw)))

    # Caméra et lumière, déplacées d'un cran à chaque image
    c = float(ss(44, 98, f)); tgt = mix(V(.02, -.1, 1.86), V(-.17, -.72, 2.30) if RY > RX else V(-.03, -.72, 2.36), c) + V(.06, 0, -.34 if RY > RX else -.50) * w; d = mix(*((13.6, 8.6) if RY > RX else (12.6, 6.0)), c) + (0 if RY > RX else 1.1 * w)
    loc = tgt + V(mix(.5, -.25, c), -1, mix(.10, .09, c)) * V(1, d, d); co.location = loc.tolist(); co.rotation_euler = (Vector(tgt) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    cam.dof.focus_distance = float(np.linalg.norm(loc - mix(V(0, -.3, 1.9), V(-.04, -1.0, 2.42), c))); cam.dof.aperture_fstop = mix(.9, .42, c)
    sun = math.sin(f * .33) * (1 - .8 * c); key.location = (-3.4 + 1.1 * sun, -3.2, 5.6 - .5 * abs(sun)); key.rotation_euler = (Vector((0, 0, 2)) - key.location).to_track_quat("-Z", "Y").to_euler()
    key.data.energy = 420 * (1 + rng.normal(0, .018)) * (1 + .05 * sun)

# --- Rendu ---------------------------------------------------------------------
scene.render.engine = "CYCLES"; p = bpy.context.preferences.addons["cycles"].preferences; p.compute_device_type = "OPTIX"; p.refresh_devices()
for d in p.devices: d.use = d.type == "OPTIX"
c = scene.cycles; c.device = "GPU"; c.samples = SPP; c.use_denoising = True; c.denoiser = "OPENIMAGEDENOISE"; c.denoising_use_gpu = True; c.use_adaptive_sampling = True; c.adaptive_threshold = .02; c.max_bounces = 8; c.caustics_reflective = c.caustics_refractive = False
scene.render.use_persistent_data = False; scene.render.resolution_x, scene.render.resolution_y = RX, RY; scene.view_settings.view_transform = "AgX"; scene.view_settings.look = "AgX - Medium High Contrast"; scene.view_settings.exposure = .25
scene.render.image_settings.file_format = "PNG"
for f in FRAMES:
    import time; t0 = time.time(); build(f); t1 = time.time(); scene.render.filepath = f"{OUT}/v{f:03d}.png"; bpy.ops.render.render(write_still=True); print("IMAGE", f, f"{t1 - t0:.1f}s + {time.time() - t1:.1f}s", flush=True)
