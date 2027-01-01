"""Séchage des gousses de vanille en accéléré, modélisé et rendu avec Blender (Cycles).

    python render.py <dossier> [1080x1920] [échantillons] [images, ex. 0,40,79]

Dix gousses posées sur une natte de raphia passent du vert charnu au brun presque noir en 80 images,
pendant que le soleil tourne sur plusieurs jours. Les images sortent en <dossier>/vNNN.png.
Le cadrage s'adapte au format : portrait si la hauteur dépasse la largeur, paysage sinon.
Une unité Blender vaut un centimètre. Dépendances : bpy, numpy.
"""
import math
import os
import sys
import time

import bpy
import numpy as np
from mathutils import Vector

OUT = os.path.abspath(sys.argv[1])
RX, RY = map(int, (sys.argv[2] if len(sys.argv) > 2 else "1080x1920").split("x"))
SPP = int(sys.argv[3]) if len(sys.argv) > 3 else 128
N = 80
FRAMES = [int(f) for f in sys.argv[4].split(",")] if len(sys.argv) > 4 else range(N)
PORTRAIT = RY > RX
TAU = 2 * np.pi
os.makedirs(OUT, exist_ok=True)


def ss(a, b, x):
    """Passage en douceur de 0 à 1 entre a et b."""
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    return a + (b - a) * t


def srgb(h):
    c = np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)])
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


# ---------------------------------------------------------------- maillages

def grid_mesh(name, n, m, closed=False, copies=1):
    """Grille de n x m points, répétée `copies` fois ; les positions se posent ensuite avec set_points."""
    i, j = np.meshgrid(np.arange(n - 1), np.arange(m if closed else m - 1), indexing="ij")
    k = (j + 1) % m
    quad = np.stack([i * m + j, i * m + k, (i + 1) * m + k, (i + 1) * m + j], -1).reshape(-1, 4)
    quad = (quad[None] + (np.arange(copies) * n * m)[:, None, None]).reshape(-1, 4)
    me = bpy.data.meshes.new(name)
    me.vertices.add(n * m * copies)
    me.loops.add(quad.size)
    me.polygons.add(len(quad))
    me.loops.foreach_set("vertex_index", quad.ravel().astype(np.int32))
    me.polygons.foreach_set("loop_start", np.arange(0, quad.size, 4, dtype=np.int32))
    me.update(calc_edges=True)
    me.polygons.foreach_set("use_smooth", np.ones(len(quad), bool))
    return me


def set_points(me, pts):
    me.vertices.foreach_set("co", pts.astype(np.float32).ravel())
    me.update()


def set_attr(me, name, data):
    vector = data.shape[-1] == 3 and data.size == 3 * len(me.vertices)
    a = me.attributes.get(name) or me.attributes.new(name, "FLOAT_VECTOR" if vector else "FLOAT", "POINT")
    a.data.foreach_set("vector" if vector else "value", data.astype(np.float32).ravel())


def link(name, data):
    ob = bpy.data.objects.new(name, data)
    scene.collection.objects.link(ob)
    return ob


# ---------------------------------------------------------------- matières

class Nodes:
    """Petit raccourci pour écrire un graphe de matière ligne à ligne."""

    def __init__(self, name):
        self.mat = bpy.data.materials.new(name)
        self.mat.use_nodes = True
        self.tree = self.mat.node_tree
        self.bsdf = self.tree.nodes["Principled BSDF"]

    def new(self, kind, links=None, **props):
        n = self.tree.nodes.new("ShaderNode" + kind)
        for k, v in props.items():
            setattr(n, k, v)
        self.plug(n, links or {})
        return n

    def plug(self, node, links):
        for key, v in links.items():
            if isinstance(v, bpy.types.NodeSocket):
                self.tree.links.new(v, node.inputs[key])
            else:
                node.inputs[key].default_value = v

    def attr(self, name, out="Fac"):
        return self.new("Attribute", attribute_name=name).outputs[out]

    def noise(self, vec, scale, detail=6, stretch=(1, 1, 1)):
        mp = self.new("Mapping", {"Vector": vec, "Scale": stretch})
        return self.new("TexNoise", {"Vector": mp.outputs[0], "Scale": scale, "Detail": detail}).outputs["Fac"]

    def math(self, op, a, b, clamp=False):
        return self.new("Math", {0: a, 1: b}, operation=op, use_clamp=clamp).outputs[0]

    def range(self, v, a, b, c, d):
        return self.new("MapRange", {"Value": v, "From Min": a, "From Max": b, "To Min": c, "To Max": d}).outputs[0]

    def ramp(self, fac, stops):
        r = self.new("ValToRGB", {"Fac": fac})
        e = r.color_ramp.elements
        while len(e) < len(stops):
            e.new(.5)
        for el, (p, c) in zip(e, stops):
            el.position, el.color = p, (*srgb(c), 1)
        return r.outputs["Color"]


def pod_material():
    """Une seule matière pour toute la vie de la gousse : l'attribut « sec » (0 à 1) la fait avancer."""
    g = Nodes("gousse")
    peau, sec, creux = g.attr("peau", "Vector"), g.attr("sec"), g.attr("creux")
    spots = g.noise(peau, 5, 8, (1, 1, .55))
    fibre = g.noise(peau, 9, 8, (1, 1, .10))
    grain = g.noise(peau, 26, 6, (1, 1, .5))
    # Le grain de la peau décale le brunissement : taches au bord irrégulier, jamais un dégradé lisse.
    mid = g.range(sec, 0, .25, 0, 1)
    shift = g.math("MULTIPLY", g.math("ADD", g.math("MULTIPLY", g.math("SUBTRACT", spots, .5), .50), g.math("MULTIPLY", g.math("SUBTRACT", fibre, .5), .34)), mid)
    age = g.math("ADD", sec, shift, True)
    colour = g.ramp(age, [(0, "416224"), (.16, "647f2f"), (.30, "a39a3c"), (.42, "8f6426"), (.56, "5c3216"), (.74, "34190c"), (1, "1b0d07")])
    # Peau verte : mouchetures pâles et nervures à peine marquées, pour éviter l'aspect plastique.
    fleck = g.math("MULTIPLY", g.range(g.noise(peau, 38, 3, (1, 1, .6)), .60, .74, 0, .45), g.range(sec, 0, .4, 1, 0))
    colour = g.new("MixRGB", {"Fac": fleck, "Color1": colour, "Color2": (*srgb("93ab55"), 1)}).outputs[0]
    streak = g.range(g.noise(peau, 4, 4, (1, 1, .06)), .3, .7, .72, 1.18)
    dark = g.range(creux, 0, 1, 1, .45)
    hsv = g.new("HueSaturation", {"Color": colour, "Value": g.math("MULTIPLY", g.math("MULTIPLY", dark, streak), g.range(grain, .3, .7, .88, 1.12))})
    bump = g.new("Bump", {"Height": g.math("ADD", g.math("MULTIPLY", fibre, .9), g.math("MULTIPLY", grain, .5)), "Distance": .035, "Strength": g.range(sec, .1, .8, .10, .75)})
    g.plug(g.bsdf, {
        "Base Color": hsv.outputs["Color"], "Normal": bump.outputs["Normal"],
        "Roughness": g.math("ADD", g.range(sec, .3, 1, .36, .40), g.math("MULTIPLY", g.math("SUBTRACT", spots, .5), g.range(sec, .2, 1, .25, 1.3))),
        "Specular IOR Level": g.range(sec, .4, 1, .45, .11), "Specular Tint": (1, .78, .56, 1),
        "Coat Weight": g.range(sec, .55, 1, .22, .15), "Coat Roughness": g.range(spots, .35, .65, .12, .30), "Coat Tint": (1, .84, .66, 1),
        "Subsurface Weight": g.range(sec, 0, .5, .22, 0), "Subsurface Radius": (.10, .14, .03), "Subsurface Scale": .8})
    return g.mat


def raffia_material():
    g = Nodes("raphia")
    uv, tone = g.attr("brin", "Vector"), g.attr("ton")
    fibre = g.noise(uv, 1, 7, (26, .7, 1))
    stain = g.noise(uv, .35, 4, (1, .5, 1))
    base = g.ramp(g.math("ADD", g.math("MULTIPLY", tone, .6), g.math("MULTIPLY", stain, .4)), [(.12, "432a18"), (.5, "6a482b"), (.9, "8a673f")])
    hsv = g.new("HueSaturation", {"Color": base, "Value": g.range(fibre, .3, .7, .62, 1.15)})
    bump = g.new("Bump", {"Height": fibre, "Distance": .03, "Strength": .7})
    g.plug(g.bsdf, {"Base Color": hsv.outputs["Color"], "Normal": bump.outputs["Normal"], "Roughness": .6, "Specular IOR Level": .18})
    return g.mat


def plain(name, colour, rough):
    g = Nodes(name)
    g.plug(g.bsdf, {"Base Color": (*srgb(colour), 1), "Roughness": rough})
    return g.mat


# ---------------------------------------------------------------- la claie : natte, cadre de bois et fond brun

EDGE = 12.6   # bord arrière de la natte

def weave(rng):
    """Natte tissée : des brins plats qui passent dessus, dessous. Le dessus des brins est à z = 0."""
    mat, pitch, half = raffia_material(), .62, 30
    count, per = int(2 * half / pitch), 7
    n, m = count * per + 1, 7
    run, v = np.linspace(-half, half, n), np.linspace(-1, 1, m)
    for side in (0, 1):
        pts, uv, tone = [], [], []
        for c in range(count):
            place = -half + (c + .5) * pitch + rng.normal(0, .018)
            wide = pitch * rng.uniform(.455, .50)
            drift = .03 * np.sin(run * rng.uniform(.15, .5) + rng.uniform(0, TAU))
            wave = np.cos(np.pi * (run + half) / pitch - np.pi / 2 + np.pi * (c + side))
            wave = np.sign(wave) * np.abs(wave) ** .7
            tilt = .012 * np.sin(run * rng.uniform(.4, 1.2) + rng.uniform(0, TAU))
            across = place + drift[:, None] + wide * v[None]
            z = -.095 + .060 * wave[:, None] - .032 * v[None] ** 2 + tilt[:, None] * v[None] + rng.normal(0, .006)
            along = np.repeat(run[:, None], m, 1)
            pts.append(np.stack([across, along + EDGE - half, z] if side else [along, across + EDGE - half, z], -1))
            uv.append(np.stack([np.repeat(v[None] * .31, n, 0), along, np.full((n, m), rng.uniform(0, 90))], -1))
            tone.append(np.full((n, m), np.clip(rng.normal(.5, .22), 0, 1)))
        me = grid_mesh("natte", n, m, copies=count)
        set_points(me, np.stack(pts))
        set_attr(me, "brin", np.stack(uv))
        set_attr(me, "ton", np.stack(tone)[..., None])
        me.materials.append(mat)
        link("natte", me)
    # Fibres échappées du tissage.
    hair = bpy.data.curves.new("fibres", "CURVE")
    hair.dimensions, hair.bevel_depth, hair.bevel_resolution = "3D", .011, 1
    for _ in range(170):
        p = np.r_[rng.uniform(-13, 13, 2), .0]
        a, size, lift = rng.uniform(0, TAU), rng.uniform(.5, 1.8), rng.uniform(.03, .28)
        sp = hair.splines.new("POLY")
        sp.points.add(11)
        bend = rng.normal(0, 1.1)
        for q, pt in enumerate(sp.points):
            u = q / 11
            p = p + np.array([math.cos(a + bend * u), math.sin(a + bend * u), 0]) * size / 11
            pt.co = (p[0], p[1], .005 + lift * math.sin(math.pi * u * .8), 1)
            pt.radius = 1 - .7 * u
    hair.materials.append(plain("fibre", "a98355", .6))
    link("fibres", hair)
    for name, x, y0, y1, z, colour in (("dessous", 40, -50, EDGE, -.3, "1d110a"), ("fond", 200, -100, 260, -26, "47291a")):
        me = grid_mesh(name, 2, 2)
        set_points(me, np.array([[-x, y0, z], [x, y0, z], [-x, y1, z], [x, y1, z]]))
        me.materials.append(plain(name, colour, .9))
        link(name, me)


def rail(rng):
    """Le montant arrière de la claie : une perche de bois sombre, liée à la natte par un brin de raphia."""
    n, m = 400, 72
    x, th = np.linspace(-32, 32, n), np.linspace(0, TAU, m, endpoint=False)
    X, T = np.meshgrid(x, th, indexing="ij")
    r = .78 + .03 * np.sin(X * .7) + .02 * np.sin(3 * T + X * .3) + .012 * np.sin(11 * T + np.sin(X)) + .05 * np.exp(-((X % 9 - 4) / .35) ** 2)
    me = grid_mesh("perche", n, m, True)
    set_points(me, np.stack([X, EDGE + .45 + r * np.cos(T), .12 + r * np.sin(T)], -1))
    set_attr(me, "peau", np.stack([np.cos(T), np.sin(T), X], -1))
    g = Nodes("perche")
    fibre = g.noise(g.attr("peau", "Vector"), 5, 8, (1, 1, .08))
    bump = g.new("Bump", {"Height": fibre, "Distance": .05, "Strength": .8})
    g.plug(g.bsdf, {"Base Color": g.ramp(fibre, [(.3, "2e1a0e"), (.7, "6a4326")]), "Normal": bump.outputs["Normal"], "Roughness": .5})
    me.materials.append(g.mat)
    link("perche", me)
    tie = bpy.data.curves.new("liens", "CURVE")
    tie.dimensions, tie.bevel_depth = "3D", .05
    for x0 in np.arange(-30, 30, 2.6):
        x0 += rng.normal(0, .15)
        for turn in range(3):
            sp = tie.splines.new("POLY")
            sp.points.add(23)
            for q, pt in enumerate(sp.points):
                a = TAU * q / 23
                pt.co = (x0 + turn * .11 + .25 * q / 23, EDGE + .45 + .87 * math.cos(a), .12 + .87 * math.sin(a), 1)
    tie.materials.append(plain("lien", "a98355", .6))
    link("liens", tie)


# ---------------------------------------------------------------- les gousses

NS, NT = 760, 224


class Pod:
    """Une gousse : ses plis et ses taches sont tirés une fois, seul leur degré change avec le temps."""

    def __init__(self, rng, mat, rank):
        self.rng = rng
        self.length = rng.uniform(16, 18)
        self.girth = rng.uniform(.47, .56)
        self.delay, self.pace = rng.uniform(0, 9), rng.uniform(56, 62)
        self.heading = math.radians(rng.normal(0, .8))
        self.curve, self.curl = rng.normal(0, .005), (-1 if rank == 9 else 1) * rng.choice([1.0, 1.5, 2.2, 3.7], p=[.3, .35, .15, .2]) * rng.uniform(.9, 1.1)
        self.sway = [(rng.uniform(.25, .9), rng.uniform(0, TAU), rng.normal(0, .020)) for _ in range(3)]
        self.x, self.y = 0., rng.uniform(-.8, .8)
        s, th = np.linspace(0, 1, NS) * self.length, np.linspace(0, TAU, NT, endpoint=False)
        self.s, self.th = s, th
        S, T = np.meshgrid(s, th, indexing="ij")
        S = S + rng.uniform(0, 50)

        def wander(strength, low, high):
            w = np.zeros_like(S)
            for _ in range(5):
                w += strength * rng.uniform(.4, 1) * np.sin(S * rng.uniform(low, high) + rng.integers(1, 4) * T + rng.uniform(0, TAU))
            return w

        # Plis en long : des sillons qui serpentent, se rejoignent et s'effacent.
        fold = np.zeros_like(S)
        for k, amp, strength, low, high in ((4, .075, .40, .2, .7), (7, .070, .5, .3, 1.0), (11, .055, .6, .4, 1.5), (18, .038, .75, .5, 2.2), (30, .022, .9, .8, 3.5)):
            fade = np.clip(.6 + wander(.28, .3, 1.4), 0, 1.25)
            phase = T * k + wander(strength, low, high)
            fold -= amp * fade * (1 - np.abs(np.sin(phase / 2 + (0 if k % 2 == 0 else T / 2)))) ** 2.0
        self.fold = fold + .012 * np.clip(wander(.5, 3, 9), -1, 1)
        self.cavity = np.clip(-(fold - fold.mean()) / .11, 0, 1)
        self.plump = .018 * np.cos(3 * T + rng.uniform(0, TAU)) + .013 * wander(.4, .5, 1.8)   # section un peu triangulaire de la gousse verte
        self.lumps = .045 * np.sin(S * rng.uniform(.7, 1.1)) + .018 * np.sin(S * rng.uniform(2, 3) + 1)
        # Retard au brunissement : les deux bouts d'abord, puis des taches.
        u = s / self.length
        ends = ss(0, .42, u) * ss(1.02, .72, u)
        cloud = .5 + .5 * np.clip(wander(.42, .4, 2.4), -1, 1)
        self.late = np.clip(.62 * ends[:, None] + .38 * cloud, 0, 1)
        self.mesh = grid_mesh("gousse", NS, NT, True)
        self.mesh.materials.append(mat)
        set_attr(self.mesh, "peau", np.stack([np.cos(T) * .55, np.sin(T) * .55, S], -1))
        self.ob = link("gousse", self.mesh)

    def radius(self):
        s, L = self.s, self.length
        body = (1 - .52 * np.exp(-(s / 2.1) ** 1.25)) * mix(1, .36, ss(L - 5.2, L - 1.5, s))
        knob = 1 + .45 * np.exp(-((s - L + .22) / .24) ** 2)
        tip = np.sqrt(np.clip(1 - (1 - np.minimum(s / .24, 1)) ** 2, 0, 1))
        end = np.sqrt(np.clip(1 - (1 - np.minimum((L - s) / .07, 1)) ** 2, 0, 1))
        return self.girth * body * knob * tip * end

    def axis(self, p):
        """Axe à plat sur la natte ; en séchant la gousse ondule et sa crosse se resserre."""
        s, L = self.s, self.length
        a = np.pi / 2 + self.heading + self.curve * (s - L / 2) + sum(k * np.sin(w * s + q) for w, q, k in self.sway) * mix(.35, 1, p)
        a = a + self.curl * mix(.55, 1, p) * ss(L - 3.4, L - .1, s)
        step = s[1] - s[0]
        x, y = np.cumsum(np.cos(a)) * step, np.cumsum(np.sin(a)) * step
        mid = NS // 2
        return x - x[mid], y - y[mid], a

    def progress(self, f):
        return float(np.clip((f - 2 - self.delay) / self.pace, 0, 1))

    def pose(self, f, calm):
        t = self.progress(f)
        sec = np.clip((t * 1.55 - .55 * self.late) / 1.0, 0, 1)
        sec = sec * sec * (3 - 2 * sec) * .35 + sec * .65
        p = float(ss(.08, 1, t))
        wet = np.clip(ss(.22, .95, sec), 0, 1)
        r0 = self.radius()[:, None]
        r = r0 * mix(1, .74 + self.lumps, wet)
        deep = np.clip(r0 / self.girth, 0, 1) ** .8
        r = np.maximum(r + deep * (self.fold * wet + self.plump * (1 - wet)), r0 * .12)
        x, y, a = self.axis(p)
        jx, jy, ja = self.rng.normal(0, 1, 3) * (.022, .03, .0022) * calm
        x, y = x + self.x + jx - ja * y, y + self.y + jy + ja * x
        flat = mix(.97, .80, p)
        c, q = np.cos(self.th)[None], np.sin(self.th)[None]
        dz = r * q * flat
        lift = .30 * ss(self.length - 3, self.length, self.s) * mix(.5, 1, p)
        rest = -np.minimum(dz.min(1), -.0)
        rest = np.convolve(np.pad(rest, 20, mode="edge"), np.ones(41) / 41, "valid") - .015
        side = r * c * mix(1, 1.06, p)
        pts = np.stack([x[:, None] - np.sin(a)[:, None] * side, y[:, None] + np.cos(a)[:, None] * side, (rest + lift)[:, None] + dz], -1)
        set_points(self.mesh, pts)
        set_attr(self.mesh, "sec", sec[..., None])
        set_attr(self.mesh, "creux", (self.cavity * wet)[..., None])


def line_up(pods):
    """Range les gousses côte à côte, au plus près, sans qu'elles se touchent à aucun moment."""
    bins = np.linspace(-12, 12, 97)
    edge = np.full(96, -np.inf)
    for pod in pods:
        left, right = np.full(96, np.inf), np.full(96, -np.inf)
        for p in (0, .5, 1):
            x, y, _ = pod.axis(p)
            r = pod.radius() * 1.05
            b = np.clip(np.digitize(y + pod.y, bins) - 1, 0, 95)
            np.minimum.at(left, b, x - r)
            np.maximum.at(right, b, x + r)
        ok = np.isfinite(edge) & np.isfinite(left)
        pod.x = float((edge[ok] - left[ok]).max()) + .03 if ok.any() else 0.
        edge = np.maximum(edge, right + pod.x)
    centre = np.mean([p.x for p in pods])
    for pod in pods:
        pod.x -= centre


# ---------------------------------------------------------------- lumière et caméra

def area(name, loc, target, size, power, colour):
    d = bpy.data.lights.new(name, "AREA")
    d.shape, d.size, d.size_y, d.energy, d.color = "RECTANGLE", size[0], size[1], power, colour
    ob = link(name, d)
    ob.location = loc
    aim(ob, target)
    return ob


def aim(ob, target):
    ob.rotation_euler = (Vector(target) - Vector(ob.location)).to_track_quat("-Z", "Y").to_euler()


def palm(rng):
    """Palme hors champ : son ombre douce traverse la natte avec le soleil."""
    blades = 30
    me = grid_mesh("palme", 2, 2, copies=blades)
    pts = []
    for i in range(blades):
        u, sgn = (i // 2) / (blades / 2), 1 if i % 2 else -1
        root = np.array([0, 30 * u, 0])
        d = np.array([sgn * math.cos(.5 + .5 * u), math.sin(.5 + .5 * u), rng.normal(0, .06)])
        size, w = 15 * (1 - .55 * u) * rng.uniform(.85, 1.1), np.array([-d[1], d[0], 0]) * 1.7
        pts.append([[root - w * .5, root + w * .5], [root + d * size - w * .1, root + d * size + w * .1]])
    set_points(me, np.array(pts))
    me.materials.append(plain("palme", "2c3a18", .7))
    ob = link("palme", me)
    ob.visible_camera = ob.visible_glossy = ob.visible_diffuse = False
    return ob


DAY = 19.   # durée d'un jour, en images
LAST = 3.   # le dernier jour s'arrête sur une lumière rasante de fin de matinée


def daylight(f):
    """Position du soleil (0 à l'aube, 1 au couchant), son intensité, et la part de nuit."""
    clock = f / DAY + .22
    stop = LAST + .30
    if clock > stop - .30:   # le temps ralentit puis se pose
        clock = stop - .30 * math.exp(-(clock - stop + .30) / .30)
    h = clock % 1.
    return h, .38 + .62 * float(ss(.0, .26, h) * ss(1.0, .74, h))   # une pénombre, jamais la nuit noire


BACK, SOFT = 3200, 1500   # puissance du contre-jour et de la lumière douce
world = bpy.data.worlds.new("w")
scene.world = world
world.use_nodes = True
SUN_GLOSS = .2   # part du soleil dans les reflets : au-delà, la gousse sèche vire au métal
sky = world.node_tree.nodes["Background"]
sun = link("soleil", bpy.data.lights.new("soleil", "SUN"))
sun.data.specular_factor = SUN_GLOSS
back = area("contre", (-9, 30, 17), (0, 1, 0), (9, 5), BACK, (1, .85, .66))
soft = area("douce", (22, -16, 24), (0, 0, 0), (14, 14), SOFT, (1, .93, .84))
soft.data.specular_factor = .3

cam = bpy.data.cameras.new("cam")
eye = link("cam", cam)
scene.camera = eye
cam.lens, cam.sensor_fit, cam.sensor_height, cam.clip_end = 70, "VERTICAL", 24, 400
cam.dof.use_dof = True


def place_camera(f):
    c = .5 * f / (N - 1) + .5 * float(ss(0, N - 1, f))
    if PORTRAIT:
        target, dist, turn, tilt = mix(np.array([.2, -1.6, .2]), np.array([.6, .6, .2]), c), mix(60, 46, c), math.radians(mix(17, 25, c)), math.radians(mix(47, 42, c))
    else:
        target, dist, turn, tilt = mix(np.array([.0, .6, .2]), np.array([.2, 1.6, .2]), c), mix(40, 31, c), math.radians(mix(46, 54, c)), math.radians(mix(40, 35, c))
    eye.location = target + dist * np.array([math.sin(turn) * math.cos(tilt), -math.cos(turn) * math.cos(tilt), math.sin(tilt)])
    aim(eye, target)
    cam.dof.focus_distance, cam.dof.aperture_fstop = dist, .075


def light(f):
    h, day = daylight(f)
    az, el = math.radians(mix(200, -20, h)), math.radians(16 + 40 * math.sin(math.pi * np.clip(h, 0, 1)))
    d = np.array([math.cos(az) * math.cos(el), (.35 + .65 * math.sin(az)) * math.cos(el), math.sin(el)])
    sun.location = d * 80
    aim(sun, (0, 0, 0))
    low = 1 - math.sin(math.pi * h)
    sun.data.energy, sun.data.angle = 7.0 * day, math.radians(2.6)
    sun.data.color = mix(np.array([1, .88, .70]), np.array([1, .66, .38]), low)
    sky.inputs[0].default_value = (*mix(srgb("5c5860"), srgb("6e5240"), day), 1)
    sky.inputs[1].default_value = mix(1.35, .32, day)
    back.data.energy, soft.data.energy = BACK * mix(1.9, 1, day), SOFT * mix(7.5, 1, day)
    leaf.location = d * 26 + np.array([-9 + 12 * h, -17, 0])
    leaf.rotation_euler = (.25, .1, .5 + .04 * math.sin(f * .9) * (f < 62))


# ---------------------------------------------------------------- scène et rendu

weave(np.random.default_rng(11))
rail(np.random.default_rng(12))
leaf = palm(np.random.default_rng(5))
skin = pod_material()
pods = [Pod(np.random.default_rng(100 + i), skin, i) for i in range(10)]
line_up(pods)

scene.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
prefs.compute_device_type = "OPTIX"
prefs.refresh_devices()
for device in prefs.devices:
    device.use = device.type == "OPTIX"
c = scene.cycles
c.device, c.samples, c.use_adaptive_sampling, c.adaptive_threshold = "GPU", SPP, True, .02
c.use_denoising, c.denoiser, c.denoising_use_gpu = True, "OPENIMAGEDENOISE", True
c.max_bounces, c.diffuse_bounces, c.glossy_bounces = 6, 3, 3
c.caustics_reflective = c.caustics_refractive = False
scene.render.resolution_x, scene.render.resolution_y = RX, RY
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"
scene.view_settings.exposure = .25
scene.render.image_settings.file_format = "PNG"

for f in FRAMES:
    start = time.time()
    for i, pod in enumerate(pods):
        pod.rng = np.random.default_rng(1000 * f + i)   # une image donne le même résultat, calculée seule ou en série
        pod.pose(f, float(ss(76, 60, f)))
    light(f)
    place_camera(f)
    built = time.time()
    scene.render.filepath = f"{OUT}/v{f:03d}.png"
    bpy.ops.render.render(write_still=True)
    print("IMAGE", f, f"{built - start:.1f}s + {time.time() - built:.1f}s", flush=True)
