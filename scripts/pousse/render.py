"""Film accéléré : des gousses de vanille vertes qui grandissent sur la liane (« Attendre, 8 à 9 mois »).

    python render.py <portrait|paysage> <première> <dernière> <total> <dossier> [echelle] [echantillons]

Unité : le centimètre. tex.npz (fait par textures.py à partir de la vraie photo) doit être à côté du script.
Chaque image ne dépend que de son numéro : on peut s'arrêter, reprendre, ou partager le calcul.
"""
import os, sys, math
import bpy
import numpy as np
from mathutils import Vector

FMT, FIRST, LAST, TOTAL, OUT = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]), os.path.abspath(sys.argv[5])
SCALE = float(sys.argv[6]) if len(sys.argv) > 6 else 1.
SPP = int(sys.argv[7]) if len(sys.argv) > 7 else 192
RX, RY = ((1080, 1920) if FMT == "portrait" else (1920, 1080)); RX, RY = int(RX * SCALE) // 2 * 2, int(RY * SCALE) // 2 * 2
os.makedirs(OUT, exist_ok=True)
HERE = os.path.dirname(os.path.abspath(__file__))
TEX = {k: v.astype(np.float32) for k, v in np.load(os.path.join(HERE, "tex.npz")).items()}
TAU = 2 * np.pi
LUM = np.array([.2126, .7152, .0722], np.float32)


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def mix(a, b, t): return a + (b - a) * t
def srgb(h):
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]); return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def unit(v): return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12)
def wob(t, seed, cycles=7., n=4):
    """Frémissement doux et déterministe, environ -1 à 1."""
    r = np.random.default_rng(seed)
    return sum(r.uniform(.4, 1) * math.sin(TAU * t * cycles * r.uniform(.3, 1.3) + r.uniform(0, TAU)) for _ in range(n)) / n * 1.3

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene

# ---------------------------------------------------------------- outils

def grid_mesh(name, n, m, closed=False):
    i, j = np.meshgrid(np.arange(n - 1), np.arange(m if closed else m - 1), indexing="ij"); k = (j + 1) % m
    quad = np.stack([i * m + j, i * m + k, (i + 1) * m + k, (i + 1) * m + j], -1).reshape(-1, 4)
    me = bpy.data.meshes.new(name); me.vertices.add(n * m); me.loops.add(quad.size); me.polygons.add(len(quad))
    me.loops.foreach_set("vertex_index", quad.ravel().astype(np.int32)); me.polygons.foreach_set("loop_start", np.arange(0, quad.size, 4, dtype=np.int32))
    me.update(calc_edges=True); me.polygons.foreach_set("use_smooth", np.ones(len(quad), bool)); return me

def set_points(me, pts): me.vertices.foreach_set("co", np.asarray(pts, np.float32).ravel()); me.update()
def set_attr(me, name, data):
    vector = data.shape[-1] == 3 and data.size == 3 * len(me.vertices)
    a = me.attributes.get(name) or me.attributes.new(name, "FLOAT_VECTOR" if vector else "FLOAT", "POINT")
    a.data.foreach_set("vector" if vector else "value", np.asarray(data, np.float32).ravel())
def link(name, data):
    ob = bpy.data.objects.new(name, data); scene.collection.objects.link(ob); return ob

def image(name, a):
    """Tableau linéaire (ligne 0 en haut) -> image Blender flottante."""
    h, w = a.shape[:2]; im = bpy.data.images.new(name, w, h, float_buffer=True, is_data=True)
    px = np.ones((h, w, 4), np.float32); px[..., :3] = a[::-1]; im.pixels.foreach_set(px.ravel()); im.update(); im.pack(); return im

class Nodes:
    def __init__(self, name):
        self.mat = bpy.data.materials.new(name); self.mat.use_nodes = True; self.tree = self.mat.node_tree; self.bsdf = self.tree.nodes["Principled BSDF"]
    def new(self, kind, links=None, **props):
        n = self.tree.nodes.new("ShaderNode" + kind)
        for k, v in props.items(): setattr(n, k, v)
        self.plug(n, links or {}); return n
    def plug(self, node, links):
        for key, v in links.items():
            if isinstance(v, bpy.types.NodeSocket): self.tree.links.new(v, node.inputs[key])
            else: node.inputs[key].default_value = v
    def attr(self, name, out="Fac"): return self.new("Attribute", attribute_name=name).outputs[out]
    def noise(self, vec, scale, detail=6, stretch=(1, 1, 1)):
        mp = self.new("Mapping", {"Vector": vec, "Scale": stretch}); return self.new("TexNoise", {"Vector": mp.outputs[0], "Scale": scale, "Detail": detail}).outputs["Fac"]
    def math(self, op, a, b, clamp=False): return self.new("Math", {0: a, 1: b}, operation=op, use_clamp=clamp).outputs[0]
    def range(self, v, a, b, c, d): return self.new("MapRange", {"Value": v, "From Min": a, "From Max": b, "To Min": c, "To Max": d}).outputs[0]
    def mix(self, f, a, b, kind="MIX"): return self.new("MixRGB", {"Fac": f, "Color1": a, "Color2": b}, blend_type=kind).outputs[0]
    def tex(self, im, uv, ext="EXTEND"): return self.new("TexImage", {"Vector": uv}, image=im, extension=ext, interpolation="Cubic").outputs["Color"]
    def col(self, h): return (*srgb(h), 1)

def calm(r, colour=.5, lo=.45, hi=2.2, gain=1.):
    """Rapport de peau : garde tout le grain, modère les écarts de teinte du JPEG."""
    l = (r @ LUM)[..., None]; out = l * mix(1, np.clip(r / np.maximum(l, 1e-3), .6, 1.5), colour)
    return np.clip(1 + (out - 1) * gain, lo, hi)

# ---------------------------------------------------------------- matières

def skin_image(k, scar):
    """Peau d'une gousse : trois faces prises à de vraies gousses de la photo, arêtes pâles entre elles."""
    r = np.random.default_rng(900 + k); faces = []
    for f in range(3):
        s = calm(TEX["skin%d" % ((k + f * (1 + k % 2)) % 4)], .45)[:, 6:116]
        if r.random() < .5: s = s[::-1]
        if (f + k) % 2: s = s[:, ::-1]
        s = s[60:1220]; s = np.concatenate([s, s[::-1], s])[(q0 := int(r.integers(0, 2000))):q0 + 1280]; faces.append(s)   # miroir : pas de raccord visible
    w = np.ones(110, np.float32); w[:16] = np.linspace(0, 1, 16); w[-16:] = np.linspace(1, 0, 16); w = ss(0, 1, w)[None, :, None]
    a = np.concatenate([1 + (s - 1) * w * .8 for s in faces], 1)
    m = np.zeros((1280, 330, 1), np.float32); cr = np.zeros((1280, 330, 3), np.float32)
    if scar:
        sc = TEX["scar"]; h, x0, y0 = 400, 8, scar
        import_h = np.linspace(0, 399, h).astype(int); patch = sc[import_h]
        edge = (ss(0, 18, np.arange(h)) * ss(h, h - 18, np.arange(h)))[:, None, None]
        k_ = np.clip(patch[..., 3:4] * 1.6, 0, 1) * edge
        x = slice(x0, x0 + 110); pp, kk = patch[:, 9:119, :3], k_[:, 9:119]
        m[y0:y0 + h, x] = kk; cr[y0:y0 + h, x] = mix((pp @ LUM)[..., None], pp, .2) * np.array([1.12, 1, .78]) * 2.3
    return image("peau%d" % k, a.astype(np.float32)), image("croute%d" % k, np.repeat(m, 3, 2)), image("liege%d" % k, cr)

def pod_material(k, scar=0):
    g = Nodes("gousse%d" % k); ims, imc, iml = skin_image(k, scar)
    uv, peau = g.attr("plan", "Vector"), g.attr("peau", "Vector"); age, blanc, ton, arete = g.attr("age"), g.attr("blanc"), g.attr("ton"), g.attr("arete")
    photo, crust = g.tex(ims, uv, "REPEAT"), g.tex(imc, uv, "REPEAT"); crust = g.math("MULTIPLY", crust, g.range(age, .45, .8, 0, 1))
    big = g.noise(peau, .55, 4, (1, 1, .4)); mid = g.noise(peau, 3.2, 6, (1, 1, .35)); fine = g.noise(peau, 26, 5)
    a = g.math("ADD", age, g.math("ADD", g.math("MULTIPLY", g.math("SUBTRACT", big, .5), .35), g.math("MULTIPLY", g.math("SUBTRACT", mid, .5), .10)), True)
    deep = g.new("ValToRGB", {"Fac": a}); e = deep.color_ramp.elements; e.new(.35); e.new(.7)
    for el, (p, c) in zip(e, [(0, "8cae40"), (.35, "66882f"), (.7, "42662a"), (1, "2d4a29")]): el.position, el.color = p, g.col(c)
    gold = g.new("ValToRGB", {"Fac": a}); e = gold.color_ramp.elements; e.new(.5)
    for el, (p, c) in zip(e, [(0, "9dbb48"), (.5, "86a03a"), (1, "60763f")]): el.position, el.color = p, g.col(c)
    colour = g.mix(ton, deep.outputs[0], gold.outputs[0])
    colour = g.mix(g.math("MULTIPLY", arete, g.range(mid, .35, .65, .02, .26)), colour, g.col("9fb866"))
    colour = g.mix(blanc, colour, g.col("dfe6bd"))
    colour = g.mix(g.range(age, 0, .5, .45, 1), colour, photo, "MULTIPLY")
    colour = g.mix(crust, colour, g.mix(1., g.mix(.5, g.tex(iml, uv, "REPEAT"), (.20, .135, .08, 1)), g.col("b09a7c"), "MULTIPLY"))
    # Lenticelles et piqûres noires, rares.
    pit = g.math("MULTIPLY", g.range(g.noise(peau, 7.5, 2, (1, 1, .7)), .775, .80, 0, .8), g.range(age, .3, .7, 0, 1)); colour = g.mix(pit, colour, g.col("1c1a10"))
    colour = g.mix(g.attr("bout"), colour, g.mix(g.range(mid, .35, .65, 0, 1), g.col("2a1a10"), g.col("6a4a2c")))
    lum = g.new("RGBToBW", {"Color": photo}).outputs[0]
    h = g.math("ADD", g.math("ADD", g.math("MULTIPLY", lum, .55), g.math("MULTIPLY", fine, .25)), g.math("MULTIPLY", crust, 2.2))
    bump = g.new("Bump", {"Height": h, "Distance": .028, "Strength": .17})
    rough = g.math("ADD", g.math("ADD", g.range(age, 0, 1, .40, .50), g.math("MULTIPLY", g.math("SUBTRACT", mid, .5), .35)), g.math("MULTIPLY", g.math("SUBTRACT", lum, 1), .25))
    g.plug(g.bsdf, {"Base Color": colour, "Normal": bump.outputs[0], "Roughness": g.math("MAXIMUM", rough, .25), "IOR": 1.42, "Specular IOR Level": .42,
                    "Subsurface Weight": g.range(age, 0, 1, .30, .14), "Subsurface Radius": (.5, 1.0, .18), "Subsurface Scale": .16})
    return g.mat

ENDS = (ss(0, .05, np.linspace(0, 1, 1536)) * ss(1, .88, np.linspace(0, 1, 1536)))[:, None, None]
IMG_LEAF = {k: image("feuille" + k, 1 + ENDS * (-1 + calm(TEX["leaf" + k], c, .35, 2.6, gn))) for k, c, gn in (("A", .5, 1.3), ("B", .6, 1.15), ("C", .35, 1.1))}
def leaf_material(kind, hue, young=0., rough=.36, dust=0.):
    g = Nodes("feuille"); uv, peau = g.attr("plan", "Vector"), g.attr("peau", "Vector")
    photo = g.tex(IMG_LEAF[kind], uv); big = g.noise(peau, .22, 4); vein = g.noise(peau, 1., 5, (5.5, .22, 1)); cell = g.noise(peau, 5, 5, (1, .8, 1))
    base = g.mix(g.range(big, .35, .65, 0, 1), g.col(hue[0]), g.col(hue[1]))
    base = g.mix(g.attr("jeune"), base, g.col("9cc043")); base = g.mix(1., base, photo, "MULTIPLY")
    base = g.new("HueSaturation", {"Color": base, "Value": g.range(vein, .3, .7, .84, 1.16)}).outputs[0]
    base = g.mix(g.math("MULTIPLY", g.attr("bord"), g.range(cell, .35, .7, .05, .5)), base, g.col("a9bd7c"))
    if dust: base = g.mix(g.math("MULTIPLY", g.range(g.noise(peau, 1.3, 8), .48, .72, 0, 1), dust), base, g.col("8d958c"))
    lum = g.new("RGBToBW", {"Color": photo}).outputs[0]
    h = g.math("ADD", g.math("ADD", g.math("MULTIPLY", lum, .5), g.math("MULTIPLY", vein, .9)), g.math("MULTIPLY", cell, .22))
    bump = g.new("Bump", {"Height": h, "Distance": .05, "Strength": .32})
    r = g.math("ADD", g.math("ADD", rough, g.math("MULTIPLY", g.math("SUBTRACT", lum, 1), .30)), g.math("MULTIPLY", g.math("SUBTRACT", big, .5), .25))
    g.plug(g.bsdf, {"Base Color": base, "Normal": bump.outputs[0], "Roughness": g.math("MAXIMUM", r, .2), "Specular IOR Level": .5, "IOR": 1.45,
                    "Subsurface Weight": .10, "Subsurface Radius": (.5, 1, .15), "Subsurface Scale": .1})
    tr = g.new("BsdfTranslucent", {"Color": g.mix(1., base, (1.25, 1.35, .5, 1), "MULTIPLY"), "Normal": bump.outputs[0]})
    mx = g.new("MixShader", {0: mix(.10, .30, young), 1: g.bsdf.outputs[0], 2: tr.outputs[0]}); g.plug(g.tree.nodes["Material Output"], {"Surface": mx.outputs[0]}); return g.mat

def stem_material(name, c0, c1, c2, rough=.42, bump_=.35):
    g = Nodes(name); peau = g.attr("peau", "Vector"); streak = g.noise(peau, 6, 7, (1, 1, .06)); blot = g.noise(peau, .8, 6, (1, 1, .5)); fine = g.noise(peau, 22, 6, (1, 1, .6))
    r = g.new("ValToRGB", {"Fac": g.math("ADD", g.math("MULTIPLY", streak, .5), g.math("MULTIPLY", blot, .5))}); e = r.color_ramp.elements; e.new(.5)
    for el, (p, c) in zip(e, [(.33, c0), (.5, c1), (.67, c2)]): el.position, el.color = p, g.col(c)
    col = g.mix(g.attr("brun"), r.outputs[0], g.mix(g.range(fine, .35, .65, 0, 1), g.col("2b1a10"), g.col("7d5b3c")))
    fleck = g.range(g.noise(peau, 13, 3), .66, .72, 0, .35); col = g.mix(fleck, col, g.col("b9c38d"))
    b = g.new("Bump", {"Height": g.math("ADD", streak, g.math("MULTIPLY", fine, .5)), "Distance": .04, "Strength": bump_})
    g.plug(g.bsdf, {"Base Color": col, "Normal": b.outputs[0], "Roughness": g.math("ADD", rough, g.math("MULTIPLY", g.math("SUBTRACT", fine, .5), .3)), "Subsurface Weight": .15, "Subsurface Radius": (.5, 1, .2), "Subsurface Scale": .15}); return g.mat

def dry_material():
    g = Nodes("fleur seche"); peau, sec = g.attr("peau", "Vector"), g.attr("sec"); n = g.noise(peau, 2.5, 7, (1, 1, .5)); f = g.noise(peau, 1, 7, (16, 1.2, 1))
    fresh = g.mix(n, g.col("cfc67c"), g.col("a58a3c")); old = g.mix(g.range(n, .35, .65, 0, 1), g.col("20120c"), g.col("7a5233"))
    col = g.mix(g.math("ADD", sec, g.math("MULTIPLY", g.math("SUBTRACT", n, .5), 1.3), True), fresh, old)
    col = g.new("HueSaturation", {"Color": col, "Value": g.range(f, .3, .7, .6, 1.35)}).outputs[0]
    b = g.new("Bump", {"Height": f, "Distance": .03, "Strength": .7}); g.plug(g.bsdf, {"Base Color": col, "Normal": b.outputs[0], "Roughness": .52, "Specular IOR Level": .4})
    tr = g.new("BsdfTranslucent", {"Color": col}); mx = g.new("MixShader", {0: .42, 1: g.bsdf.outputs[0], 2: tr.outputs[0]}); g.plug(g.tree.nodes["Material Output"], {"Surface": mx.outputs[0]}); return g.mat

M_STEM = stem_material("liane", "38591f", "4f772c", "6b9140"); M_OLD = stem_material("vieille liane", "1c331a", "2a4525", "3c5b33")
M_RACH = stem_material("rachis", "54782c", "75963c", "93ad52", .5, .6); M_ROOT = stem_material("racine", "6d7350", "8b8d66", "a9a581", .8, .9); M_DRY = dry_material()

# ---------------------------------------------------------------- tubes

def spline(P, n):
    """Catmull-Rom centripète échantillonné à pas égal."""
    P = np.asarray(P, float); P = np.vstack([2 * P[0] - P[1], P, 2 * P[-1] - P[-2]]); out = []
    for i in range(1, len(P) - 2):
        u = np.linspace(0, 1, 60, endpoint=i == len(P) - 3)[:, None]; a, b, c, d = P[i - 1:i + 3]
        out.append(.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u ** 2 + (3 * b - a - 3 * c + d) * u ** 3))
    p = np.vstack(out); s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(p, axis=0), axis=1))]; q = np.linspace(0, s[-1], n)
    return np.stack([np.interp(q, s, p[:, k]) for k in range(3)], -1), q

def frames(P, ref):
    """Repère transporté le long de l'axe, sans torsion."""
    T = unit(np.gradient(P, axis=0)); U = np.zeros_like(P); u = unit(np.asarray(ref, float) - T[0] * np.dot(ref, T[0]))
    for i in range(len(P)): u = unit(u - T[i] * u.dot(T[i])); U[i] = u
    return T, U, np.cross(T, U)

def tube(name, P, R, mat, m=40, ref=(0, -1, 0), me=None, s=None, brown=None, seed=0):
    P = np.asarray(P, float); n = len(P); T, U, W = frames(P, ref); th = np.linspace(0, TAU, m, endpoint=False); R = np.asarray(R); R = R if R.ndim == 2 else R[:, None]
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(P, axis=0), axis=1))] if s is None else s
    if me is None:
        me = grid_mesh(name, n, m, True); me.materials.append(mat); link(name, me)
        set_attr(me, "peau", np.stack([np.repeat(np.cos(th)[None], n, 0) * .55 + seed, np.repeat(np.sin(th)[None], n, 0) * .55, np.repeat(s[:, None], m, 1)], -1))
        set_attr(me, "brun", np.repeat((np.zeros(n) if brown is None else brown)[:, None], m, 1)[..., None])
    set_points(me, P[:, None] + R[..., None] * (U[:, None] * np.cos(th)[None, :, None] + W[:, None] * np.sin(th)[None, :, None])); return me

# ---------------------------------------------------------------- décor fixe : liane, rachis, vieilles tiges

r0 = np.random.default_rng(12)
NODE = np.array([4.0, 2.5, 2.6]); HEAD = np.array([-1.7, .2, 7.9])
def vine(P, r, mat, nodes, seed):
    p, s = spline(P, 420); w = np.random.default_rng(seed); th = np.linspace(0, TAU, 56, endpoint=False)[None]
    R = r * (1 + .03 * np.sin(s * .9 + 1) + .015 * np.sin(s * 2.3))[:, None] * (1 + .03 * np.cos(2 * th + .15 * s[:, None]) + .012 * np.cos(5 * th + .1 * s[:, None]))
    brown = np.zeros(len(s))
    for z in nodes:
        k = int(np.argmin(np.linalg.norm(p - z, axis=1))); R = R + r * .17 * np.exp(-((s - s[k]) / .33) ** 2)[:, None] - r * .05 * np.exp(-((s - s[k] - .25) / .05) ** 2)[:, None]
        brown += .75 * np.exp(-((s - s[k] - .25) / .05) ** 2)
    return tube("liane", p, R, mat, 56, s=s, brown=brown, seed=seed)
vine([(-1.2, 3.2, 24), (.1, 3.1, 17), (1.5, 2.9, 10.5), (3.25, 2.7, 5), tuple(NODE), (4.9, 2.6, 0), (6.9, 2.9, -6), (7.6, 3.2, -12), (7.9, 3.4, -22)], .60, M_STEM, [NODE, np.array([7.6, 3.2, -12])], 1)
vine([(-14, 7, 20), (-9, 6, 13), (-5, 5.5, 8.5), (-1, 5.5, 4), (2, 6, -4), (3, 7, -22)], .55, M_OLD, [np.array([-5, 5.5, 8.5])], 2)
vine([(9, 9, 24), (10.5, 8.5, 10), (10, 8, 0), (12, 8, -24)], .6, M_OLD, [np.array([10, 8, 0])], 3)

# Le rachis : court, charnu, bractées et cicatrices ; il sort derrière la liane.
pr, sr = spline([(1.4, 3.0, 10.9), (.3, 1.9, 9.9), (-.7, .7, 8.9), tuple(HEAD + [.12, .05, .1]), tuple(HEAD + [-.25, -.1, .75]), tuple(HEAD + [-.3, -.15, 1.35])], 220)
q = sr / sr[-1]; th = np.linspace(0, TAU, 48, endpoint=False)[None]
Rr = (mix(.34, .46, ss(.1, .6, q)) * (1 - .55 * ss(.86, 1, q)))[:, None] * (1 + .10 * np.sin(sr * 5.2 + .5)[:, None] * np.cos(th * 2 + sr[:, None] * 2.3) + .05 * np.cos(5 * th + sr[:, None] * 3)); Rr[-3:] *= np.array([.8, .5, .05])[:, None]
tube("rachis", pr, Rr, M_RACH, 48, s=sr, brown=ss(.90, .97, q) * .9)
def bract(pos, d, size, old, seed):
    """Petite écaille charnue, sèche au bout."""
    r = np.random.default_rng(seed); nu, nv = 22, 15; u, v = np.linspace(0, 1, nu)[:, None], np.linspace(-1, 1, nv)[None]
    d = unit(np.asarray(d, float)); side = unit(np.cross(d, (0, .2, 1.))); up = np.cross(side, d)
    w = size * .42 * np.sin(np.pi * (u * .9 + .1)) ** .7 * (1 - .5 * u); a = v * 1.25; curl = .45 * size * u ** 2
    P = pos + d * (u * size * (1 - .1 * v ** 2))[..., None] + side * (w * np.sin(a))[..., None] + up * (-w * (np.cos(a) - .3) * .9 + curl + .03 * size * np.sin(7 * u + 5 * v + seed))[..., None]
    me = grid_mesh("bractee", nu, nv); set_points(me, P); me.materials.append(M_RACH); ob = link("bractee", me); m = ob.modifiers.new("e", "SOLIDIFY"); m.thickness = .05; m.offset = 0; s = ob.modifiers.new("d", "SUBSURF"); s.levels = s.render_levels = 1
    set_attr(me, "peau", np.stack([np.repeat(v, nu, 0) * .3 + seed, np.zeros((nu, nv)), np.repeat(u, nv, 1) * size], -1)); set_attr(me, "brun", np.repeat(np.clip(ss(1 - old, 1.05, u), 0, 1), nv, 1)[..., None])

# ---------------------------------------------------------------- les gousses

NS, NT, NA = 300, 90, 64
# décalage (x, y) de la partie pendante par rapport au rachis, longueur, inclinaison finale, teinte (0 profond, 1 doré)
LAY = [(-4.5, .9, 15.2, 20, .25), (-2.9, -.6, 11.2, 9, .62), (-1.7, -1.5, 13.3, -3, .62), (-.25, -1.15, 15.2, 2, .12), (1.1, -1.25, 14.9, 4, .05), (2.45, -.6, 13.4, 10, .15),
       (2.95, .12, 11.0, 4, .0), (-3.5, 1.6, 13.2, 7, .22), (-2.3, 1.35, 16.4, 2, .5), (.6, .9, 12.4, -5, .18)]

class Pod:
    def __init__(self, i, lay):
        self.i, (x, y, self.L, tilt, self.ton) = i, lay; r = self.r = np.random.default_rng(300 + i)
        self.x, self.y = x, y; self.reach = math.hypot(x, y); self.az = math.atan2(y, x)
        self.girth = r.uniform(.62, .73); self.delay = [.04, .0, .09, .02, .12, .06, .08, .08, .03, .11][i]; self.pace = r.uniform(.82, .85)
        self.len0 = r.uniform(3.6, 5.0); self.e0 = math.radians(r.uniform(24, 46)); self.young = math.radians(-60 if i == 6 else r.uniform(-34, 8)); self.tilt = math.radians(tilt)
        self.root = self.attach(i); self.rise = mix(-45, 14, ss(.8, 4.2, self.reach)) + r.uniform(-14, 14); self.bow = r.normal(0, 1, 2) * (.016, .018); self.bow[1] = {8: -.06, 3: -.01, 1: .012}.get(i, self.bow[1]); self.sway = [(r.uniform(.25, .7), r.uniform(0, TAU), r.normal(0, .035)) for _ in range(3)]
        self.lo, self.hi = .2, 9.
        for _ in range(40):   # longueur d'arche qui amène la gousse à sa place
            m = (self.lo + self.hi) / 2; far = np.interp(7., np.linspace(0, self.L, NA), np.hypot(*(self.axis_free(1., self.L, m)[:, :2] - self.root[:2]).T))
            if far < self.reach: self.lo = m
            else: self.hi = m
        self.lam = self.lo
        s, t = np.linspace(0, 1, NS), np.linspace(0, TAU, NT, endpoint=False); self.u, self.th = s, t; S, T = np.meshgrid(s * self.L, t, indexing="ij")
        w = lambda k, f: sum(r.normal(0, 1) * np.sin(S * r.uniform(.3, 1) * f + r.integers(0, 3) * T + r.uniform(0, TAU)) for _ in range(5)) * k
        self.turn = [.5, -.75, .9, -.55, .75, -.9, 2.9, .3, -.4, 1.1][i]; tw = self.turn + .25 * np.sin(s * 2.2 + r.uniform(0, 6))[:, None]; self.T3 = T - tw
        d = (self.T3 + np.pi / 3) % (TAU / 3) - 0; d = np.minimum(d, TAU / 3 - d); self.ridge = np.exp(-(d / .075) ** 2); self.ridge_w = np.exp(-(d / .26) ** 2)
        self.lump = w(.012, 1.1) + w(.006, 3.5); self.groove = np.exp(-((d - .24) / .07) ** 2)
        me = self.me = grid_mesh("gousse", NS, NT, True); me.materials.append(pod_material(i, {5: 420}.get(i, 0))); link("gousse", me)
        set_attr(me, "ton", np.full((NS, NT, 1), self.ton))

    def attach(self, i):
        h = [.15, .0, -.35, -.50, -.45, -.05, .25, .3, .10, -.55][i] - .15
        d = np.array([math.cos(self.az), math.sin(self.az), 0]); return HEAD + np.array([-.08, 0, h]) + d * .26

    def grow(self, t):
        x = (t - self.delay) / (self.pace * .94); return float(min(1., 0. if x < 0 else x * x / .2 if x < .1 else x - .05))   # départ sans à-coup

    def axis_free(self, g, L, lam):
        s = np.linspace(0, L, NA); d = float(ss(.0, .62, g)); eh = mix(self.young, -math.pi / 2 + self.tilt, d); e0 = mix(self.e0, math.radians(self.rise), d)
        k = 1 - np.exp(-(s / mix(2.2, max(lam, .2), d)) ** 1.7); e = e0 + (eh - e0) * k + self.bow[0] * (s - 6) * d
        a = self.az + sum(c * np.sin(w * s + p) for w, p, c in self.sway) * 1.6 * (1 if g < 2 else 0); st = s[1]
        v = np.stack([np.cos(e) * np.cos(a), np.cos(e) * np.sin(a), np.sin(e)], -1); P = np.zeros((NA, 3)); P[1:] = np.cumsum((v[1:] + v[:-1]) / 2, 0) * st; z = np.clip(s / self.L - .25, 0, 1); P[:, 0] += d * self.L * self.bow[1] * (3.2 * z * z - .5 * np.sin(s * .55 + self.i)* z); return P + self.root

    def state(self, t):
        """Longueur presque finale vers 40 % de la croissance, puis épaississement, puis couleur."""
        g = self.grow(t); L = mix(self.len0, self.L, 1 - (1 - ss(-.12, .74, g)) / (1 - ss(-.12, .74, 0)) if g < 1 else 1); R = mix(.20, self.girth, .35 * ss(.05, .7, g) + .65 * ss(.25, 1.1, g) / ss(.25, 1.1, 1)); return g, L, R

    def radius(self, g, L, R):
        s = self.u * L; neck = 1 - mix(.42, .58, g) * np.exp(-(s / mix(1.2, 3.0, g)) ** 1.3)
        end = mix(1, .66, ss(.74, 1.02, self.u) ** 1.3) * mix(1, ss(-.1, .5, self.u), .35 * (1 - g))
        rim = 1 + .035 * np.exp(-((s - L + .10) / .07) ** 2) - .05 * np.exp(-((s - L + .28) / .10) ** 2)
        cap = np.sqrt(np.clip(1 - np.clip((s - L + .07) / .07, 0, 1) ** 2, .0, 1)); base = 1 + .35 * np.exp(-(s / .22) ** 2)
        return R * neck * end * rim * np.maximum(cap, .02) * base

    def pose(self, t, P):
        g, L, R = self.state(t); u_ = np.linspace(0, 1, NA); A = np.stack([np.interp(self.u, u_, P[:, k]) for k in range(3)], -1)
        for _ in range(3): A[1:-1] = (A[:-2] + 2 * A[1:-1] + A[2:]) / 4   # enlève les facettes
        ker = np.hanning(13); ker /= ker.sum(); E = np.vstack([2 * A[0] - A[6:0:-1], A, 2 * A[-1] - A[-2:-8:-1]]); A = np.stack([np.convolve(E[:, k], ker, "valid") for k in range(3)], -1)
        Tn, U, W = frames(A, (0, -1, 0) if abs(math.sin(self.az)) < .9 else (.2, 0, 1.)); r = self.radius(g, L, R)[:, None]; m = ss(.1, .8, g); tip = (ss(0, .08, self.u) * ss(1, .97, self.u))[:, None]
        r = r * (1 + tip * (.085 * m * np.cos(3 * self.T3) + .018 * m * np.cos(6 * self.T3) + mix(.006, .015, m) * self.ridge - .008 * m * self.groove + self.lump * mix(.5, 1, m)))
        fray = ss(.985, .997, self.u)[:, None] * (.03 * np.sin(2 * self.th + self.i) + .018 * np.sin(5 * self.th + 2 * self.i) + .012 * np.sin(13 * self.th)); r = r * (1 + fray); A = A[:, None] + Tn[:, None] * (fray * R * 1.3)[..., None]; A0 = A[:, 0]
        set_points(self.me, A + r[..., None] * (U[:, None] * np.cos(self.th)[None, :, None] + W[:, None] * np.sin(self.th)[None, :, None]))
        s = self.u * L; full = lambda a: np.repeat(np.asarray(a)[:, None], NT, 1)[..., None]
        set_attr(self.me, "peau", np.stack([np.cos(self.T3) * .6 + self.i * 7, np.sin(self.T3) * .6, full(self.u * self.L)[..., 0]], -1))
        set_attr(self.me, "plan", np.stack([self.T3 / TAU, full(1 - self.u)[..., 0], np.zeros((NS, NT))], -1))
        age = float(.4 * ss(.1, .7, g) + .6 * ss(.35, 1.1, g) / ss(.35, 1.1, 1)); set_attr(self.me, "age", full(np.clip(age + .14 * (self.u - .5) * (1 - age) * 2 - .22 * ss(.8, 1, self.u) - .18 * (1 - ss(0, .12, self.u)), 0, 1)))
        set_attr(self.me, "blanc", full(mix(.85, .10, ss(.0, .6, g)) * np.exp(-(s / mix(1.3, .9, g)) ** 2) + .25 * (1 - g) * np.exp(-((L - s) / .5) ** 2)))
        set_attr(self.me, "arete", (self.ridge * tip * mix(.15, 1, m))[..., None]); set_attr(self.me, "bout", full((.35 * ss(L - .45, L - .12, s) + .6 * ss(L - .17, L - .06, s))))
        return A0[-1], Tn[-1], U[-1], g, r

PODS = [Pod(i, l) for i, l in enumerate(LAY)]
for k, p in enumerate(PODS):
    d = p.root - HEAD; bract(p.root - d * .25 - np.array([0, 0, .22]), (d[0], d[1], -.10), .42 + .12 * (k % 3), .25 + .5 * (k % 2), k)
for k in range(5): a = k * 2.4; bract(HEAD + [-.3, -.12, .75 + .12 * k], (math.cos(a), math.sin(a), .9), .55 - .05 * k, .9 if k > 2 else .45, 40 + k)

def untangle(axes, radii):
    """Écarte doucement les gousses qui se toucheraient : un déplacement lisse le long de chacune, sans la tordre."""
    n = len(axes); free = np.stack(axes); D_ = np.zeros_like(free); R = np.stack(radii); a = np.arange(NA); hold = ss(2, 20, a)[None, :, None]
    w = 17; ker = np.hanning(2 * w + 3)[1:-1]; ker /= ker.sum()
    for it in range(90):
        X = free + D_; push = np.zeros_like(X)
        for i in range(n):
            for j in range(i + 1, n):
                D = X[i][:, None] - X[j][None]; d = np.linalg.norm(D, axis=-1) + 1e-6; over = np.clip(R[i][:, None] + R[j][None] + .02 - d, 0, None)
                if not over.any(): continue
                for q, ax, sg in ((i, 1, 1.), (j, 0, -1.)):
                    k = over.argmax(ax); o, v = (over[a, k], D[a, k] / d[a, k][:, None]) if ax else (over[k, a], D[k, a] / d[k, a][:, None]); v = v * [1, 1, 0]; push[q] += sg * v * o[:, None] * .5
        pad = np.pad(push * hold, ((0, 0), (w, w), (0, 0)), mode="edge"); D_ = D_ * .995 + 1.3 * np.einsum("iqkc,q->ikc", np.stack([pad[:, q:q + NA] for q in range(2 * w + 1)], 1), ker) * hold
    return free + D_

# ---------------------------------------------------------------- fleurs fanées au bout des gousses

class Dry:
    def __init__(self, i):
        r = self.r = np.random.default_rng(700 + i); self.parts = []; self.fall = [.40, .46, None, .30, .52, .36, None, .44, .33, .5][i]; self.size = r.uniform(2.3, 3.1)
        for k in range(6):
            nu, nv = 44, 17; me = grid_mesh("petale sec", nu, nv); me.materials.append(M_DRY); ob = link("petale sec", me); self.parts.append((me, ob, k, r.uniform(0, TAU, 6), r.uniform(.7, 1.1), r.uniform(-1, 1, 3)))
            u, v = np.meshgrid(np.linspace(0, 1, nu), np.linspace(-1, 1, nv), indexing="ij"); set_attr(me, "peau", np.stack([v * .5 + i * 3, u * 0 + k * 5, u * 3], -1))
            m = ob.modifiers.new("e", "SOLIDIFY"); m.thickness = .018; m.offset = 0; m = ob.modifiers.new("d", "SUBSURF"); m.levels = m.render_levels = 1
    def pose(self, t, P, T, U, g, R):
        W = np.cross(T, U); dry = float(ss(-.03, .22, t)); small = mix(1.12, .80, ss(.05, .4, t)); stay = self.fall is None
        if stay: small *= mix(1, .30, ss(.3, .62, t))
        q = 0. if stay else max(0., (t - self.fall) / .035); gone = bool(q > 1.); drop = np.array([.8 * q, -.3 * q, -26 * q * q]) ; S = self.size * small
        down = unit(T * mix(1, .6, dry) + np.array([0, 0, -1.]) * mix(.75, 1.1, dry)); side = unit(U - down * U.dot(down)); w2 = np.cross(down, side)
        if q > 0: a = q * 2.2; down, side = down * math.cos(a) + side * math.sin(a), side * math.cos(a) - down * math.sin(a)
        for me, ob, k, ph, ln, j in self.parts:
            ob.hide_render = gone
            if gone: continue
            nu, nv = 44, 17; u, v = np.meshgrid(np.linspace(0, 1, nu), np.linspace(-1, 1, nv), indexing="ij"); az = k * TAU / 6 + .35 * j[0]; op = mix(.20, .07, dry) * (1 + .5 * j[1])
            e = side * math.cos(az) + w2 * math.sin(az); f = np.cross(down, e); L = S * ln; wid = S * mix(.125, .062, dry) * np.sin(np.pi * np.clip(u * .9 + .1, 0, 1)) ** .7
            tw = (j[1] * 2.6 * u + .3 * np.sin(5 * u + ph[0])) * mix(.4, 1, dry); roll = mix(1.5, 2.5, dry) + .5 * np.sin(6 * u + ph[5]); curl = np.sin(v * roll); deep = np.cos(v * roll)
            crump = .016 * S * (1.3 * np.sin(6 * u + 2 * v + ph[1]) + .8 * np.sin(5 * v + 11 * u + ph[2]) + .45 * np.sin(8 * v + 4 * u + ph[3]) + .35 * np.sin(13 * v - 19 * u + ph[4])) * mix(.75, 1, dry) * ss(0, .15, u)
            out = R * .55 * (1 - u) + L * op * np.sin(u * mix(1.7, 2.6, dry)) + crump; bend = L * mix(.30, .20, dry) * j[2] * u * u
            a, b = wid * curl, wid * .7 * (deep - .5); cx, cy = a * np.cos(tw) - b * np.sin(tw), a * np.sin(tw) + b * np.cos(tw)
            along = L * u * (1 - .18 * u * dry) + .03 * S * np.sin(6 * v + ph[4]) * u
            set_points(me, P + drop - T * .06 + down * along[..., None] + e * (out + cy + bend)[..., None] + f * (cx + .5 * bend)[..., None]); set_attr(me, "sec", np.full((nu, nv, 1), dry))
DRY = [Dry(i) for i in range(len(PODS))]

# ---------------------------------------------------------------- feuilles

class Leaf:
    """Feuille charnue ; son contour et sa peau viennent d'une vraie feuille de la photo."""
    def __init__(self, kind, mat, base, az, size, e0, e1, arch, yaw=0., fold=.35, seed=0, wide=1., nu=120, nv=36):
        self.__dict__.update(kind=kind, base=np.array(base, float), az=math.radians(az), size=size, e0=math.radians(e0), e1=math.radians(e1), arch=arch, yaw=math.radians(yaw), fold=fold, seed=seed, nu=nu, nv=nv)
        r = np.random.default_rng(4000 + seed); self.ph = r.uniform(0, TAU, 8); w = TEX["wid" + kind].astype(float); uu = np.linspace(0, 1, nu); prof = np.interp(uu, np.linspace(0, 1, len(w)), w) * .5 * wide
        ker = np.hanning(35); ker /= ker.sum(); prof = np.convolve(np.pad(prof, 17, mode="edge"), ker, "valid"); self.prof = prof * np.sqrt(ss(-.02, .10, uu)) * np.clip((1 - uu) / .07, 0, 1) ** .7 + .004
        me = self.me = grid_mesh("feuille", nu, nv); me.materials.append(mat); ob = link("feuille", me); m = ob.modifiers.new("e", "SOLIDIFY"); m.thickness = .11; m.offset = 0; m = ob.modifiers.new("d", "SUBSURF"); m.levels = m.render_levels = 1
        U, V = np.meshgrid(uu, np.linspace(-1, 1, nv), indexing="ij"); self.U, self.V = U, V
        set_attr(me, "plan", np.stack([V * .485 + .5, 1 - (U * (.90 if kind == "B" else .94) + .02), U * 0], -1)); set_attr(me, "peau", np.stack([V * size * .18 + seed * 9, U * size, U * 0], -1)); set_attr(me, "bord", (ss(.975, 1, np.abs(V)) * ss(0, .05, U))[..., None]); self.pose(1., 0.)
    def pose(self, o, t):
        """o : 0 roulée et dressée, 1 ouverte et pendante."""
        size = self.size * mix(.16, 1, o ** .9); nu = self.nu; u = np.linspace(0, 1, nu); k = ss(.0, 1., o)
        e0, e1 = mix(math.radians(72), self.e0, k), mix(math.radians(64), self.e1, ss(.15, 1, o)); e = e0 + (e1 - e0) * (1 - np.exp(-(u * self.size / self.arch) ** 1.5)) + math.radians(1.1) * wob(t, self.seed + 50, 9) * u
        e = e + .06 * np.sin(4 * u + self.ph[0]) * u; a = self.az + .10 * np.sin(3 * u + self.ph[1]) + math.radians(1.3) * wob(t, self.seed + 90, 8) * u
        T = np.stack([np.cos(e) * np.cos(a), np.cos(e) * np.sin(a), np.sin(e)], -1); P = self.base + np.r_[np.zeros((1, 3)), np.cumsum((T[1:] + T[:-1]) / 2, 0)] * size / (nu - 1)
        side = np.stack([-np.sin(a), np.cos(a), 0 * a], -1); N = np.cross(T, side); N = N if N[0, 2] > 0 else -N   # dessus de la feuille, même côté sur toute la longueur
        # le limbe se tourne peu à peu vers la lumière
        y = self.yaw * ss(.0, .35, u) * k; side, N = side * np.cos(y)[:, None] + N * np.sin(y)[:, None], N * np.cos(y)[:, None] - side * np.sin(y)[:, None]
        roll = mix(3.0, self.fold, ss(.05, .85, o)) * (1 + .35 * (1 - ss(0, .2, u))); w = self.prof * size * mix(.75, 1, o); V = self.V; be = V * roll[:, None]; R = (w / roll)[:, None]
        wave = size * .010 * np.sin(6.5 * self.U + 1.7 * V + self.ph[2]) * np.abs(V) ** 1.5 + size * .004 * np.sin(15 * self.U + self.ph[3] + 2 * np.sign(V)) * V ** 4
        groove = -size * .008 * np.exp(-(V / .10) ** 2) * (1 - self.U) * o
        set_points(self.me, P[:, None] + side[:, None] * (R * np.sin(be))[..., None] + N[:, None] * (R * (1 - np.cos(be)) * .9 + (wave * o) + groove)[..., None]); set_attr(self.me, "jeune", np.full((nu, self.nv, 1), .85 * (1 - ss(.3, 1, o)) ** 1.0))

DARK, MID, LIGHT = ("1e3526", "2a442f"), ("284427", "355430"), ("5a8730", "6c983a")
mB, mB2, mA, mC = leaf_material("B", DARK, 0, .42, .12), leaf_material("B", MID, .2, .34, .08), leaf_material("A", DARK, .1, .36, .10), leaf_material("C", LIGHT, .8, .36)
# la jeune feuille au nœud de la liane, et la grande feuille sombre derrière la grappe
YAW = float(os.environ.get("YAW", 30))
YOUNG = Leaf("C", mC, NODE + [.25, -.6, .15], -62, 14.5, 25, -80, 1.7, yaw=YAW, fold=.55, seed=1, wide=1.05)
BACK = [Leaf("B", mB, (-2.9, 5.1, 8.8), 172, 22, 5, -84, 2.5, yaw=62, fold=.30, seed=2, wide=.95),
        Leaf("B", mB2, (1.3, 3.1, 11.2), 20, 15, 30, -62, 5, yaw=-35, fold=.4, seed=3),
        Leaf("A", mA, (-2.5, 4.5, 19), 215, 15, 0, -75, 4, yaw=40, fold=.35, seed=4, wide=.8),
        Leaf("B", mB, (7.7, 3.2, -11.6), -160, 16, 30, -62, 8, yaw=-25, fold=.4, seed=5),
        Leaf("A", mA, (10.6, 10.5, 10.5), -165, 18, 20, -80, 4, yaw=-45, fold=.3, seed=6, wide=.8),
        Leaf("B", mB2, (9.8, 8, .5), -140, 17, 20, -78, 4, yaw=-40, fold=.3, seed=7),
        Leaf("B", mB, (-10.5, 13.5, 14.5), -70, 19, 10, -82, 3, yaw=30, fold=.3, seed=8),
        Leaf("B", mB, (1, 15, -3), 195, 20, 5, -65, 6, yaw=-20, fold=.3, seed=10), Leaf("A", mA, (-15, 15, 2), -12, 20, 10, -75, 4, yaw=10, fold=.3, seed=11, wide=.8),
        Leaf("B", mB2, (17, 11, 12), -130, 20, 15, -80, 4, yaw=-30, fold=.3, seed=12), Leaf("B", mB, (-17, 10, 16), -60, 21, 10, -80, 4, yaw=30, fold=.3, seed=13)]
# racine aérienne, à l'opposé de la feuille
pa, sa = spline([tuple(NODE + [.3, .1, 0]), (5.2, 1.9, 3.0), (5.9, 1.7, 2.2), (6.0, 1.8, .6), (6.5, 1.9, -1.2), (6.2, 2.0, -2.6)], 160)
tube("racine", pa, .13 * (1 + .12 * np.sin(sa * 4)) * np.clip((sa[-1] - sa) / .3, .05, 1) ** .5, M_ROOT, 24, s=sa, brown=.5 * ss(.8, 1, sa / sa[-1]))

# ---------------------------------------------------------------- fond : la vraie photo, loin derrière

g = Nodes("photo"); em = g.new("Emission", {"Color": g.tex(image("fond", TEX["fond"] / (1 + 6 * (TEX["fond"] @ LUM)[..., None])), g.attr("plan", "Vector"))}); g.plug(g.tree.nodes["Material Output"], {"Surface": em.outputs[0]}); FOND = em.inputs["Strength"]
me = grid_mesh("fond", 2, 2); hh = 62. if FMT == "portrait" else 48.; ww = hh * 6000 / 3377; xc = -ww * .33 if FMT == "portrait" else 0.; yb = 34.
set_points(me, [[xc - ww / 2, yb, -hh / 2], [xc + ww / 2, yb, -hh / 2], [xc - ww / 2, yb, hh / 2], [xc + ww / 2, yb, hh / 2]]); set_attr(me, "plan", np.array([[0, 0, 0], [1, 0, 0], [0, 1, 0], [1, 1, 0]], float)); me.materials.append(g.mat); ob = link("fond", me)
ob.visible_diffuse = ob.visible_glossy = ob.visible_shadow = ob.visible_transmission = False

# ---------------------------------------------------------------- lumière du jour et appareil

def aim(ob, target): ob.rotation_euler = (Vector(target) - ob.location).to_track_quat("-Z", "Y").to_euler()
def area(name, size, colour):
    d = bpy.data.lights.new(name, "AREA"); d.shape, d.size, d.size_y, d.color = "RECTANGLE", size[0], size[1], colour; return link(name, d)
KEY, SKY, RIM = area("trouee", (22, 30), (1, .97, .90)), area("ciel", (60, 40), (.80, .90, 1)), area("contre", (14, 30), (.86, .95, 1))
world = bpy.data.worlds.new("ombre"); scene.world = world; world.use_nodes = True; BG = world.node_tree.nodes["Background"]; BG.inputs[0].default_value = (.30, .42, .36, 1)
cam = bpy.data.cameras.new("appareil"); CAM = link("appareil", cam); scene.camera = CAM; cam.sensor_fit = "VERTICAL" if FMT == "portrait" else "HORIZONTAL"; cam.sensor_width = cam.sensor_height = 36; cam.lens = 85
cam.dof.use_dof, cam.dof.aperture_fstop, cam.dof.aperture_blades = True, 4.0 / 100, 9

def light(t):
    a = .5 + .5 * wob(t, 1, 5); day = 1 + .09 * wob(t, 2, 8) + .05 * wob(t, 3, 15)
    KEY.location = (-34 + 5 * wob(t, 4, 3), -24, 40 + 3 * wob(t, 5, 4)); aim(KEY, (0, 0, 3)); KEY.data.energy = 62000 * day
    SKY.location = (4, 8, 48); aim(SKY, (0, 2, 0)); SKY.data.energy = 52000 * (1 + .05 * wob(t, 6, 7)); RIM.location = (34, 22, 20); aim(RIM, (1, 0, 2)); RIM.data.energy = 26000 * (1 + .07 * wob(t, 7, 6))
    BG.inputs[1].default_value = .10; FOND.default_value = .60 * (1 + .05 * wob(t, 6, 7))
    d = mix(91, 86, ss(-.25, 1.25, t)) if FMT == "portrait" else mix(108, 102, ss(-.25, 1.25, t)); tx, tz = (-.1, -1.2) if FMT == "portrait" else (.6, .6)
    CAM.location = (tx + mix(-1.2, .6, t), -d, tz + 1.5); aim(CAM, (tx, 0, tz)); cam.dof.focus_distance = d - 1.1

def pose(t):
    st = [p.state(t) for p in PODS]; axes = []
    for p, (g_, L, R) in zip(PODS, st):
        A = p.axis_free(g_, L, p.lam); k = (np.linspace(0, 1, NA) ** 1.5)[:, None]; axes.append(A + k * L * .012 * np.array([wob(t, 200 + p.i, 9), .6 * wob(t, 230 + p.i, 9), 0]))
    X = untangle(axes, [np.interp(np.linspace(0, 1, NA), p.u, p.radius(*s)) * 1.04 for p, s in zip(PODS, st)])
    for p, d, A in zip(PODS, DRY, X):
        P, T, U, g_, r = p.pose(t, A); d.pose(t, P, T, U, g_, float(r[-12].mean()))
    YOUNG.pose(mix(.10, 1, ss(.12, 1.02, t)), t)
    for l in BACK: l.pose(1., t)
    light(t)

# ---------------------------------------------------------------- rendu et développement

scene.render.engine = "CYCLES"; c = scene.cycles; c.device = "CPU"
try:
    prefs = bpy.context.preferences.addons["cycles"].preferences; prefs.compute_device_type = "OPTIX"; prefs.refresh_devices()
    gpu = [d for d in prefs.devices if d.type == "OPTIX"]
    for d in prefs.devices: d.use = d.type == "OPTIX"
    if gpu: c.device = "GPU"; c.denoising_use_gpu = True
except Exception: pass
c.samples, c.use_adaptive_sampling, c.adaptive_threshold, c.seed = SPP, True, .01, 7
c.use_denoising, c.denoiser, c.denoising_prefilter = True, "OPENIMAGEDENOISE", "ACCURATE"
c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transmission_bounces, c.sample_clamp_indirect, c.blur_glossy = 8, 4, 3, 4, 6, .5
scene.render.use_persistent_data = False; scene.render.resolution_x, scene.render.resolution_y = RX, RY
scene.view_settings.view_transform = "AgX"; scene.view_settings.look = "AgX - Medium High Contrast"; scene.view_settings.exposure = float(os.environ.get("EXPO", 0))
scene.render.image_settings.file_format = "PNG"; scene.render.image_settings.color_mode = "RGB"; scene.render.image_settings.color_depth = "16"

def blur(a, s):
    n = max(1, int(3 * s)); k = np.exp(-.5 * (np.arange(-n, n + 1) / s) ** 2); k /= k.sum()
    for ax in (0, 1):
        p = [(0, 0)] * a.ndim; p[ax] = (n, n); b = np.pad(a, p, mode="edge"); a = sum(w * np.take(b, np.arange(i, i + a.shape[ax]), ax) for i, w in enumerate(k))
    return a

def develop(raw, out, f):
    """Comme un vrai boîtier : halo très léger, vignettage, noirs denses, grain de capteur."""
    im = bpy.data.images.load(raw); im.colorspace_settings.name = "Non-Color"; w, h = im.size; a = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(a); a = a.reshape(h, w, 4)[..., :3].copy(); k = h / 1920 if FMT == "portrait" else h / 1080
    a = a + .05 * blur(np.clip(a - .5, 0, 1), 9 * k); y, x = np.mgrid[0:h, 0:w]; d = ((x / w - .5) ** 2 + (y / h - .52) ** 2) * 2; a *= (1 - .42 * d ** 1.2)[..., None]
    l = (a @ np.array([.3, .6, .1], np.float32))[..., None]; a = mix(l, a, .80) * np.array([1.02, 1.0, .955], np.float32)
    r = np.random.default_rng(f); n = r.normal(0, 1, (h, w)); s = max(.45, .75 * k); n = blur(n, s); n = n / n.std(); cn = blur(r.normal(0, 1, (h, w, 3)), s * 1.3); cn /= cn.std()
    a = a + (.011 * n[..., None] + .005 * cn) * (.45 + .9 * np.sqrt(np.clip(l, 0, 1))); px = np.ones((h, w, 4), np.float32); px[..., :3] = np.clip(a, 0, 1)
    o = bpy.data.images.new("o", w, h); o.colorspace_settings.name = "Non-Color"; o.pixels.foreach_set(px.ravel()); o.filepath_raw = out + ".tmp.png"; o.file_format = "PNG"; o.save(); os.replace(out + ".tmp.png", out); bpy.data.images.remove(im); bpy.data.images.remove(o); os.remove(raw)

if __name__ == "__main__" and not os.environ.get("SANS_RENDU"):
    for f in range(FIRST, LAST + 1):
        out = os.path.join(OUT, "%04d.png" % f)
        if os.path.exists(out): continue
        pose(f / max(1, TOTAL - 1)); raw = os.path.join(OUT, "brut_%04d.png" % f); scene.render.filepath = raw; bpy.ops.render.render(write_still=True); develop(raw, out, f); print("image", f, flush=True)
