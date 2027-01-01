"""Affinage : une vieille malle de bois ouverte, des bottes de gousses noires, un rai de soleil qui passe, le couvercle qui descend.

    python render.py <portrait|paysage> <première> <dernière> <total> <dossier> [échelle] [échantillons]

Une unité vaut un centimètre ; z = 0 au bord de la malle. Images 1..total, nommées 001.png, 002.png...
Une image déjà faite est sautée. Texture du bois : textures/planches.jpg, à côté du script (photo Unsplash de Dan Meyers).
Ne demande que bpy et numpy.
"""
import os, sys, math, time
import bpy
import numpy as np
from mathutils import Vector, Matrix

FORMAT, FIRST, LAST, TOTAL, OUT = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]), int(sys.argv[4]), os.path.abspath(sys.argv[5])
SCALE = float(sys.argv[6]) if len(sys.argv) > 6 else 1.0
SPP = int(sys.argv[7]) if len(sys.argv) > 7 else 256
FINE = float(os.environ.get("FINESSE", 1))      # finesse des maillages, à baisser pour un essai
HERE = os.path.dirname(os.path.abspath(__file__))
WIDE = FORMAT == "paysage"
RX, RY = [int(round(v * SCALE)) for v in ((1920, 1080) if WIDE else (1080, 1920))]
TAU = 2 * np.pi
os.makedirs(OUT, exist_ok=True)


def ss(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return a + (b - a) * t


def srgb(h):
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


def unit(v):
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def wavy(x, y, freq, octaves, seed, fall=1.9):
    """Bruit doux en sinus."""
    r, out = np.random.default_rng(seed), np.zeros(np.broadcast(x, y).shape)
    for o in range(octaves):
        for _ in range(7):
            a, k = r.uniform(0, TAU), freq * 2 ** o * r.uniform(.6, 1.4)
            out += np.sin((x * np.cos(a) + y * np.sin(a)) * k + r.uniform(0, TAU)) / 7 / fall ** o
    return out


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


# ---------------------------------------------------------------- maillages

def grid_faces(n, m, closed):
    i, j = np.meshgrid(np.arange(n - 1), np.arange(m if closed else m - 1), indexing="ij")
    k = (j + 1) % m
    return np.stack([i * m + j, i * m + k, (i + 1) * m + k, (i + 1) * m + j], -1).reshape(-1, 4)


def build(name, parts, mat):
    """parts : liste de (points n x m x 3, fermé, attributs) ; une seule maille pour le tout."""
    off, pts, faces, attrs = 0, [], [], {}
    for p, closed, at in parts:
        n, m = p.shape[:2]
        faces.append(grid_faces(n, m, closed) + off); off += n * m
        pts.append(p.reshape(-1, 3))
        for k, v in at.items():
            attrs.setdefault(k, []).append(np.broadcast_to(v, (n, m, v.shape[-1]) if np.ndim(v) else (n, m, 1)).reshape(n * m, -1))
    pts, quad = np.concatenate(pts), np.concatenate(faces)
    me = bpy.data.meshes.new(name)
    me.vertices.add(len(pts)); me.loops.add(quad.size); me.polygons.add(len(quad))
    me.vertices.foreach_set("co", pts.astype(np.float32).ravel())
    me.loops.foreach_set("vertex_index", quad.ravel().astype(np.int32))
    me.polygons.foreach_set("loop_start", np.arange(0, quad.size, 4, dtype=np.int32))
    me.update(calc_edges=True)
    me.polygons.foreach_set("use_smooth", np.ones(len(quad), bool))
    for k, v in attrs.items():
        v = np.concatenate(v)
        a = me.attributes.new(k, "FLOAT_VECTOR" if v.shape[1] == 3 else "FLOAT", "POINT")
        a.data.foreach_set("vector" if v.shape[1] == 3 else "value", v.astype(np.float32).ravel())
    me.materials.append(mat)
    return me, pts


def link(name, data):
    ob = bpy.data.objects.new(name, data)
    scene.collection.objects.link(ob)
    return ob


# ---------------------------------------------------------------- matières

class Nodes:
    def __init__(self, name):
        self.mat = bpy.data.materials.new(name); self.mat.use_nodes = True
        self.tree = self.mat.node_tree; self.bsdf = self.tree.nodes["Principled BSDF"]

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
        mp = self.new("Mapping", {"Vector": vec, "Scale": stretch})
        return self.new("TexNoise", {"Vector": mp.outputs[0], "Scale": scale, "Detail": detail}).outputs["Fac"]

    def math(self, op, a, b, clamp=False): return self.new("Math", {0: a, 1: b}, operation=op, use_clamp=clamp).outputs[0]

    def range(self, v, a, b, c, d): return self.new("MapRange", {"Value": v, "From Min": a, "From Max": b, "To Min": c, "To Max": d}).outputs[0]

    def blend(self, fac, a, b):
        return self.new("MixRGB", {"Fac": fac, "Color1": a, "Color2": b if isinstance(b, bpy.types.NodeSocket) else (*srgb(b), 1)}).outputs[0]

    def ramp(self, fac, stops):
        r = self.new("ValToRGB", {"Fac": fac}); e = r.color_ramp.elements
        while len(e) < len(stops): e.new(.5)
        for el, (p, c) in zip(e, stops): el.position, el.color = p, (*srgb(c), 1)
        return r.outputs["Color"]


def pod_material():
    """Gousse affinée : presque noire, grasse, fibres en long, reflets par plaques."""
    g = Nodes("gousse")
    peau, creux, ton, bout = g.attr("peau", "Vector"), g.attr("creux"), g.attr("ton"), g.attr("bout")
    big = g.noise(peau, 1.1, 5, (1, 1, .35)); spots = g.noise(peau, 5, 9, (1, 1, .45)); fibre = g.noise(peau, 13, 9, (1, 1, .07)); fine = g.noise(peau, 34, 7, (1, 1, .14))
    age = g.math("ADD", ton, g.math("ADD", g.math("MULTIPLY", g.math("SUBTRACT", spots, .5), .55), g.math("ADD", g.math("MULTIPLY", g.math("SUBTRACT", fibre, .5), .55), g.math("MULTIPLY", g.math("SUBTRACT", big, .5), .6))), True)
    colour = g.ramp(age, [(0, "36211a"), (.25, "231511"), (.55, "160e0c"), (1, "0e0a09")])
    colour = g.new("HueSaturation", {"Color": colour, "Value": g.math("MULTIPLY", g.range(creux, 0, 1, 1.15, .45), g.range(fibre, .3, .7, .7, 1.3))}).outputs[0]
    dust = g.math("MULTIPLY", g.range(g.noise(peau, 24, 9, (1, 1, .5)), .60, .80, 0, .22), g.range(creux, 0, .6, 1, .3))
    colour = g.blend(dust, colour, "6e5a48")
    colour = g.blend(bout, colour, g.ramp(g.noise(peau, 9, 4), [(.3, "5a3016"), (.7, "a8703a")]))   # coupe du pédoncule, plus claire
    vein = g.new("TexNoise", {"Vector": g.new("Mapping", {"Vector": peau, "Scale": (1, 1, .09)}).outputs[0], "Scale": 9, "Detail": 7, "Lacunarity": 2.3}, noise_type="RIDGED_MULTIFRACTAL").outputs["Fac"]
    h = g.math("ADD", g.math("SUBTRACT", fibre, g.math("MULTIPLY", vein, .22)), g.math("ADD", g.math("MULTIPLY", fine, .6), g.math("MULTIPLY", spots, .5)))
    bump = g.new("Bump", {"Height": h, "Distance": .08, "Strength": 1.})
    rough = g.math("ADD", g.range(spots, .36, .64, .17, .52), g.math("ADD", g.math("MULTIPLY", dust, 1.2), g.range(big, .35, .65, -.05, .10)))
    g.plug(g.bsdf, {"Base Color": colour, "Normal": bump.outputs["Normal"], "Roughness": g.math("MAXIMUM", rough, .17), "IOR": 1.47, "Specular IOR Level": .40,
                    "Coat Weight": g.range(big, .36, .60, .10, .65), "Coat Roughness": g.range(spots, .35, .65, .10, .28)})
    return g.mat


def raffia_material():
    g = Nodes("raphia"); brin, ton = g.attr("brin", "Vector"), g.attr("ton")
    fibre = g.noise(brin, 1, 8, (30, .5, 1)); stain = g.noise(brin, .5, 5, (1, .6, 1))
    base = g.ramp(g.math("ADD", g.math("MULTIPLY", ton, .5), g.math("MULTIPLY", stain, .5)), [(.2, "7d5c34"), (.5, "b08d57"), (.8, "cdb07c")])
    col = g.new("HueSaturation", {"Color": base, "Value": g.range(fibre, .3, .7, .55, 1.2), "Saturation": .9}).outputs[0]
    bump = g.new("Bump", {"Height": fibre, "Distance": .02, "Strength": .8})
    g.plug(g.bsdf, {"Base Color": col, "Normal": bump.outputs["Normal"], "Roughness": .5, "Specular IOR Level": .3, "Transmission Weight": 0.})
    return g.mat


def paper_material():
    """Papier ciré : brun clair, translucide, marbré de gras, froissé."""
    g = Nodes("papier"); p, pli = g.attr("plan", "Vector"), g.attr("pli")
    fib = g.noise(p, 9, 8, (1, .3, 1)); cloud = g.noise(p, .35, 7); spot = g.noise(p, 1.3, 4)
    col = g.ramp(g.math("ADD", g.math("MULTIPLY", cloud, .75), g.math("MULTIPLY", fib, .25)), [(.3, "7a5a38"), (.5, "a07f55"), (.7, "b99a6e")])
    grease = g.range(spot, .52, .66, 0, .6)
    col = g.blend(grease, col, "60421f"); col = g.blend(g.range(pli, .0, 1, .30, 0), col, "a98c62")
    grain = g.new("Bump", {"Height": g.math("ADD", fib, g.noise(p, 30, 5)), "Distance": .01, "Strength": .35})
    g.plug(g.bsdf, {"Base Color": col, "Normal": grain.outputs["Normal"], "Roughness": g.range(spot, .4, .65, .46, .30), "Specular IOR Level": .5})
    tr = g.new("BsdfTranslucent", {"Color": col, "Normal": grain.outputs["Normal"]}); mx = g.new("MixShader", {0: .30})
    g.tree.links.new(g.bsdf.outputs[0], mx.inputs[1]); g.tree.links.new(tr.outputs[0], mx.inputs[2])
    g.tree.links.new(mx.outputs[0], g.tree.nodes["Material Output"].inputs[0])
    return g.mat


PLANKS = bpy.data.images.load(HERE + "/textures/planches.jpg")
def wood_material(name, value, sat, gamma, tint):
    """Vrai bois photographié ; le relief vient de la photo, la patine et les éraflures s'ajoutent."""
    g = Nodes(name); uv, pos, usure = g.attr("bois", "Vector"), g.attr("lieu", "Vector"), g.attr("usure")
    tex = g.new("TexImage", {"Vector": uv}, image=PLANKS, interpolation="Cubic", extension="MIRROR")
    col = g.new("Gamma", {"Color": tex.outputs[0], "Gamma": gamma}).outputs[0]
    col = g.new("HueSaturation", {"Color": col, "Saturation": sat, "Value": value}).outputs[0]
    col = g.new("MixRGB", {"Fac": 1, "Color1": col, "Color2": (*tint, 1)}, blend_type="MULTIPLY").outputs[0]
    stain = g.noise(pos, .16, 7); col = g.new("HueSaturation", {"Color": col, "Value": g.range(stain, .32, .68, .55, 1.25)}).outputs[0]
    worn = g.math("MULTIPLY", usure, g.range(g.noise(pos, .9, 7), .38, .62, .1, 1)); col = g.blend(g.math("MULTIPLY", worn, .38), col, "80603c")
    # Éraflures : traits fins et clairs, dans tous les sens.
    scr = None
    for k, (rot, sc) in enumerate(((.35, 1.0), (-.6, 1.4), (1.25, .8))):
        mp = g.new("Mapping", {"Vector": pos, "Rotation": (rot * .6, rot, rot), "Scale": (.10 * sc, 9 * sc, 9 * sc)})
        n = g.new("TexNoise", {"Vector": mp.outputs[0], "Scale": 1, "Detail": 2}).outputs["Fac"]
        line = g.range(n, .735, .76, 0, 1); scr = line if scr is None else g.math("MAXIMUM", scr, line)
    grime = g.range(g.noise(pos, .55, 9), .46, .66, 0, .75); col = g.blend(grime, col, "2b1d12")
    col = g.blend(g.math("MULTIPLY", scr, .35), col, "a88458")
    lum = g.new("RGBToBW", {"Color": tex.outputs[0]}).outputs[0]
    hgt = g.math("SUBTRACT", g.math("ADD", lum, g.math("MULTIPLY", g.noise(pos, 14, 5), .06)), g.math("MULTIPLY", scr, .15))
    bump = g.new("Bump", {"Height": hgt, "Distance": .10, "Strength": .75})
    g.plug(g.bsdf, {"Base Color": col, "Normal": bump.outputs["Normal"], "Roughness": g.range(lum, .1, .6, .72, .50), "Specular IOR Level": .30})
    return g.mat


def plain(name, colour, rough, metal=0., spec=.3):
    g = Nodes(name); p = g.new("TexCoord").outputs["Object"]; n = g.noise(p, 8, 6)
    g.plug(g.bsdf, {"Base Color": g.new("HueSaturation", {"Color": (*srgb(colour), 1), "Value": g.range(n, .3, .7, .5, 1.5)}).outputs[0], "Roughness": rough, "Metallic": metal, "Specular IOR Level": spec, "Normal": g.new("Bump", {"Height": n, "Distance": .03, "Strength": .6}).outputs["Normal"]})
    return g.mat


# ---------------------------------------------------------------- une gousse le long d'un axe quelconque

def pod_part(rng, s, axis, up, girth, nt, tone, squeeze=1., fine=1.):
    """axis : n x 3, points de l'axe ; up : vecteur de référence. Plis, pincements, pédoncule coupé."""
    L = s[-1]; ns = len(s); th = np.linspace(0, TAU, nt, endpoint=False); S, T = np.meshgrid(s + rng.uniform(0, 50), th, indexing="ij")

    S_ = S - S[0, 0]

    def wander(strength, low, high):
        w = np.zeros_like(S)
        for _ in range(4): w += strength * rng.uniform(.4, 1) * np.sin(S * rng.uniform(low, high) + rng.integers(1, 4) * T + rng.uniform(0, TAU))
        return w

    fold = np.zeros_like(S)
    for k, amp, strength, low, high in ((3, .070, .45, .15, .6), (5, .075, .5, .2, .8), (8, .062, .6, .3, 1.2), (13, .052, .7, .4, 1.8), (21, .036, .8, .5, 2.6), (34, .020, .9, .6, 3.2)):
        if nt < k * 4: continue
        fade = np.clip(.6 + wander(.3, .3, 1.4), 0, 1.3); phase = T * k + wander(strength, low, high)
        fold -= amp * fade * (1 - np.abs(np.sin(phase / 2 + (0 if k % 2 == 0 else T / 2)))) ** 2.
    fold = 1.5 * fold * (1 + .5 * np.exp(-S_ / 1.4)) + .012 * np.clip(wander(.5, 2, 7), -1, 1)
    for _ in range(5):   # petits plis en travers, là où la peau s'est tassée
        c, h = rng.uniform(1, L - 1), rng.uniform(0, TAU); near = np.exp(-((S - S[0, 0] - c) / .7) ** 2 - (1 - np.cos(T - h)) / .35); fold -= near * .035 * (1 - np.abs(np.sin((S + .18 * np.sin(2 * T + c)) * rng.uniform(5, 9)))) ** 1.5
    cavity = np.clip(-(fold - fold.mean()) / .10, 0, 1)
    lump = 1 + .05 * np.sin(s * rng.uniform(.6, 1.1) + rng.uniform(0, 6)) + .035 * np.sin(s * rng.uniform(1.8, 3) + 1) - .10 * sum(np.exp(-((s - c) / rng.uniform(.2, .6)) ** 2) for c in rng.uniform(2, L - 2, 2))
    nub = rng.uniform(.25, .68)   # bout de la fleur : pointu, tronqué ou ratatiné selon la gousse
    body = (1 - nub * np.exp(-(s / rng.uniform(.8, 2.6)) ** 1.3)) * (1 + rng.uniform(0, .30) * np.exp(-((s - .16) / .16) ** 2) - rng.uniform(0, .25) * np.exp(-((s - .5) / .22) ** 2)) * mix(1, .40, ss(L - 4.6, L - 1.2, s))
    knob = 1 + .42 * np.exp(-((s - L + .18) / .22) ** 2)
    ends = np.sqrt(np.clip(1 - (1 - np.minimum(s / .22, 1)) ** 2, 0, 1)) * np.sqrt(np.clip(1 - (1 - np.minimum((L - s) / .05, 1)) ** 2, 0, 1))
    r0 = (girth * body * knob * ends * lump)[:, None]; deep = np.clip(r0 / girth, 0, 1) ** .8
    r = np.maximum(r0 * 1.06 + deep * fold * girth / .42, r0 * .15)
    t = unit(np.gradient(axis, axis=0)); b = unit(np.cross(t, up)); n = np.cross(b, t)
    twist = rng.uniform(0, TAU) + np.cumsum(rng.normal(0, .004, ns)) + rng.normal(0, .05) * s
    flat = rng.uniform(.62, .88); c, q = np.cos(th)[None] * r, np.sin(th)[None] * r * flat
    ct, st = np.cos(twist)[:, None], np.sin(twist)[:, None]
    u, v = (c * ct - q * st) * squeeze, (c * st + q * ct) * squeeze
    pts = axis[:, None] + u[..., None] * b[:, None] + v[..., None] * n[:, None]
    cut = (s > L - .035).astype(float)[:, None] * np.ones((1, nt)) * (rng.random() < .75)
    return pts, True, {"peau": np.stack([np.cos(T) * .5, np.sin(T) * .5, S], -1), "creux": cavity[..., None], "ton": float(tone), "bout": cut[..., None]}


def add_hook(s, axis, out, curl, start):
    """Recourbe la fin de l'axe (le pédoncule) dans le plan tangente / out."""
    L = s[-1]; i0 = int(np.searchsorted(s, L - start)); t = unit(axis[i0] - axis[max(i0 - 6, 0)]); o = unit(out - t * (out @ t))
    a = curl * ss(L - start, L - .05, s[i0:]) ; d = np.cos(a)[:, None] * t + np.sin(a)[:, None] * o; step = s[1] - s[0]
    res = axis.copy(); res[i0:] = axis[i0] + np.cumsum(d, 0) * step - d[0] * step
    return res


# ---------------------------------------------------------------- une botte : les gousses se serrent pour de vrai

def relax(rng, n, half):
    """Position de chaque gousse, tranche par tranche, sous la pression du lien et de ses voisines."""
    K = 41; y = np.linspace(-half, half, K); r = np.clip(rng.normal(.375, .065, n), .23, .52)
    ang, rad = rng.uniform(0, TAU, n), 2.2 * np.sqrt(rng.random(n)); base = np.stack([rad * np.cos(ang), rad * np.sin(ang)], -1)
    P = np.repeat(base[:, None], K, 1); drift = rng.normal(0, .55, (n, 2))
    P = P + (y / half)[None, :, None] * drift[:, None] + .25 * np.sin(y[None, :, None] * rng.uniform(.15, .5, (n, 1, 1)) + rng.uniform(0, 6, (n, 1, 2)))
    tie = np.exp(-((y - TIE) / 2.2) ** 2); pull = .018 + .05 * tie
    want = (r[:, None] + r[None]) * .93; eye = np.eye(n, dtype=bool)
    for it in range(260):
        d = P[:, None] - P[None]; D = np.sqrt((d ** 2).sum(-1)) + 1e-6
        push = np.clip(want[..., None] * (1 - .07 * tie) - D, 0, None); push[eye] = 0
        P += .42 * (d / D[..., None] * push[..., None]).sum(1)
        P *= (1 - pull)[None, :, None]; P[..., 1] *= .9975          # un peu affaissée sous son poids
        Q = P.copy(); Q[:, 1:-1] = .5 * P[:, 1:-1] + .25 * (P[:, 2:] + P[:, :-2]); Q[:, 0] = 2 * Q[:, 1] - Q[:, 2]; Q[:, -1] = 2 * Q[:, -2] - Q[:, -3]; P = Q
    return y, r, P


TIE = .0
def hull_radius(P, r, k, th):
    """Distance du centre à l'enveloppe tendue autour des gousses, dans la direction th."""
    ph = np.linspace(0, TAU, 360, endpoint=False); h = (P[:, k] @ np.stack([np.cos(ph), np.sin(ph)]) + r[:, None]).max(0)
    c = np.cos(th[:, None] - ph[None]); return np.where(c > .15, h[None] / np.maximum(c, .15), 1e9).min(1)


def ribbon(line, side, normal, width, rng, tone):
    """Brin plat de raphia, un peu vrillé et fendu."""
    n, m = len(line), 9; v = np.linspace(-1, 1, m); run = np.linspace(0, 1, n)
    w = width * (1 + .25 * np.sin(run * rng.uniform(8, 20) + rng.uniform(0, 6)))[:, None] * v[None]
    cup = .30 * width * np.sin(v * rng.uniform(2, 4) + run[:, None] * rng.uniform(3, 9) + rng.uniform(0, 6)) + .012 * rng.normal(0, 1, (1, m))
    p = line[:, None] + side[:, None] * w[..., None] + normal[:, None] * cup[..., None]
    length = np.r_[0, np.cumsum(np.linalg.norm(np.diff(line, axis=0), axis=1))]
    return p, False, {"brin": np.stack([np.repeat(v[None] * width, n, 0), np.repeat(length[:, None], m, 1), np.full((n, m), rng.uniform(0, 90))], -1), "ton": float(np.clip(tone, 0, 1))}


def bundle(seed, skin, raffia):
    rng = np.random.default_rng(seed); half = 9.2; n = int(rng.integers(34, 42)); y, r, P = relax(rng, n, half)
    R = np.sqrt((P ** 2).sum(-1)); centre = len(y) // 2
    edge = hull_radius(P, r, centre, np.arctan2(P[:, centre, 1], P[:, centre, 0]))
    skinny = edge - R[:, centre] - r; parts = []
    for i in range(n):
        seen = skinny[i] < .55; ns, nt = (int(250 * FINE), int(140 * FINE)) if seen else (int(110 * FINE), int(40 * FINE))
        L = float(np.clip(rng.normal(16.6, .9), 13.5, 18.2)); s = np.linspace(0, L, ns); y0 = -8.4 + rng.normal(0, .35); yy = y0 + s
        ax = np.stack([np.interp(yy, y, P[i, :, 0]), yy, np.interp(yy, y, P[i, :, 1])], -1)
        ker = np.hanning(2 * (ns // 24) + 3); ker /= ker.sum(); w = len(ker) // 2
        for c in (0, 2):
            q = ax[:, c]; q = np.r_[2 * q[0] - q[w:0:-1], q, 2 * q[-1] - q[-2:-w - 2:-1]]; ax[:, c] = np.convolve(q, ker, "valid")
        tipw = ss(2.2, 0, s)[:, None]; ax = ax + tipw ** 1.5 * np.array([rng.normal(0, .35), 0, rng.normal(0, .3)])
        out = np.array([ax[-1, 0], 0, ax[-1, 2]]) + rng.normal(0, .6, 3); curl = rng.choice([.25, .8, 1.7, 2.7], p=[.35, .3, .2, .15]) * rng.uniform(.8, 1.2) * (1 if seen else .3)
        ax = add_hook(s, ax, out, curl, rng.uniform(1.6, 3.))
        # jamais exactement parallèle à l'axe : le vecteur de référence est transversal
        part = pod_part(rng, s, ax, np.array([.2, 0, 1.]), r[i], nt, np.clip(rng.normal(.55, .16), .15, .95), 1 - 0 * .07)
        parts.append(part)
    pods, pts = build(f"botte{seed}", parts, skin)
    # Lien : six tours de raphia serrés, un nœud, des bouts qui s'échappent.
    ties = []; th = np.linspace(0, TAU, 220); knot = rng.uniform(.9, 2.2); base = hull_radius(P, r, centre, th)
    for turn in range(7):
        y0 = rng.normal(0, .38); slope = rng.normal(0, .22); k = .03 + .022 * turn
        rr = base * .985 + k; line = np.stack([rr * np.cos(th), TIE + y0 + slope * np.cos(th - knot) + .05 * np.sin(3 * th + turn), rr * np.sin(th)], -1)
        nor = np.stack([np.cos(th), 0 * th, np.sin(th)], -1); ties.append(ribbon(line, np.repeat([[0, 1., 0]], len(th), 0), nor, rng.uniform(.09, .20), rng, rng.normal(.5, .22)))
    kr = float(np.interp(knot, th, base)) + .16; K = np.array([kr * math.cos(knot), TIE, kr * math.sin(knot)]); O = np.array([math.cos(knot), 0, math.sin(knot)]); X = np.array([-math.sin(knot), 0, math.cos(knot)]); Y = np.array([0, 1., 0])
    a = np.linspace(0, TAU, 70)
    for q in range(5):   # le nœud : petites boucles serrées
        e1, e2 = unit(X + rng.normal(0, .5) * Y), unit(Y + rng.normal(0, .5) * O + rng.normal(0, .3) * X); ra, rb = rng.uniform(.28, .42), rng.uniform(.14, .26)
        line = K + O * .05 * q + np.cos(a)[:, None] * e1 * ra + np.sin(a)[:, None] * (e2 * rb + O * .10); tg = unit(np.gradient(line, axis=0)); ties.append(ribbon(line, unit(np.cross(tg, O)), np.repeat(O[None], 70, 0), rng.uniform(.08, .15), rng, rng.normal(.5, .2)))
    for q in range(7):   # les bouts libres
        N = 90; u = np.linspace(0, 1, N); size = rng.uniform(1.6, 5.2); d = unit(X * rng.choice([-1, 1]) * rng.uniform(.3, 1) + Y * rng.normal(0, .9) + O * rng.uniform(.2, .8)); bend = unit(rng.normal(0, 1, 3) - O * .9)
        line = K + O * .1 + d * (u * size)[:, None] + bend * (u ** 2 * size * rng.uniform(.25, .6))[:, None]
        rad = np.hypot(line[:, 0], line[:, 2]); lim = np.interp(np.arctan2(line[:, 2], line[:, 0]) % TAU, th, base) + .10; f = np.maximum(1, lim / rad); line[:, 0] *= f; line[:, 2] *= f
        tg = unit(np.gradient(line, axis=0)); roll = rng.uniform(0, 3) + u * rng.normal(0, 3); s0 = unit(np.cross(tg, O + .01)); n0 = np.cross(s0, tg); sd = np.cos(roll)[:, None] * s0 + np.sin(roll)[:, None] * n0
        ties.append(ribbon(line, sd, np.cross(sd, tg), rng.uniform(.04, .13), rng, rng.normal(.55, .22)))
    for q in range(60):  # fibres fines
        N = 20; u = np.linspace(0, 1, N); t0 = rng.uniform(0, TAU); rr = float(np.interp(t0, th, base)) + .12; o = np.array([math.cos(t0), 0, math.sin(t0)]); st = o * rr + Y * rng.normal(0, .5)
        size = rng.uniform(.3, 1.3); line = st + unit(rng.normal(0, 1, 3) + o * .8) * (u * size)[:, None] + rng.normal(0, .5, 3) * (u ** 2 * size)[:, None]
        tg = unit(np.gradient(line, axis=0)); sd = unit(np.cross(tg, o + .01)); ties.append(ribbon(line, sd, np.cross(sd, tg), .009, rng, .8))
    tie, _ = build(f"lien{seed}", ties, raffia)
    return pods, tie, pts[::11]


# ---------------------------------------------------------------- la malle

W, D, H, TH = 29., 14., 27., 1.7    # demi-largeur, demi-profondeur, hauteur, épaisseur
STRIPS = [(.1365, .1925), (.3055, .4495), (.4730, .6170), (.6400, .7700)]   # planches nettes dans la photo (fraction de hauteur)
STRIPS = [(141 / 1000, 288 / 1000), (306 / 1000, 450 / 1000), (470 / 1000, 617 / 1000), (640 / 1000, 770 / 1000)]
LENGTH = [1., 1., 1., .66]

def board(rng, length, height, thick, place, strip=None, flip=False):
    """Planche : section arrondie et cabossée balayée en long. place(x, h, e) -> monde (long, hauteur, épaisseur)."""
    n, half_h, half_t = int(max(60, length * 7 * FINE)), height / 2, thick / 2; x = np.linspace(-length / 2, length / 2, n)
    per = []; rc = .22   # congé d'arête
    for (a0, a1), cx, cy in (((0, .5), half_h - rc, half_t - rc), ((.5, 1), -half_h + rc, half_t - rc), ((1, 1.5), -half_h + rc, -half_t + rc), ((1.5, 2), half_h - rc, -half_t + rc)):
        for a in np.linspace(a0 * np.pi, a1 * np.pi, 7): per.append((cx + rc * math.cos(a), cy + rc * math.sin(a)))
        nxt = {.5: ((half_h - rc), (-half_h + rc), half_t), 1.5: ((-half_h + rc), (half_h - rc), -half_t)}.get(a1)
        if nxt: per += [(h, nxt[2]) for h in np.linspace(nxt[0], nxt[1], int(height * 5 * FINE) + 2)[1:-1]]
    per = np.array(per); m = len(per); arc = np.r_[0, np.cumsum(np.linalg.norm(np.diff(per, axis=0), axis=1))]; arc -= np.interp(0, [0, 1], [arc[int(np.argmax(per[:, 1] >= half_t - 1e-6))], 0])
    X, A = np.meshgrid(x, arc, indexing="ij"); hh, tt = np.repeat(per[None, :, 0], n, 0), np.repeat(per[None, :, 1], n, 0)
    seed = int(rng.integers(1e6)); corner = np.clip(1 - np.minimum(half_h - np.abs(hh), 9) / .5, 0, 1) * np.clip(1 - (half_t - np.abs(tt)) / .5, 0, 1)
    dent = np.clip(wavy(X, A, .8, 4, seed) - .15, 0, 1) * .28 + np.clip(wavy(X, A * .2, 2.5, 2, seed + 1) - .55, 0, 1) * .5
    scale = 1 - 0 * X; hh = hh * scale - np.sign(hh) * corner * dent - np.sign(hh) * .05 * wavy(X, 0 * X, .5, 3, seed + 2) * (np.abs(hh) > half_h - .5); tt = tt - np.sign(tt) * corner * dent * .8 + .05 * wavy(X, hh, .12, 2, seed + 3)
    k = strip if strip is not None else int(rng.integers(0, 4)); a, b = STRIPS[k]; span = LENGTH[k]; cm = (b - a) * 3333 / height   # pixels par centimètre
    along = length * cm / 5000; u0 = rng.uniform(0, max(.001, span - along)) if along < span else 0
    # Au-delà de la hauteur de planche, la photo se replie sur elle-même : chaque chant garde un vrai fil.
    v = (half_h - per[:, 0] + (half_t - per[:, 1]) * 1.0) / (height + 2 * thick)
    v = np.where(per[:, 1] < 0, 1 - v * .9, v); v = 1 - np.abs((v * 1.0) % 2 - 1); V = a + (b - a) * np.clip(v, .01, .99)
    u = (X + length / 2) / length * min(along, span) + u0; u = 1 - u if flip else u
    worn = np.clip(corner * 1.3 + np.clip(1 - (half_h - np.abs(hh)) / .8, 0, 1) * .4, 0, 1)
    return place(X, hh, tt), True, {"bois": np.stack([u, 1 - np.repeat(V[None], n, 0), 0 * X], -1), "lieu": np.stack([X + rng.uniform(0, 99), A, np.full_like(X, rng.uniform(0, 99))], -1), "usure": worn[..., None]}


def walls():
    """Quatre côtés en trois planches, avec du jeu entre elles."""
    rng = np.random.default_rng(41); out = []
    def side(cx, cy, axis, length, order, inset=0.):
        top = 0.
        for q, hgt in enumerate((8.8, 9.3, 8.9)):
            zc = top - hgt / 2; top -= hgt + rng.uniform(.08, .2); tilt, off = rng.normal(0, .0025), rng.normal(0, .08)
            def place(x, h, e, zc=zc, tilt=tilt, off=off, q=q):
                z = zc + h + x * tilt
                return np.stack([cx + x, cy + e + off, z], -1) if axis == "x" else np.stack([cx + e + off, cy + x, z], -1)
            out.append(board(rng, length, hgt, TH, place, order[q], bool(rng.integers(2))))
    side(0, -D - TH / 2, "x", 2 * (W + TH) + .3, (0, 2, 1)); side(0, D + TH / 2, "x", 2 * (W + TH), (1, 0, 2))
    side(-W - TH / 2, 0, "y", 2 * D - .1, (2, 1, 0)); side(W + TH / 2, 0, "y", 2 * D - .1, (1, 2, 0))
    return out


def lid():
    """Couvercle : planches jointes et deux traverses ; l'origine est à la charnière, il s'étend vers -y quand il est fermé."""
    rng = np.random.default_rng(43); out = []; depth = 2 * (D + TH) + 1.2; y = 0.
    for q, hgt in enumerate((10.0, 10.6, depth - 20.9)):
        yc = -(y + hgt / 2); y += hgt + .15; tilt, off = rng.normal(0, .002), rng.normal(0, .05)
        out.append(board(rng, 2 * (W + TH) + 2, hgt, 1.5, lambda x, h, e, yc=yc, tilt=tilt, off=off: np.stack([x, yc + h + x * tilt, .75 + e + off], -1), (2, 1, 0)[q], q == 1))
    for cx in (-W * .62, W * .66):
        out.append(board(rng, depth - 5, 5.2, 1.4, lambda x, h, e, cx=cx: np.stack([cx + h, x - depth / 2, -.72 + e], -1), 3))
    return out


def nails(spots, mat):
    rng = np.random.default_rng(6); parts = []
    for p, nrm in spots:
        p, nrm = np.array(p, float), unit(np.array(nrm, float)); a = unit(np.cross(nrm, [.3, .5, .8])); b = np.cross(nrm, a); th = np.linspace(0, TAU, 22, endpoint=False); R = rng.uniform(.22, .30); ringo = []
        squash = 1 + .13 * np.sin(2 * th + rng.uniform(0, 6)) + .06 * np.sin(5 * th + rng.uniform(0, 6)); lean = rng.normal(0, .14, 2)
        for rr, hh in ((1.0, -.05), (1.0, .04), (.93, .075), (.7, .095), (.35, .10), (.02, .10)):
            x, y = R * rr * squash * np.cos(th), R * rr * squash * np.sin(th); ringo.append(p + x[:, None] * a + y[:, None] * b + (hh + lean[0] * x + lean[1] * y)[:, None] * nrm)
        parts.append((np.array(ringo), True, {}))
    return build("clous", parts, mat)[0]


# ---------------------------------------------------------------- le papier ciré

def crumple(x, y, seed):
    """Froissé : facettes planes entre des plis vifs, sur trois tailles."""
    from mathutils.geometry import delaunay_2d_cdt
    out = np.zeros(x.shape); rng = np.random.default_rng(seed); xs, ys = x[:, 0], y[0]; lo, hi = np.array([xs[0], ys[0]]), np.array([xs[-1], ys[-1]])
    for size, amp in ((4.6, .24), (2.1, .085), (.9, .028)):
        n = int(np.prod(hi - lo + 2 * size) / size ** 2) + 4; c = np.r_[rng.uniform(lo - size, hi + size, (n, 2)), [lo - 9, hi + 9, [lo[0] - 9, hi[1] + 9], [hi[0] + 9, lo[1] - 9]]]; h = rng.normal(0, amp, len(c)) + amp * rng.choice([0, 1.3], len(c))
        vs, _, fs, orig, *_ = delaunay_2d_cdt([Vector(q) for q in c], [], [], 0, 1e-6); v = np.array([tuple(q) for q in vs]); hv = np.array([h[o[0]] if o else 0 for o in orig])
        for f in fs:
            a, b, d = v[f[0]], v[f[1]], v[f[2]]; i0, i1 = np.searchsorted(xs, [min(a[0], b[0], d[0]), max(a[0], b[0], d[0])]); j0, j1 = np.searchsorted(ys, [min(a[1], b[1], d[1]), max(a[1], b[1], d[1])])
            if i1 <= i0 or j1 <= j0: continue
            X, Y = xs[i0:i1, None], ys[None, j0:j1]; det = (b[1] - d[1]) * (a[0] - d[0]) + (d[0] - b[0]) * (a[1] - d[1])
            l0 = ((b[1] - d[1]) * (X - d[0]) + (d[0] - b[0]) * (Y - d[1])) / det; l1 = ((d[1] - a[1]) * (X - d[0]) + (a[0] - d[0]) * (Y - d[1])) / det; l2 = 1 - l0 - l1; ok = (l0 >= -1e-7) & (l1 >= -1e-7) & (l2 >= -1e-7)
            out[i0:i1, j0:j1] += np.where(ok, l0 * hv[f[0]] + l1 * hv[f[1]] + l2 * hv[f[2]], 0)
    return out


def sheet(path, x0, x1, seed, amp, torn=True, step=.12):
    """Feuille qui suit un profil (y, z) ; path est une liste de points, la feuille court en x."""
    path = np.array(path, float); arc = np.r_[0, np.cumsum(np.linalg.norm(np.diff(path, axis=0), axis=1))]; step /= FINE
    v, x = np.linspace(0, arc[-1], int(arc[-1] / step)), np.linspace(x0, x1, int((x1 - x0) / step)); py, pz = np.interp(v, arc, path[:, 0]), np.interp(v, arc, path[:, 1])
    k = max(3, int(.5 / step)); ker = np.hanning(2 * k + 1); ker /= ker.sum(); ext = lambda q: np.convolve(np.r_[2 * q[0] - q[k:0:-1], q, 2 * q[-1] - q[-2:-k - 2:-1]], ker, "valid"); py, pz = ext(py), ext(pz)
    ny, nz = np.gradient(pz), -np.gradient(py); q = np.hypot(ny, nz); ny, nz = ny / q, nz / q; X, V = np.meshgrid(x, v, indexing="ij"); c = np.maximum(crumple(X, V, seed) * amp + .12, .02 + .03 * crumple(X, V, seed + 9))
    if torn:   # bord libre déchiré : la dernière rangée recule de façon irrégulière
        end = arc[-1] - 1.2 - 1.5 * wavy(x, 0 * x, .2, 3, seed + 3, 1.6) - .10 * wavy(x, 0 * x, 2.5, 4, seed + 4, 1.4); V = V * (end / arc[-1])[:, None]
        Y, Z, NY, NZ = [np.interp(V, v, q) for q in (py, pz, ny, nz)]
    else: Y, Z, NY, NZ = [np.repeat(q[None], len(x), 0) for q in (py, pz, ny, nz)]
    grad = np.hypot(*np.gradient(c, step)); return np.stack([X, Y + NY * c, Z + NZ * c], -1), False, {"plan": np.stack([X, V, np.full_like(X, seed)], -1), "pli": np.clip(1 - np.abs(grad) * .8, 0, 1)[..., None]}


# ---------------------------------------------------------------- remplissage

t0 = time.time()
skin, raffia, paper = pod_material(), raffia_material(), paper_material()
wood = wood_material("bois", 1.05, 1.0, 1.3, (1., .91, .74)); rust = plain("rouille", "3a241a", .62, .55)
KINDS = [bundle(s, skin, raffia) for s in (11, 12, 13, 14, 15)]
print("bottes", round(time.time() - t0, 1), "s", flush=True)

CELL = .1; NX, NY = int(2 * W / CELL) + 40, int(2 * D / CELL) + 40; FLOOR = -12.5
top = np.full((NX, NY), FLOOR)
def cells(p): return np.clip(((p[:, 0] + W) / CELL + 20).astype(int), 0, NX - 1), np.clip(((p[:, 1] + D) / CELL + 20).astype(int), 0, NY - 1)

def drop(kind, x, y, yaw, pitch, roll, sink=.45):
    pods, tie, pts = KINDS[kind]; M = Matrix.Rotation(yaw, 4, "Z") @ Matrix.Rotation(pitch, 4, "X") @ Matrix.Rotation(roll, 4, "Y"); R = np.array(M.to_3x3()); p = pts @ R.T + [x, y, 0]; slip = max(0, -D + .9 - p[:, 1].min()) - max(0, p[:, 1].max() - D + .7); y += slip; p[:, 1] += slip   # rien ne traverse la paroi
    i, j = cells(p); low = np.full((NX, NY), 1e9); np.minimum.at(low, (i, j), p[:, 2]); ok = low < 1e8; gap = (top[ok] - low[ok]); z = float(np.quantile(gap, .995)) - sink
    np.maximum.at(top, (i, j), p[:, 2] + z); M.translation = (x, y, z)
    for name, me in (("botte", pods), ("lien", tie)): ob = link(name, me); ob.matrix_world = M
    return z

rng = np.random.default_rng(77); rad = math.radians
for q in range(8):      # lit de bottes en travers, à peine visible
    drop(q % 5, -23.5 + (q % 4) * 16 + rng.normal(0, .5), (-9.5 if q < 4 else 1.5) + rng.normal(0, .5), rad(90 + rng.normal(0, 4)), 0, rng.uniform(0, TAU))
for q in range(4):      # rangée du fond, couchée en long contre la paroi
    drop((q + 2) % 5, -21 + q * 14.5 + rng.normal(0, 1), 9.9 + rng.normal(0, .4), rad(90 + rng.normal(0, 4) + 180 * (q % 2)), rad(rng.normal(0, 3)), rng.uniform(0, TAU))
xs = np.linspace(-26, 26, 13)
for q in rng.permutation(13):   # rangée de devant, pointes vers nous
    drop(int((q * 3 + 1) % 5), xs[q] + rng.normal(0, .5), -3.9 + rng.normal(0, .6), rad(rng.normal(0, 8) + (180 if q in (1, 4, 6, 9, 11) else 0)), rad(rng.normal(0, 2.5)), rng.uniform(0, TAU))
drop(3, 2.2, -1.2, rad(-38), rad(3), 1.0, .6)           # la botte vedette, posée de travers
drop(0, -14.5, 1.5, rad(52), rad(-4), 2.4, .6); drop(4, 17.5, .5, rad(28), rad(4), 4.2, .6)
SURF = float(np.quantile(top[30:-30, 30:-30], .55)); print("surface des bottes", round(SURF, 1), flush=True)

def loose(seed, x, y, heading):
    """Gousse libre : souple, elle épouse ce qui est dessous."""
    r = np.random.default_rng(seed); L = r.uniform(14.5, 18); ns = int(330 * FINE); s = np.linspace(0, L, ns); a = heading + sum(r.normal(0, .17) * np.sin(r.uniform(.2, .5) * s + r.uniform(0, 6)) for _ in range(3)) + r.choice([-1, 1]) * r.uniform(.6, 2.6) * ss(L - 3.2, L - .1, s)
    px, py = np.cumsum(np.cos(a)) * s[1], np.cumsum(np.sin(a)) * s[1]; px += x - px[ns // 2]; py += y - py[ns // 2]; g = r.uniform(.31, .40); need = np.full(ns, -99.)
    for off in (-.3, 0, .3):
        i, j = cells(np.stack([px - np.sin(a) * off, py + np.cos(a) * off], -1)); need = np.maximum(need, top[i, j] + g * .75 - off * off)
    w = int(12 * FINE); roof = np.lib.stride_tricks.sliding_window_view(np.pad(need, w, mode="edge"), 2 * w + 1).max(1); w2 = int(40 * FINE); ker = np.hanning(2 * w2 + 1); pz = np.convolve(np.pad(roof, w2, mode="edge"), ker / ker.sum(), "valid") - .55; pz = np.maximum(np.maximum.accumulate(pz + .42 * s) - .42 * s, (np.maximum.accumulate((pz - .42 * s)[::-1]))[::-1] + .42 * s); pz = np.convolve(np.pad(pz, 9, mode="edge"), np.ones(19) / 19, "valid")
    part = pod_part(r, s, np.stack([px, py, pz], -1), np.array([.02, .03, 1.]), g, int(136 * FINE), np.clip(r.normal(.7, .12), .1, .95)); i, j = cells(part[0].reshape(-1, 3)); np.maximum.at(top, (i, j), part[0].reshape(-1, 3)[:, 2]); return part

free = [loose(300 + k, *c) for k, c in enumerate(((-8.5, -5.5, .12), (9.5, -6.5, 2.95), (-9.5, .5, .35), (-21, -5, .2), (20, -6, 3.3)))]
link("gousses libres", build("gousses libres", free, skin)[0])

link("parois", build("parois", walls(), wood)[0])
LID = link("couvercle", build("couvercle", lid(), wood_material("bois du couvercle", .75, 1.0, 1.3, (1., .90, .72)))[0]); LID.location = (0, D + TH, .25)
ng = np.random.default_rng(9); heads = []
for x in (-W - .6, -W * .55, -4.2, 7.4, W * .6, W + .6):
    for z in (-1.9, -6.9, -11.2, -16.0): heads.append(((x + ng.normal(0, .35), -D - TH - .02, z + ng.normal(0, .4)), (0, -1, 0)))
heads += [((x + ng.normal(0, .3), -D - TH / 2 + ng.normal(0, .15), .02), (0, 0, 1)) for x in (-W - .8, -7.5, 5.1, 16, W + .8)]
link("clous", nails(heads, rust))
# Papier : au fond et contre les parois ; son bord déchiré dépasse un peu de la malle.
link("papier", build("papier", [
    sheet([(D - .5, FLOOR + 1), (D - .45, -6), (D - .5, -1.2)], -W + .2, W - .2, 51, .9),
    sheet([(-D + 1.0, FLOOR), (-D + .7, -4), (-D + .45, -.6), (-D + .05, .9), (-D - .5, 2.4)], -W + .2, W - .2, 52, .8),
    sheet([(-D, FLOOR), (D, FLOOR)], -W, W, 53, .4, False, .2)], paper)[0])
print("scène", round(time.time() - t0, 1), "s", flush=True)
me, _ = build("sol", [(np.array([[[-400, -400, -H - 1.], [400, -400, -H - 1]], [[-400, 90, -H - 1], [400, 90, -H - 1]]])[..., :], False, {}), (np.array([[[-400, 90, -H - 1.], [400, 90, -H - 1]], [[-400, 90, 300], [400, 90, 300]]]), False, {})], plain("pièce", "2a1d14", .85)); link("pièce", me)

# ---------------------------------------------------------------- lumière : une fenêtre, ses montants, l'ombre de la pièce

SUN0 = float(os.environ.get("SOLEIL", 8.))
TO_SUN = Vector((-.66, -.15, .74)).normalized()
sun = bpy.data.lights.new("soleil", "SUN"); sun.energy, sun.angle, sun.color = float(os.environ.get("SOLEIL", 8.)), rad(.75), (1, .87, .66); so = link("soleil", sun); so.rotation_euler = (-TO_SUN).to_track_quat("-Z", "Y").to_euler()
GU = Vector((0, 0, 1)).cross(TO_SUN).normalized(); GV = TO_SUN.cross(GU).normalized(); GDIST = 170.
# Carreaux dans le plan perpendiculaire au soleil : (u0, u1, v0, v1)
# u court d'avant en arrière de la malle (le couvercle reste à l'ombre), v de gauche à droite.
PANES = [(-12.6, 2.6, -8.6, -.7), (4., 13.6, -8.6, -.7), (-12.6, 2.6, .7, 8.6), (4., 13.6, .7, 8.6)]
def gobo():
    us, vs = sorted({-260, 260, *[p for q in PANES for p in q[:2]]}), sorted({-260, 260, *[p for q in PANES for p in q[2:]]}); parts = []
    for a, b in zip(us, us[1:]):
        for c, d in zip(vs, vs[1:]):
            if any(p[0] <= a and b <= p[1] and p[2] <= c and d <= p[3] for p in PANES): continue
            parts.append((np.array([[[a, c, 0], [b, c, 0]], [[a, d, 0], [b, d, 0]]], float), False, {}))
    ob = link("volet", build("volet", parts, plain("volet", "000000", 1))[0]); ob.visible_camera = ob.visible_glossy = ob.visible_diffuse = ob.visible_transmission = False; return ob
SHUTTER = gobo(); SKEW = rad(9)
area = bpy.data.lights.new("ciel", "AREA"); area.shape, area.size, area.size_y, area.color = "RECTANGLE", 70, 90, (.80, .90, 1.); SKY = link("ciel", area)
warm = bpy.data.lights.new("rebond", "AREA"); warm.shape, warm.size, warm.size_y, warm.color, warm.energy = "RECTANGLE", 60, 60, (1, .78, .56), float(os.environ.get("REBOND", 9000)); wo = link("rebond", warm); wo.location = (-115, -62, 34); wo.rotation_euler = (-Vector(wo.location)).to_track_quat("-Z", "Y").to_euler()
world = bpy.data.worlds.new("pièce"); scene.world = world; world.use_nodes = True; world.node_tree.nodes["Background"].inputs[0].default_value = (1, .82, .62, 1); world.node_tree.nodes["Background"].inputs[1].default_value = .05

cam = bpy.data.cameras.new("appareil"); CAM = link("appareil", cam); scene.camera = CAM; cam.sensor_width = 36; cam.lens = 72
cam.dof.use_dof, cam.dof.aperture_blades = True, 9

def pose(f):
    """Tout dépend du seul numéro d'image."""
    u = (f - 1) / max(TOTAL - 1, 1); sweep = mix(-11., 7.5, u * .85 + .15 * float(ss(0, 1, u)))
    M = Matrix((GU, GV, TO_SUN)).transposed().to_4x4() @ Matrix.Rotation(SKEW, 4, "Z"); M.translation = TO_SUN * GDIST + GV * sweep; SHUTTER.matrix_world = M
    swing = mix(-14, 22, u); SKY.location = (-95, 45 + swing, 85); SKY.rotation_euler = (-Vector(SKY.location)).to_track_quat("-Z", "Y").to_euler(); area.energy = float(os.environ.get("CIEL", 52000))
    shut = float(ss(.60, .985, u)); sun.energy = SUN0 * mix(1, .6, float(ss(.8, 1, u))); LID.rotation_euler = (-rad(mix(109, 50, shut)), 0, 0)
    tgt = Vector((mix(-1.1, 1.3, u), .8, -2.2)) if not WIDE else Vector((mix(-1.6, 1.8, u), .6, -2.6)); dist = mix(80, 74, u) if not WIDE else mix(84, 78, u); el = rad(mix(44, 46.5, u)); az = rad(mix(-4, 3, u))
    CAM.location = tgt + Vector((math.sin(az) * math.cos(el), -math.cos(az) * math.cos(el), math.sin(el))) * dist; CAM.rotation_euler = (tgt - CAM.location).to_track_quat("-Z", "Y").to_euler(); CAM.rotation_euler.rotate_axis("Z", rad(-1.2))
    focus = (CAM.location - Vector((2, -2.6, SURF + 3.5))).length; cam.dof.focus_distance = focus; cam.dof.aperture_fstop = (5. if not WIDE else 5.6) / 100 * 1.0
    bpy.context.view_layer.update(); return u, focus


# ---------------------------------------------------------------- développement : poussière, halo, vignettage, grain

def blur(x, r):
    h, w = x.shape[:2]; fy, fx = np.fft.fftfreq(h)[:, None, None], np.fft.rfftfreq(w)[None, :, None]
    return np.fft.irfft2(np.fft.rfft2(x, axes=(0, 1)) * np.exp(-2 * (np.pi * r) ** 2 * (fx ** 2 + fy ** 2)), (h, w), axes=(0, 1)).astype(np.float32)

DN = 420; dr = np.random.default_rng(8)
DUST = {"p": dr.uniform((-26, -18, -2), (26, 14, 34), (DN, 3)), "v": dr.normal((.25, .05, -.10), (.35, .25, .22), (DN, 3)), "a": dr.uniform(.3, 1.6, (DN, 3)), "w": dr.uniform(.3, 1.1, (DN, 3)), "q": dr.uniform(0, TAU, (DN, 3)), "b": dr.lognormal(-.5, .75, DN), "k": dr.uniform(1, 4, DN)}

def dust_layer(f, focus):
    """Grains de poussière : suivis en 3D, visibles seulement dans le rai, flous selon leur distance."""
    t = (f - 1) / 30 * (252 / TOTAL if TOTAL < 252 else 1); d = DUST; p = d["p"] + d["v"] * t + d["a"] * np.sin(d["w"] * t + d["q"]); cm, out = np.array(CAM.matrix_world.inverted()), np.zeros((RY, RX, 3), np.float32)
    gm = np.array(SHUTTER.matrix_world.inverted()); h = np.c_[p, np.ones(DN)]; g = h @ gm.T; lit = np.zeros(DN)
    for a, b, c, e in PANES: lit = np.maximum(lit, ss(a - .8, a + .8, g[:, 0]) * ss(b + .8, b - .8, g[:, 0]) * ss(c - .8, c + .8, g[:, 1]) * ss(e + .8, e - .8, g[:, 1]))
    li = np.array(LID.matrix_world.inverted()); o = h @ li.T; s = np.array(LID.matrix_world.inverted().to_3x3() @ TO_SUN); hit = -o[:, 2] / (s[2] + 1e-9); yy, xx = o[:, 1] + hit * s[1], o[:, 0] + hit * s[0]
    lit = lit * ~((hit > 0) & (yy < 0) & (yy > -33) & (np.abs(xx) < W + 3)); q = h @ cm.T; z = -q[:, 2]; flen = cam.lens / 36 * max(RX, RY)
    sx, sy = RX / 2 + q[:, 0] / z * flen, RY / 2 - q[:, 1] / z * flen; A = cam.lens / 10 / (cam.dof.aperture_fstop * 100); coc = np.abs(z - focus) / z * A * flen / focus / 2; coc = coc * .55
    unitpx = max(RX, RY) / 1920
    for i in np.nonzero(lit > .02)[0]:
        r = math.hypot(coc[i], .8 * unitpx + .25); R = int(r + 3); x0, y0 = int(sx[i]), int(sy[i])
        if not (R < x0 < RX - R - 1 and R < y0 < RY - R - 1): continue
        yy, xx = np.mgrid[y0 - R:y0 + R + 1, x0 - R:x0 + R + 1]; e = np.hypot(xx - sx[i], yy - sy[i]); disc = np.clip((r - e) / max(.9, r * .22) + .5, 0, 1); glint = .65 + .35 * math.sin(d["k"][i] * t * 2 + d["q"][i, 0])
        out[y0 - R:y0 + R + 1, x0 - R:x0 + R + 1] += (disc * min(.6, 3.4 * d["b"][i] * lit[i] * glint * (unitpx / r) ** 1.35))[..., None] * np.array([1, .86, .66], np.float32)
    return out

def develop(path, final, f, focus):
    im = bpy.data.images.load(path, check_existing=False); im.colorspace_settings.name = "Non-Color"; buf = np.empty(RX * RY * 4, np.float32); im.pixels.foreach_get(buf); bpy.data.images.remove(im)
    a = buf.reshape(RY, RX, 4)[::-1, :, :3].copy(); k = max(RX, RY) / 1920; rn = np.random.default_rng(1000 + f)
    d = dust_layer(f, focus); a = a + d * (1 - a); a = a * .8 + blur(a, .7 * k) * .2; hi = np.clip(a - .68, 0, 1); a = a + blur(hi, 8 * k) * np.array([.45, .24, .12], np.float32) + blur(hi, 46 * k) * np.array([.34, .24, .15], np.float32)
    y, x = np.mgrid[0:RY, 0:RX]; e = np.hypot((x - RX / 2) / (RX / 2), (y - RY / 2) / (RY / 2)); a *= (1 - .16 * np.clip(e, 0, 1.5) ** 2.4)[..., None].astype(np.float32)
    a = np.clip(a, 0, 1); l = a.mean(-1, keepdims=True); g = rn.normal(0, 1, (RY, RX, 3)).astype(np.float32) * .4 + rn.normal(0, 1, (RY, RX, 1)).astype(np.float32) * .8; g = blur(g, .6); g /= g.std(); a = a + .004 + g * .0125 * (.45 + 1.3 * np.sqrt(np.clip(l * (1 - l), 0, 1)))
    o = np.ones((RY, RX, 4), np.float32); o[..., :3] = np.clip(a, 0, 1); im = bpy.data.images.new("sortie", RX, RY, alpha=False); im.colorspace_settings.name = "Non-Color"; im.pixels.foreach_set(o[::-1].ravel()); im.filepath_raw, im.file_format = final + ".tmp.png", "PNG"; im.save(); bpy.data.images.remove(im); os.replace(final + ".tmp.png", final)


# ---------------------------------------------------------------- rendu

scene.render.engine = "CYCLES"; gpu = None; prefs = bpy.context.preferences.addons["cycles"].preferences
if not os.environ.get("CPU"):
    for kind in ("OPTIX", "CUDA", "HIP", "METAL"):
        try: prefs.compute_device_type = kind; prefs.refresh_devices()
        except Exception: continue
        if any(d.type == kind for d in prefs.devices):
            for d in prefs.devices: d.use = d.type == kind
            gpu = kind; break
print("calcul sur", gpu or "processeur", flush=True)
c = scene.cycles; c.device = "GPU" if gpu else "CPU"; c.samples, c.use_adaptive_sampling, c.adaptive_threshold = SPP, True, .01
c.use_denoising, c.denoiser, c.denoising_prefilter, c.denoising_input_passes = True, "OPENIMAGEDENOISE", "ACCURATE", "RGB_ALBEDO_NORMAL"
if gpu: c.denoising_use_gpu = True
c.max_bounces, c.diffuse_bounces, c.glossy_bounces, c.transmission_bounces, c.sample_clamp_indirect, c.caustics_reflective = 8, 4, 3, 3, 6, False
scene.render.use_persistent_data = True; scene.render.resolution_x, scene.render.resolution_y = RX, RY
scene.view_settings.view_transform = "AgX"; scene.view_settings.look = "AgX - Medium High Contrast"; scene.view_settings.exposure = float(os.environ.get("EXPO", 2.7))
scene.render.image_settings.file_format = "PNG"; scene.render.image_settings.color_mode = "RGB"; scene.render.image_settings.color_depth = "16"
if os.environ.get("CADRE"):   # essai sur un morceau d'image : x0,x1,y0,y1 de 0 à 1
    b = list(map(float, os.environ["CADRE"].split(","))); rr = scene.render; rr.use_border = True; rr.border_min_x, rr.border_max_x, rr.border_min_y, rr.border_max_y = b
for f in range(FIRST, LAST + 1):
    final = f"{OUT}/{f:03d}.png"
    if os.path.exists(final): continue
    t1 = time.time(); u, focus = pose(f); c.seed = f; raw = f"{OUT}/{f:03d}.brut.png"; scene.render.filepath = raw; bpy.ops.render.render(write_still=True)
    develop(raw, final, f, focus); os.remove(raw); print(f"image {f} en {time.time() - t1:.1f} s", flush=True)
