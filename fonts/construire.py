"""Fabrique src/fonts/gousse.woff2. Usage : python fonts/construire.py [sortie.woff2]"""
import sys
from pathlib import Path

import numpy as np
import pathops
from fontTools.agl import UV2AGL
from fontTools.feaLib.builder import addOpenTypeFeaturesFromString
from fontTools.fontBuilder import FontBuilder
from fontTools.pens.cu2quPen import Cu2QuPen
from fontTools.pens.recordingPen import DecomposingRecordingPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.ttGlyphPen import TTGlyphPen
from shapely import affinity
from shapely.geometry import LineString, Polygon
from shapely.ops import unary_union

from lettres import accents, glyphs

NAME = "Gousse"
K = 4  # finesse de la grille : 4000 unités par cadratin, pour des courbes sans facette
ROOT = Path(__file__).resolve().parent.parent

shapes = dict(glyphs)
COMPOSED = {
    "acute": "AEIOUYaeiouyCcNnSsZzLlRr", "grave": "AEIOUaeiou", "circumflex": "AEIOUaeiou", "dieresis": "AEIOUYaeiouy",
    "tilde": "ANOano", "ring": "Aa", "cedilla": "CcSs", "caron": "CcSsZzEeRrNn",
}
SUFFIX = {"acute": 0x301, "grave": 0x300, "circumflex": 0x302, "dieresis": 0x308, "tilde": 0x303, "ring": 0x30A, "cedilla": 0x327, "caron": 0x30C}
# Axe de l'accent quand il diffère du milieu de la lettre.
AXIS = {"i": 100, "A": 262, "a": 222, "E": 290, "u": 250, "C": 360, "c": 250, "y": 220, "n": 262, "N": 320, "U": 330, "Y": 300, "L": 130, "l": 130, "R": 270, "r": 200}


def bounds(path):
    return path.controlPointBounds if hasattr(path, "controlPointBounds") else path.bounds


def compose(base, mark):
    import unicodedata
    char = unicodedata.normalize("NFC", base + chr(SUFFIX[mark]))
    if len(char) != 1:
        return
    source = "dotlessi" if base == "i" else base
    x0, _, x1, top = glyphs[source].bounds
    axis = AXIS.get(base, (x0 + x1) / 2)
    lift = 0 if mark == "cedilla" else max(top - 505, 0) + (4 if base.islower() else -2)
    path = pathops.Path()
    glyphs[source].draw(path.getPen())
    accents[mark].draw(TransformPen(path.getPen(), (1, 0, 0, 1, axis, lift)))
    path.simplify(fix_winding=True)
    shapes[UV2AGL.get(ord(char), f"uni{ord(char):04X}")] = path


for mark, letters in COMPOSED.items():
    for letter in letters:
        compose(letter, mark)


def polygon(path):
    """Version facettée, pour mesurer les blancs."""
    rings = []
    for contour in path.contours:
        points = []
        for verb, pts in contour.segments:
            if verb == "moveTo" or verb == "lineTo":
                points.append(pts[-1])
            elif verb in ("curveTo", "qCurveTo"):
                chain = [points[-1], *pts]
                n = len(chain) - 1
                from math import comb
                for t in np.linspace(0, 1, 9)[1:]:
                    points.append(tuple(sum(comb(n, k) * (1 - t) ** (n - k) * t**k * np.array(chain[k]) for k in range(n + 1))))
        if len(points) > 2:
            rings.append(Polygon(points).buffer(0))
    solid = rings[0].__class__()
    for ring in rings:
        solid = solid.symmetric_difference(ring)
    return solid


def edges(solid, lines):
    left, right = [], []
    for y in lines:
        cut = solid.intersection(LineString([(-500, y), (2000, y)]))
        left.append(np.inf if cut.is_empty else cut.bounds[0])
        right.append(-np.inf if cut.is_empty else cut.bounds[2])
    return np.array(left), np.array(right)


# --- Approches : même blanc optique de chaque côté de chaque lettre --------

LINES = np.arange(-200, 781, 20)
DEPTH, WHITE = 95, 92
spaced, metrics, profiles = {}, {}, {}
for name, path in shapes.items():
    path.convertConicsToQuads()
    solid = polygon(path)
    left, right = edges(solid, LINES)
    x0, y0, x1, y1 = solid.bounds
    tall = y1 > 640 and name[0].isupper() or name in ("zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "Euro", "ampersand", "percent")
    zone = (LINES >= 0) & (LINES <= (690 if tall else 490))
    if y0 > 480 or y1 < 160 or name in ("hyphen", "endash", "emdash"):
        lsb = rsb = 40
    else:
        # Les crosses et les queues hors de la zone peuvent passer sous ou sur la voisine.
        x0, x1 = left[zone].min(), right[zone].max()
        lsb = WHITE - np.minimum(np.where(np.isinf(left), DEPTH, left - x0), DEPTH)[zone].mean()
        rsb = WHITE - np.minimum(np.where(np.isinf(right), DEPTH, x1 - right), DEPTH)[zone].mean()
        lsb, rsb = max(lsb, 14), max(rsb, 8)
    if name in ("zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine"):
        lsb = rsb = (560 - (x1 - x0)) / 2
    shift = round(lsb - x0)
    spaced[name] = shift
    metrics[name] = (round(x1 - x0 + lsb + rsb), round(lsb))
    profiles[name] = (left + shift, metrics[name][0] - (right + shift))

# --- Crénage calculé sur les mêmes profils ---------------------------------

letters = [n for n in shapes if len(n) == 1 or n in ("ae", "oe", "AE", "OE") or n in UV2AGL.values() and n[0].isalpha() and any(n.endswith(s) for s in SUFFIX)]
marks = ["period", "comma", "quoteright", "hyphen", "colon", "question", "exclam"]


def white(a, b):
    gap = profiles[a][1] + profiles[b][0]
    gap = np.where(np.isinf(gap), 400, gap)
    return np.minimum(gap, 190)[10:36].mean(), gap.min()


pairs = []
for a in letters + marks:
    for b in letters + marks:
        if a in marks and b in marks or (a.islower() and len(a) == 1 and b[0].isupper()):
            continue
        mean, least = white(a, b)
        goal = 138
        k = (goal - mean) * 0.72 if mean > goal + 12 else 0
        # Jamais deux formes à moins de 34 unités l'une de l'autre.
        k = max(k, 34 - least, -120)
        if abs(k) >= 10:
            pairs.append((a, b, round(k)))

# --- Assemblage ------------------------------------------------------------

order = [".notdef", "space", "uni00A0", "uni202F", *shapes]
cmap = {0x20: "space", 0xA0: "uni00A0", 0x202F: "uni202F", 0x2009: "uni202F", 0x2011: "hyphen"}
names = {v: k for k, v in UV2AGL.items()}
for name in shapes:
    cmap[int(name[3:], 16) if name.startswith("uni") and len(name) == 7 else names[name]] = name

outlines = {}
for name in order:
    pen = TTGlyphPen(None)
    if name in shapes:
        shapes[name].draw(TransformPen(Cu2QuPen(pen, 0.25 * K, reverse_direction=False), (K, 0, 0, K, spaced[name] * K, 0)))
    elif name == ".notdef":
        for box in ([(60, 0), (60, 700), (440, 700), (440, 0)], [(100, 40), (400, 40), (400, 660), (100, 660)]):
            box = [(x * K, y * K) for x, y in box]
            pen.moveTo(box[0])
            for point in box[1:]:
                pen.lineTo(point)
            pen.closePath()
    outlines[name] = pen.glyph()
metrics |= {".notdef": (500, 60), "space": (232, 0), "uni00A0": (232, 0), "uni202F": (130, 0)}

font = FontBuilder(1000 * K, isTTF=True)
font.setupGlyphOrder(order)
font.setupCharacterMap(cmap)
font.setupGlyf(outlines)
font.setupHorizontalMetrics({n: (metrics[n][0] * K, outlines[n].xMin if hasattr(outlines[n], "xMin") else 0) for n in order})
font.setupHorizontalHeader(ascent=980 * K, descent=-270 * K)
font.setupNameTable({"familyName": NAME, "styleName": "Regular", "uniqueFontIdentifier": f"{NAME}-Regular-1", "fullName": NAME, "psName": f"{NAME}-Regular", "version": "Version 1.000"})
font.setupOS2(version=4, sTypoAscender=980 * K, sTypoDescender=-270 * K, sTypoLineGap=0, usWinAscent=1000 * K, usWinDescent=280 * K, sxHeight=500 * K, sCapHeight=700 * K, usWeightClass=400, fsSelection=0xC0)
font.setupPost()
addOpenTypeFeaturesFromString(font.font, "languagesystem DFLT dflt;\nlanguagesystem latn dflt;\nfeature kern {\n" + "\n".join(f"  pos {a} {b} {k * K};" for a, b, k in pairs) + "\n} kern;")
font.font["head"].fontRevision = 1.0
font.font["head"].created = font.font["head"].modified = 3881692800  # date fixe : même source, même fichier

target = Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT / "src/fonts/gousse.woff2"
target.parent.mkdir(parents=True, exist_ok=True)
font.font.flavor = "woff2"
font.font.recalcTimestamp = False
font.save(target)
print(f"{target} : {len(shapes)} signes, {len(pairs)} crénages, {target.stat().st_size / 1024:.1f} Ko")
