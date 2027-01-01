"""Vanille (Vanilla planifolia) en sous-bois, rendu photo.
    python scene.py <dossier> <LxH> <échantillons> <fleur|liane>        1 unité = 10 cm
"""
import math, sys, time
import numpy as np, bpy
from mathutils import Vector
OUT = sys.argv[1]; RX, RY = map(int, sys.argv[2].split("x")); SPP = int(sys.argv[3]); SHOT = sys.argv[4]
V = lambda *a: np.array(a, float); unit = lambda v: v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-12); rad = math.radians
mix = lambda a, b, t: a + (b - a) * t
def ss(a, b, x): t = np.clip((np.asarray(x, float) - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def srgb(h): c = np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]); return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)
def wob(x, rng, f0=1, n=5, fall=.6):   # bruit lisse à une dimension
    x = np.asarray(x, float); return sum(fall ** i * np.sin(x * f0 * 1.9 ** i + rng.uniform(0, 6.28)) for i in range(n)) / sum(fall ** i for i in range(n))
bpy.ops.wm.read_factory_settings(use_empty=True); scene = bpy.context.scene

# ---------------------------------------------------------------- matières
class G:
    def __init__(s, name):
        s.m = bpy.data.materials.new(name); s.m.use_nodes = True; s.t = s.m.node_tree; s.b = s.t.nodes["Principled BSDF"]; s.out = s.t.nodes["Material Output"]
        s.co = s.n("TexCoord"); s.col = s.n("VertexColor"); s.col.layer_name = "Col"; s.uv = s.co.outputs["UV"]; s.ob = s.co.outputs["Object"]
    def n(s, k, **p):
        x = s.t.nodes.new("ShaderNode" + k)
        for a, v in p.items(): setattr(x, a, v)
        return x
    def l(s, a, b): s.t.links.new(a, b)
    def put(s, sock, v):
        if hasattr(v, "node"): s.l(v, sock)
        else: sock.default_value = (*v, 1) if sock.type == "RGBA" and len(v) == 3 else v
    def mapped(s, src, scale): x = s.n("Mapping"); s.l(src, x.inputs["Vector"]); x.inputs["Scale"].default_value = scale; return x.outputs["Vector"]
    def noise(s, src, scale, detail=6, rough=.55, sc3=None, dist=0):
        x = s.n("TexNoise"); s.l(s.mapped(src, sc3) if sc3 else src, x.inputs["Vector"]); x.inputs["Scale"].default_value = scale; x.inputs["Detail"].default_value = detail; x.inputs["Roughness"].default_value = rough; x.inputs["Distortion"].default_value = dist; return x.outputs["Fac"]
    def vor(s, src, scale, feat="F1", sc3=None): x = s.n("TexVoronoi", feature=feat); s.l(s.mapped(src, sc3) if sc3 else src, x.inputs["Vector"]); x.inputs["Scale"].default_value = scale; return x.outputs["Distance"]
    def rng(s, v, a, b, c, d): x = s.n("MapRange", interpolation_type="SMOOTHSTEP"); s.put(x.inputs["Value"], v); [s.put(x.inputs[i + 1], q) for i, q in enumerate((a, b, c, d))]; return x.outputs["Result"]
    def math(s, op, a, b=0.): x = s.n("Math", operation=op); s.put(x.inputs[0], a); s.put(x.inputs[1], b); return x.outputs[0]
    def mix(s, f, a, b, mode="MIX"): x = s.n("MixRGB", blend_type=mode); s.put(x.inputs[0], f); s.put(x.inputs[1], a); s.put(x.inputs[2], b); return x.outputs[0]
    def bump(s, h, strength, dist, prev=None):
        x = s.n("Bump"); s.l(h, x.inputs["Height"]); x.inputs["Strength"].default_value = strength; x.inputs["Distance"].default_value = dist
        if prev: s.l(prev, x.inputs["Normal"])
        return x.outputs["Normal"]
    def set(s, **k):
        for a, v in k.items(): s.put(s.b.inputs[a.replace("_", " ")], v)

def plant(name, veins, rough, coat, trans, sss, spot, cell, tcol, blotch=.16, vein_s=.25, sheen=0.):
    """Tissu végétal : nervures parallèles, taches, poussière, lumière qui traverse."""
    g = G(name); c = g.col.outputs["Color"]
    vv = g.noise(g.uv, 1, 3, .5, (1.6, veins, 1)); big = g.noise(g.ob, 3.2, 4); fine = g.noise(g.ob, 22, 5)
    c = g.mix(1., c, g.rng(big, .3, .7, 1 - blotch, 1 + blotch), "MULTIPLY"); c = g.mix(1., c, g.rng(fine, .3, .7, .93, 1.07), "MULTIPLY"); c = g.mix(1., c, g.rng(vv, .3, .7, .88, 1.1), "MULTIPLY")
    sp = g.rng(g.vor(g.ob, 11), .02, .09, 1, 0); sp = g.math("MULTIPLY", sp, g.rng(g.noise(g.ob, 1.7, 2), .52, .66, 0, spot)); c = g.mix(sp, c, srgb("7a6a35"))
    dust = g.math("MULTIPLY", g.rng(g.noise(g.ob, 45, 3), .5, .72, 0, 1), g.rng(big, .42, .7, 0, .16 * (spot > 0))); surf = g.mix(dust, c, srgb("a39a80"))
    g.set(Base_Color=surf, Roughness=g.rng(fine, .25, .75, rough - .09, rough + .12), Coat_Weight=coat, Coat_Roughness=.2, Subsurface_Weight=sss, Subsurface_Radius=(.5, .6, .12), Subsurface_Scale=.06, Specular_IOR_Level=.5, Sheen_Weight=sheen)
    nrm = g.bump(vv, vein_s, .006); nrm = g.bump(g.noise(g.ob, 5, 3), .35, .03, nrm); nrm = g.bump(g.vor(g.ob, cell), .22, .0016, nrm); g.l(nrm, g.b.inputs["Normal"])
    if trans:
        tr = g.n("BsdfTranslucent"); g.l(g.mix(.75, c, tcol, "MULTIPLY"), tr.inputs["Color"]); g.l(nrm, tr.inputs["Normal"])
        mx = g.n("MixShader"); mx.inputs[0].default_value = trans; g.l(g.b.outputs[0], mx.inputs[1]); g.l(tr.outputs[0], mx.inputs[2]); g.l(mx.outputs[0], g.out.inputs["Surface"])
    return g.m
M_LEAF = plant("feuille", 38, .36, .22, .34, .0, .55, 75, (1.9, 1.75, .45), .2, .3)
M_STEM = plant("tige", 7, .46, .06, 0, .12, .8, 60, (1, 1, 1), .26, .5)
M_TEP = plant("sepale", 24, .37, .08, .40, .12, .07, 130, (1.5, 1.45, .75), .07, .2)
M_LIP = plant("labelle", 30, .42, .05, .5, .15, 0, 120, (1.3, 1.3, .6), .06, .45)
M_ROOT = plant("racine", 5, .75, 0, 0, .05, .8, 50, (1, 1, 1), .35, .5)
def bark():
    g = G("ecorce"); P = g.ob
    f = g.noise(P, 1, 10, .62, (7, 7, 1.5), .6); pl = g.vor(P, 1, "DISTANCE_TO_EDGE", (6, 6, 1.9)); fin = g.noise(P, 16, 9, .65)
    c = g.mix(g.rng(f, .32, .68, 0, 1), srgb("2b1e15"), srgb("84705a")); c = g.mix(1., c, g.rng(pl, 0, .12, .35, 1.), "MULTIPLY"); c = g.mix(1., c, g.rng(fin, .3, .7, .72, 1.25), "MULTIPLY")
    li = g.rng(g.noise(P, 2.1, 7, .62), .57, .63, 0, .75); c = g.mix(li, c, g.mix(g.noise(P, 30, 3), srgb("8d9479"), srgb("bfc3a8")))
    mo = g.math("MULTIPLY", g.rng(g.noise(P, 1.5, 8, .68, None), .50, .60, 0, 1), .85); c = g.mix(mo, c, g.mix(g.noise(P, 60, 2), srgb("26330e"), srgb("5f7424")))
    g.set(Base_Color=c, Roughness=.88, Specular_IOR_Level=.25)
    n = g.bump(g.rng(pl, 0, .16, 0, 1), .8, .05); n = g.bump(f, .9, .07, n); n = g.bump(fin, .7, .02, n); g.l(n, g.b.inputs["Normal"]); return g.m
M_BARK = bark()
def glass():
    g = G("eau"); g.set(Base_Color=(1, 1, 1), Roughness=0., IOR=1.33, Transmission_Weight=1.); lp = g.n("LightPath"); tr = g.n("BsdfTransparent"); mx = g.n("MixShader"); g.l(g.math("MAXIMUM", lp.outputs["Is Shadow Ray"], lp.outputs["Is Diffuse Ray"]), mx.inputs[0]); g.l(g.b.outputs[0], mx.inputs[1]); g.l(tr.outputs[0], mx.inputs[2]); g.l(mx.outputs[0], g.out.inputs["Surface"]); return g.m
M_EAU = glass()

# ---------------------------------------------------------------- maillages
def add(name, P, cols, uv, mat, wrap=False, sub=1, solid=0., hide=False):
    """P : grille (nu, nv, 3)."""
    nu, nv = P.shape[:2]; me = bpy.data.meshes.new(name); i, j = np.meshgrid(np.arange(nu - 1), np.arange(nv if wrap else nv - 1), indexing="ij"); k = (j + 1) % nv
    F = np.stack([i * nv + j, i * nv + k, (i + 1) * nv + k, (i + 1) * nv + j], -1).reshape(-1, 4)
    me.vertices.add(nu * nv); me.vertices.foreach_set("co", P.ravel()); me.loops.add(F.size); me.loops.foreach_set("vertex_index", F.ravel()); me.polygons.add(len(F)); me.polygons.foreach_set("loop_start", np.arange(0, F.size, 4))
    me.polygons.foreach_set("use_smooth", np.ones(len(F), bool)); me.update(calc_edges=True); me.materials.append(mat)
    c = np.ones((nu * nv, 4)); c[:, :3] = np.clip(np.broadcast_to(cols, P.shape), 0, 1).reshape(-1, 3); me.color_attributes.new("Col", "FLOAT_COLOR", "POINT").data.foreach_set("color", c.ravel())
    U = np.stack(np.broadcast_arrays(*uv), -1).reshape(-1, 2); me.uv_layers.new(name="UV").data.foreach_set("uv", U[F.ravel()].ravel())
    o = bpy.data.objects.new(name, me); scene.collection.objects.link(o); o.hide_render = hide
    if solid: m = o.modifiers.new("s", "SOLIDIFY"); m.thickness = solid; m.offset = 0
    if sub: m = o.modifiers.new("d", "SUBSURF"); m.levels = m.render_levels = sub
    return o
def frames(pts, ref=None):
    T = unit(np.gradient(pts, axis=0)); u = ref if ref is not None else (V(0, -1, .2) if abs(T[0][1]) < .8 else V(1, 0, 0)); U = []
    for t in T: u = unit(u - t * u.dot(t)); U.append(u)
    U = np.array(U); return T, U, np.cross(T, U)
def tube(name, pts, r, col, mat, sides=24, lump=None, ref=None, cap=True):
    pts = np.asarray(pts, float); n = len(pts); r = np.broadcast_to(r, n).astype(float).copy(); col = np.broadcast_to(col, (n, 3)).astype(float)
    if cap:   # bouts arrondis
        d0, d1 = unit(pts[0] - pts[1]), unit(pts[-1] - pts[-2]); e = (.5, .85, 1.0); z = (.86, .5, .02)
        pts = np.vstack([[pts[0] + d0 * r[0] * k for k in e[::-1]], pts, [pts[-1] + d1 * r[-1] * k for k in e]]); r = np.r_[[r[0] * k for k in z[::-1]], r, [r[-1] * k for k in z]]; col = np.vstack([np.repeat(col[:1], 3, 0), col, np.repeat(col[-1:], 3, 0)])
    s = np.r_[0, np.cumsum(np.linalg.norm(np.diff(pts, axis=0), axis=1))]; _, U, W = frames(pts, ref); a = np.linspace(0, 2 * np.pi, sides, False)
    R = r[:, None] * (lump(s[:, None], a[None]) if lump else 1); P = pts[:, None] + (U[:, None] * np.cos(a)[None, :, None] + W[:, None] * np.sin(a)[None, :, None]) * R[..., None]
    return add(name, P, col[:, None], (s[:, None], a[None] / 6.283), mat, True, 1)
def bez(a, b, c, d, n=24): t = np.linspace(0, 1, n)[:, None]; return (1 - t) ** 3 * a + 3 * (1 - t) ** 2 * t * b + 3 * (1 - t) * t * t * c + t ** 3 * d

wet = []   # endroits où poser des gouttes : (point, normale)
LD, LL, LY = srgb("27471a"), srgb("4a7426"), srgb("a3b552")
def leaf(base, dirn, face, L, W, rng, o=1., droop=.9, curl=.5, age=0., bite=0, drops=0, name="feuille", mat=None, res=(46, 23), hide=False):
    """Feuille en lanière : gouttière au milieu, bords qui ondulent, pointe fine, petit pétiole tordu."""
    nu, nv = res; u = np.linspace(0, 1, nu); v = np.linspace(-1, 1, nv); d = unit(dirn); up = unit(face - d * face.dot(d)); p = np.array(base, float); pts, Ns = [], []
    ang = np.cumsum(np.r_[0, np.full(nu - 1, 1)]) / (nu - 1); bend = droop * (ang ** 1.5) + .10 * wob(u * 3, rng) ; side = .18 * wob(u * 2.2, rng) - 0
    side = side - side[0]; bend = bend - bend[0]; lat = unit(np.cross(d, up))
    for i in range(nu):
        t = d * math.cos(bend[i]) - up * math.sin(bend[i]); t = unit(t + lat * side[i]); nn = unit(np.cross(lat, t)); nn = nn if nn.dot(up) > -.2 else -nn; pts.append(p.copy()); Ns.append(nn); p = p + t * L / (nu - 1)
    pts, Ns = np.array(pts), np.array(Ns); T = unit(np.gradient(pts, axis=0)); B = unit(np.cross(Ns, T)); tw = curl * .5 * (u - .1) + .12 * wob(u * 4, rng); B, Ns = B * np.cos(tw)[:, None] + Ns * np.sin(tw)[:, None], Ns * np.cos(tw)[:, None] - B * np.sin(tw)[:, None]
    prof = np.clip((u - .035) / .965, 0, 1); w = W * .5 * (np.sin(np.pi * prof ** .82) ** .62) * (1 - .30 * prof ** 5); w = np.maximum(w * (1 - ss(.93, 1, u) * .5), .028 * (1 - ss(.03, .12, u)) + .002)
    edge = np.stack([w * (1 + .035 * wob(u * 14, rng)), w * (1 + .035 * wob(u * 14, rng))], 1); brown = np.zeros((nu, 2))
    for _ in range(bite):
        c, q, h, s_ = rng.uniform(.25, .85), rng.uniform(.018, .04), rng.uniform(.22, .5), rng.integers(2); m = np.clip(1 - ((u - c) / q) ** 2, 0, 1) ** .5; edge[:, s_] *= 1 - h * m; brown[:, s_] = np.maximum(brown[:, s_], np.clip(1 - ((u - c) / (q * 1.5)) ** 2, 0, 1))
    E = np.where(v[None] < 0, edge[:, :1], edge[:, 1:]); roll = mix(2.4, .0, ss(0, .75, o)); av = np.abs(v)[None]
    x = v[None] * E; gut = (.34 * (1 - u * .55)[:, None]) * (np.sqrt(av ** 2 + .012) - .11) * E; wave = .05 * W * av ** 2 * (wob(u * 9, rng)[:, None] * (v[None] < 0) + wob(u * 8, rng)[:, None] * (v[None] >= 0)); cup = -.10 * E * av ** 3
    if roll > .02: be = v[None] * roll; R = E / max(roll, 1e-3); x, gut = R * np.sin(be), R * (1 - np.cos(be))
    P = pts[:, None] + B[:, None] * x[..., None] + Ns[:, None] * (gut + wave + cup)[..., None]
    rib = np.exp(-(v / .055) ** 2)[None, :, None]; tint = rng.uniform(0, 1); c = mix(LD, LL, tint * .6 + .2)[None, None] * mix(.86, 1.16, av)[..., None]; c = mix(c, LY, .30 * rib + .07 * (av ** 10)[..., None]); c = mix(c, LY, (.75 * (1 - ss(.25, 1, o)) + 0)); c = mix(c, srgb("b59a3c"), age * ss(.45, 1, u + .2 * wob(u * 6, rng))[:, None, None]) ; Bn = (brown[:, :1] * (v[None] < 0) + brown[:, 1:] * (v[None] > 0)) * ss(.62, 1, av); c = mix(c, srgb("5d4522"), .85 * Bn[..., None]); c = mix(c, srgb("8a6a35"), (.55 * ss(.965, 1, u))[:, None, None])
    for _ in range(drops): i, j = rng.integers(6, nu - 6), rng.integers(3, nv - 3); wet.append((P[i, j], Ns[i], rng.uniform(.010, .028)))
    return add(name, P, c, (u[:, None] * 1.0, v[None] * .5 + .5), mat or M_LEAF, False, 1, .022 * min(1, W / .4), hide)

TB, TT, TG = srgb("93b038"), srgb("bccd68"), srgb("6b9029")
def tepal(o0, A, X, Y, psi, L, W, o, rng, tilt, curve, twist, keel, late=0.):
    """Sépale ou pétale charnu. o : 0 en bouton, 1 ouvert."""
    nu, nv = 48, 21; u = np.linspace(0, 1, nu); v = np.linspace(-1, 1, nv); e = X * math.cos(psi) + Y * math.sin(psi); tg = -X * math.sin(psi) + Y * math.cos(psi)
    opened = rad(tilt) * ss(-.25, .32, u) + curve * u ** 1.7 + .09 * wob(u * 4, rng); closed = .42 - .95 * u; ph = mix(closed, opened, o); sw = .10 * wob(u * 2.5, rng) * o; sw = sw - sw[0]
    T = unit(e[None] * np.sin(ph)[:, None] + A[None] * np.cos(ph)[:, None] + tg[None] * sw[:, None]); C = o0 + e * .035 + np.vstack([np.zeros(3), np.cumsum(T[:-1] * L / (nu - 1), 0)]); N = unit(np.cross(T, np.broadcast_to(tg, T.shape))); N = N * np.sign((N @ A))[:, None] if o > .5 else -unit(e[None] * np.cos(ph)[:, None] - A[None] * np.sin(ph)[:, None]); B = unit(np.cross(N, T))
    tw = twist * u ** 1.3 * o; B, N = B * np.cos(tw)[:, None] + N * np.sin(tw)[:, None], N * np.cos(tw)[:, None] - B * np.sin(tw)[:, None]
    w = W * .5 * np.maximum(np.sin(np.pi * np.clip(u * .955 + .045, 0, 1) ** .95) ** .70 * (1 - .28 * u ** 4), .05); w = w * (1 - .55 * (1 - ss(0, .22, u))); E = w[:, None] * (1 + .03 * np.where(v[None] < 0, wob(u * 11, rng)[:, None], wob(u * 11, rng)[:, None])); av = np.abs(v)[None]
    cup = mix(1.5, .55, o) * (av ** 2) * E * mix(1, .25, ss(.2, 1, u))[:, None]; ridge = -keel * .030 * np.exp(-(av / .16) ** 2) * (1 - u[:, None] ** 2); ruf = .028 * W / .2 * av ** 3 * np.where(v[None] < 0, wob(u * 7, rng)[:, None], wob(u * 8, rng)[:, None]) * o * (.3 + u[:, None]); hook = .05 * ss(.9, 1, u)[:, None]
    P = C[:, None] + B[:, None] * (v[None] * E)[..., None] + N[:, None] * (cup + ridge + ruf + hook)[..., None]
    c = mix(TB, TT, ss(.0, .75, u)[:, None, None] * .75 + .15 * av[..., None]); c = mix(c, TG, (.55 * (1 - ss(0, .30, u)) + .55 * ss(.88, 1, u))[:, None, None]); c = mix(c, TG, .30 * np.exp(-(v / .10) ** 2)[None, :, None] * (1 - u)[:, None, None]); c = mix(c, TG, .8 * (1 - ss(.1, .8, o))); c = mix(c, srgb("8b7434"), (.5 * ss(.975, 1, u))[:, None, None])
    for _ in range(int(3 * (o > .9))): i, j = rng.integers(8, nu - 6), rng.integers(3, nv - 3); wet.append((P[i, j] , N[i], rng.uniform(.004, .011)))
    add("tepale", P, c, (u[:, None], v[None] * .5 + .5), M_TEP, False, 1, .020)

def lip(o0, A, X, Y, S, o, rng):
    """Labelle : tube enroulé autour de la colonne, gorge jaune, bord retroussé et déchiqueté, crête granuleuse en bas."""
    q = float(ss(.25, 1, o)); nt, na = 70, 420; t = np.linspace(0, 1, nt)[:, None]; a = np.linspace(0, 2 * np.pi, na, False)[None]; low = .5 - .5 * np.sin(a)
    def per(k, n=6, f=.75): return sum(f ** i * np.sin(a * (k + 2 * i + int(rng.integers(3))) + rng.uniform(0, 6.28)) for i in range(n)) / 2.2
    tube_r = .052 + .050 * ss(0, .6, t); fl = ss(.58, 1, t); big = per(3, 4); mid = per(7, 6, .8); R = tube_r + q * fl ** 1.3 * (.050 + .058 * low + .020 * big)
    saw = lambda k, p: np.abs(((a * k / 6.2832 + p + .35 * per(5, 5)) % 1) - .5) * 2
    size = .35 + .65 * np.clip(.5 + .6 * per(6, 5), 0, 1); teeth = (saw(31, .2) ** .8 * size + .45 * saw(67, .6) * np.clip(.5 + .7 * per(9, 4), 0, 1)) * (.45 + .75 * (1 - low * .45)); R = R + q * ss(.88, 1, t) * (.036 * teeth - .010)
    Ax = .37 * t * mix(.8, 1, q) + .045 * low * t - q * ss(.74, 1.08, t) * (.050 + .085 * low + .040 * big) + q * ss(.70, 1, t) * (.024 * mid + .012 * per(17, 6, .85)) * (.6 + .4 * low)
    sq = .90; P = A * Ax[..., None] + (X * np.cos(a)[..., None] * 1.04 + Y * np.sin(a)[..., None] * sq) * R[..., None] - Y * (.09 * t ** 2)[..., None]
    crest = np.exp(-((a - 1.5 * np.pi) / .30) ** 2) * ss(.45, .70, t) * (1 - ss(.84, .97, t)); gr = np.random.default_rng(4); gran = np.zeros(crest.shape)
    for _ in range(150): ca, ct_, sz = 1.5 * np.pi + gr.normal(0, .26), gr.uniform(.50, .93), gr.uniform(.6, 1.2); gran = np.maximum(gran, sz * np.exp(-((a - ca) / .036) ** 2 - ((t - ct_) / .011) ** 2))
    P = P + Y * (.024 * crest + .012 * crest * gran)[..., None]; P = o0 + P * S
    rim = ss(.76, 1, t); deep = 1 - ss(.25, .62, t); c = mix(srgb("cfd25a"), srgb("dfe694"), (rim * .9)[..., None] * np.ones_like(a)[..., None]); c = mix(c, srgb("c3ae10"), (.9 * ss(.45, .7, t) * (1 - ss(.72, .9, t)) * (.35 + .65 * low))[..., None]); c = mix(c, srgb("93a02c"), (.8 * deep)[..., None] * np.ones_like(a)[..., None]); c = mix(c, srgb("cdbb10"), (.9 * np.clip(crest * 1.5, 0, 1))[..., None])
    add("labelle", P, c, (t, a / 6.283), M_LIP, True, 1, .009 * S)
    ct = np.linspace(0, 1, 16); cp = [o0 + S * (A * (.02 + .29 * k) + Y * (.012 + .022 * k - .05 * k * k)) for k in ct]; tube("colonne", cp, S * (.024 + .008 * ss(.6, .9, ct)), mix(srgb("dfe2a0"), srgb("cfd888"), ct[:, None]), M_LIP, 20)
    e = o0 + S * (A * .325 - Y * .008); tube("anthere", [e, e + S * (A * .016 - Y * .018), e + S * (A * .020 - Y * .042)], S * np.array([.027, .028, .018]), srgb("cfc455"), M_LIP, 18)

def flower(p, A, S, o, rng, roll=0.):
    A = unit(A); X = unit(np.cross(V(0, 0, 1), A)); Y = np.cross(A, X); X, Y = X * math.cos(roll) + Y * math.sin(roll), Y * math.cos(roll) - X * math.sin(roll)
    for psi, L, W, tl, cv, tw, k in ((97, .47, .195, 62, .22, .30, .5), (-44, .49, .205, 78, .30, -.35, .5), (-141, .46, .21, 70, .55, .25, .5), (24, .44, .165, 60, .48, -.55, 1.3), (161, .43, .16, 47, .75, .6, 1.3)):
        tepal(p, A, X, Y, rad(psi), S * L, S * W, o, rng, tl, cv, tw, k)
    if o > .25: lip(p, A, X, Y, S * .96, o, rng)

# ---------------------------------------------------------------- tuteur vivant
RT = .40; R0 = np.random.default_rng(11); pz = R0.uniform(0, 6.28, 8)
def trunk_r(z, a): return RT * (1 + .05 * np.sin(2 * a + .5 * z + pz[0]) + .035 * np.sin(5 * a + .9 * z + pz[1]) + .03 * np.sin(9 * a - 1.1 * z + pz[2]) + .012 * np.sin(23 * a + 3 * z + pz[3]) + .010 * np.sin(31 * a - 5 * z + pz[4]))
def trunk_c(z): return np.stack([.10 * np.sin(.5 * z + .4), .08 * np.cos(.43 * z), z], -1)
def on_trunk(z, a, h=0.): z = np.asarray(z, float); r = trunk_r(z, a) + h; return trunk_c(z) + np.stack([np.cos(a) * r, np.sin(a) * r, 0 * z], -1)
z = np.linspace(-1.5, 9, 520); a = np.linspace(0, 2 * np.pi, 220, False); ZZ, AA = np.meshgrid(z, a, indexing="ij"); add("tuteur", on_trunk(ZZ, AA), V(1, 1, 1), (ZZ, AA), M_BARK, True, 1)

# ---------------------------------------------------------------- liane
FR = -np.pi / 2; GAP = .56; r = np.random.default_rng(21)
def vine_a(s): return FR + .50 * np.sin(.95 * s + .6) + .16 * np.sin(2.3 * s)
def vine(s, g):
    free = ss(0, 1, (s - (g - .7)) / .7) * .5; zig = .035 * np.abs(((s / GAP) % 2) - 1) * 2 - .035; p = on_trunk(s * .97, vine_a(s), .062 + .05 * (.5 + .5 * np.sin(1.7 * s)) + .5 * free); p[..., 0] += zig + free * .25; return p
def plant_build(g):
    s = np.linspace(-.6, g, int(70 * (g + .6))); back = g - s; rad_ = .052 * np.clip(back / .8, .0, 1) ** .45 + .008; nodes = np.arange(.35, g - .05, GAP)
    for n_ in nodes: rad_ = rad_ * (1 + .22 * np.exp(-((s - n_) / .028) ** 2) - .10 * np.exp(-((s - n_ - .07) / .03) ** 2))
    tube("liane", vine(s, g), rad_, mix(srgb("7c9238"), srgb("46602a"), ss(0, 1.2, back)[:, None]) * (1 + .12 * wob(s * 3, r))[:, None], M_STEM, 28, lambda s_, a_: 1 + .025 * np.sin(3 * a_ + s_) + .02 * np.sin(7 * a_ + 4 * s_))
    for i, n_ in enumerate(nodes):
        sd = 1 if i % 2 else -1; p = vine(np.array(n_), g); o = float(ss(0, 1.3, g - n_)); q = np.random.default_rng(100 + i); L = q.uniform(1.0, 1.32) * (.22 + .78 * o); W = L * q.uniform(.27, .33)
        d = V(sd * q.uniform(.75, 1), -q.uniform(.25, .75), mix(1.3, q.uniform(.05, .45), o)); leaf(p + V(sd * .03, -.02, .01), d, V(-sd * .25, -q.uniform(.4, .9), 1), L, W, q, o, q.uniform(.7, 1.3) * o, sd * q.uniform(-.5, .9), float(q.random() < .15) * .5, int(q.integers(0, 3)) if o > .8 else 0, 5)
        for k in range(1 + (q.random() < .5)):   # racines aériennes plaquées sur l'écorce
            rt = float(ss(.35, 1.5, g - n_)) * q.uniform(.75, 1.1); 
            if rt < .1: continue
            a0 = float(vine_a(n_)); m = np.linspace(0, 1, 40); sg = -sd if k == 0 else sd; aa = a0 + sg * (m * 1.9 * rt + .07 * wob(m * 9, q)); zz = n_ * .97 - (.10 + .25 * k) * m * rt * q.uniform(.3, 2.2) + .05 * wob(m * 7, q) * m; on = on_trunk(zz, aa, .016 - .012 * ss(.8, 1, m)); w = ss(0, .16, m)[:, None]; tube("racine", p * (1 - w) + on * w, np.linspace(.019, .006, 40) * (1 + .12 * wob(m * 25, q)), mix(srgb("7d8450"), srgb("857b64"), ss(.05, .5, m)[:, None]) * (1 + .15 * wob(m * 20, q))[:, None], M_ROOT, 12)
    tip = vine(np.array(g), g); T = unit(tip - vine(np.array(g - .05), g)); q = np.random.default_rng(5); leaf(tip - T * .10, T + V(.15, -.1, 0), V(-.6, -1, 0), .34, .10, q, .12, .1, 0); leaf(tip - T * .03, T + V(-.12, 0, 0), V(.6, -1, 0), .22, .07, q, .05, .05, 0)

FLOW = V(0, 0, 0)
def raceme(s0, g, o):
    """Grappe courte : ovaires en doigts, boutons serrés, une fleur ouverte."""
    global FLOW
    q = np.random.default_rng(8); p = vine(np.array(s0), g); end = p + V(.10, -.42, .05); ax = bez(p, p + V(0, -.14, -.02), end + V(-.04, .14, -.01), end, 30); tube("rameau", ax, np.linspace(.040, .030, 30), srgb("7f9a45"), M_STEM, 20, lambda s_, a_: 1 + .10 * np.sin(s_ * 48 + a_) * (np.cos(a_) > 0))
    for i in range(6):   # bractées
        b = ax[6 + i * 4]; an = i * 2.4; leaf(b, V(math.cos(an), -.7, math.sin(an)), V(0, -1, .3), .085, .055, q, 1, .3, 0, 0, 0, 0, res=(14, 9), mat=M_TEP)
    FLOW = p + V(-.02, -.80, .20); A = unit(V(-.20, -1, -.10)); st = bez(ax[24], ax[24] + V(-.02, -.10, .17), FLOW - A * .22 + V(0, .0, .03), FLOW - A * .005, 28); tube("ovaire", st, np.linspace(.024, .036, 28), mix(srgb("6f8f35"), srgb("a5bb55"), np.linspace(0, 1, 28)[:, None]), M_STEM, 20, lambda s_, a_: 1 + .05 * np.cos(3 * a_)); flower(FLOW, A, .98, o, q, .10)
    for u_, off, L, sz in ((20, V(.34, -.26, .12), .0, 1.), (16, V(-.36, -.16, -.10), .0, .92), (27, V(.20, -.34, -.24), .0, .8), (29, V(.06, -.26, -.34), 0, .62), (12, V(.24, .02, .30), 0, .9)):
        b = ax[u_]; e = b + off; d = unit(off + V(0, -.10, .22)); c = bez(b, b + unit(off + V(0, 0, -.25)) * .14, e - d * .12, e, 22); tube("doigt", c, np.linspace(.021, .029, 22) * sz ** .5, mix(srgb("57792c"), srgb("86a440"), np.linspace(0, 1, 22)[:, None]), M_STEM, 18, lambda s_, a_: 1 + .05 * np.cos(3 * a_)); m = np.linspace(0, 1, 26); bl = .40 * sz; bp = e + d * bl * m[:, None] + V(0, 0, .05) * (m ** 2)[:, None]
        tube("bouton", bp, bl * (.060 + .115 * np.sin(np.pi * m ** .8) ** .8 * (1 - .35 * m)) * .78, mix(srgb("86a440"), mix(srgb("c3d07a"), srgb("7f9a38"), ss(.7, 1, m)[:, None]), ss(0, .5, m)[:, None]), M_TEP, 30, lambda s_, a_: 1 + .05 * np.abs(np.cos(1.5 * a_)) + .015 * np.sin(5 * a_))

G_ = 7.2 if SHOT == "fleur" else 3.55
plant_build(G_)
if SHOT == "fleur": raceme(3.33, G_, 1.)
TGT = FLOW + V(.03, 0, -.04) if SHOT == "fleur" else V(0, -.5, 2.25)

# ---------------------------------------------------------------- sous-bois
LR = np.random.default_rng(3); protos = []
for i in range(7): o = leaf(V(0, 0, 0), V(0, 1, 0), V(0, 0, 1), 1, LR.uniform(.26, .45), LR, 1, LR.uniform(.4, 1.1), LR.uniform(-.6, .6), 0, 0, 0, "proto", None, (12, 7), True); o.modifiers.clear(); protos.append(o.data)
col = bpy.data.collections.new("bois"); scene.collection.children.link(col)
def put(loc, size, rot): o = bpy.data.objects.new("f", protos[LR.integers(7)]); col.objects.link(o); o.location = loc; o.scale = (size,) * 3; o.rotation_euler = rot
for _ in range(250):   # bouquets de feuillage
    y = LR.uniform(4.5, 24); c = V(LR.uniform(-1, 1) * (2.2 + y * .62), y, TGT[2] + LR.uniform(-1, 1) * (2.2 + y * .5))
    for _ in range(int(LR.integers(12, 30))): put(c + LR.normal(0, .75, 3), LR.uniform(.5, 1.4), LR.uniform(0, 6.28, 3))
for _ in range(11):
    y = LR.uniform(7, 24); x = LR.uniform(-1, 1) * (1 + y * .5); tube("fut", [(x + .25 * math.sin(k * .7 + x), y, -6 + k * 1.6) for k in range(13)], LR.uniform(.14, .5), V(1, 1, 1), M_BARK, 20)
g = G("fond"); w_ = g.noise(g.ob, .16, 4, .6); sp = g.rng(g.noise(g.ob, 1.5, 2, .5), .57, .66, 0, 1); cc = g.mix(g.rng(w_, .35, .65, 0, 1), srgb("2a2412"), srgb("6d7332")); cc = g.mix(sp, cc, srgb("ffeec4")); em = g.n("Emission"); g.l(cc, em.inputs[0]); g.l(g.rng(sp, 0, 1, .7, 9.), em.inputs[1]); g.l(em.outputs[0], g.out.inputs["Surface"])
add("fond", np.array([[[-45, 27, -30], [45, 27, -30]], [[-45, 27, 40], [45, 27, 40]]], float), V(1, 1, 1), (np.array([[0, 1], [0, 1]]), np.array([[0, 0], [1, 1]])), g.m, False, 0)

# ---------------------------------------------------------------- lumière filtrée
SUN = unit(V(-.66, -.42, .62)) if SHOT == "fleur" else unit(V(-.72, .22, .66)); d = bpy.data.lights.new("soleil", "SUN"); d.energy = 7.0; d.angle = rad(.9); d.color = (1, .87, .68); o = bpy.data.objects.new("soleil", d); scene.collection.objects.link(o); o.rotation_euler = Vector(SUN).to_track_quat("Z", "Y").to_euler()
s1 = unit(np.cross(SUN, V(0, 1, 0))); s2 = np.cross(SUN, s1); hole = FLOW if SHOT == "fleur" else TGT
for _ in range(330):
    k = LR.uniform(4, 8); x, y = LR.uniform(-4.5, 4.5, 2); 
    if math.hypot(x - .05, y) < (.62 if SHOT == "fleur" else .5) * LR.uniform(.75, 1.3): continue
    put(hole + SUN * k + s1 * x + s2 * y, LR.uniform(.5, 1.0), LR.uniform(0, 6.28, 3))
w = bpy.data.worlds.new("w"); scene.world = w; w.use_nodes = True; bg = w.node_tree.nodes["Background"]; bg.inputs[0].default_value = (.62, .72, .62, 1); bg.inputs[1].default_value = .75
def area(loc, size, e, c): d = bpy.data.lights.new("a", "AREA"); d.size = size; d.energy = e; d.color = c; o = bpy.data.objects.new("a", d); scene.collection.objects.link(o); o.location = loc.tolist(); o.rotation_euler = Vector(loc - TGT).to_track_quat("Z", "Y").to_euler()
area(TGT + V(3.5, -6, 2.5), 5, 210, (.93, 1, .95))

for p, n_, rr in wet:   # gouttes
    if SHOT == "liane" and rr < .016: continue
    n_ = unit(n_); k = 14; th = np.linspace(.02, np.pi - .02, k)[:, None]; a = np.linspace(0, 2 * np.pi, 24, False)[None]; x = unit(np.cross(n_, V(.3, .5, .8))); y = np.cross(n_, x); P = p + n_ * (.008 + rr * .25) + rr * ((x * np.cos(a)[..., None] + y * np.sin(a)[..., None]) * np.sin(th)[..., None] * 1.05 + n_ * (np.cos(th) * .55)[..., None]); add("goutte", P, V(1, 1, 1), (th, a), M_EAU, True, 1)

# ---------------------------------------------------------------- appareil photo
cam = bpy.data.cameras.new("c"); co = bpy.data.objects.new("c", cam); scene.collection.objects.link(co); scene.camera = co; cam.lens = 85; cam.sensor_fit = "VERTICAL"; cam.sensor_height = 24; portrait = RY > RX
H = (1.75 if portrait else 1.25) if SHOT == "fleur" else (3.7 if portrait else 2.8); D = H * 85 / 24; tgt = TGT + (V(0, 0, .03) if portrait else V(-.30, 0, .0) if SHOT == "fleur" else V(-.7, 0, .3)); loc = tgt + V(-.10, -1, .07) * D; co.location = loc.tolist(); co.rotation_euler = Vector(loc - tgt).to_track_quat("Z", "Y").to_euler()
foc = FLOW + V(0, -.22, 0) if SHOT == "fleur" else V(0, -.72, 2.3); cam.dof.use_dof = True; cam.dof.focus_distance = float((foc - loc) @ unit(tgt - loc)); ap = .075 if SHOT == "fleur" else .17; cam.dof.aperture_fstop = .085 / (2 * ap); cam.dof.aperture_blades = 9
scene.render.engine = "CYCLES"; p = bpy.context.preferences.addons["cycles"].preferences; p.compute_device_type = "OPTIX"; p.refresh_devices()
for d in p.devices: d.use = d.type == "OPTIX"
c = scene.cycles; c.device = "GPU"; c.samples = SPP; c.use_denoising = True; c.denoiser = "OPENIMAGEDENOISE"; c.denoising_use_gpu = True; c.adaptive_threshold = .015; c.max_bounces = 10; c.transparent_max_bounces = 8; c.caustics_reflective = c.caustics_refractive = False; c.sample_clamp_indirect = 6
scene.render.resolution_x, scene.render.resolution_y = RX, RY; scene.view_settings.view_transform = "AgX"; scene.view_settings.look = "AgX - Medium High Contrast"; scene.view_settings.exposure = .2 if SHOT == 'fleur' else .75; scene.render.image_settings.file_format = "PNG"
t0 = time.time(); scene.render.filepath = f"{OUT}/{SHOT}-{RX}x{RY}.png"; bpy.ops.render.render(write_still=True); print("IMAGE", round(time.time() - t0, 1), "s", flush=True)
