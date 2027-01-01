"""Transforme un squelette (points, direction, épaisseur) en contour lissé.

Chaque trait est pensé comme une gousse : un corps qui s'affine et se renfle, un bout
qui s'enroule en crosse, un pied légèrement évasé comme l'attache sur la liane.
"""
import math

import numpy as np
import pathops
from scipy.interpolate import PchipInterpolator


def _speed(a, b):
    """Longueur de poignée de Hobby (METAFONT) pour des angles relatifs a et b."""
    num = 2 + math.sqrt(2) * (math.sin(a) - math.sin(b) / 16) * (math.sin(b) - math.sin(a) / 16) * (math.cos(a) - math.cos(b))
    den = 1 + 0.5 * (math.sqrt(5) - 1) * math.cos(a) + 0.5 * (3 - math.sqrt(5)) * math.cos(b)
    return num / (3 * den)


def _wrap(a):
    return (a + math.pi) % (2 * math.pi) - math.pi


def _centerline(knots):
    points, tangents, stops = [], [], [0]
    for (x0, y0, d0, _), (x1, y1, d1, _) in zip(knots, knots[1:]):
        p0, p3 = np.array([x0, y0], float), np.array([x1, y1], float)
        chord = math.atan2(y1 - y0, x1 - x0)
        length = math.hypot(x1 - x0, y1 - y0)
        d0, d1 = math.radians(d0), math.radians(d1)
        a, b = _wrap(d0 - chord), _wrap(chord - d1)
        p1 = p0 + length * min(_speed(a, b), 1.1) * np.array([math.cos(d0), math.sin(d0)])
        p2 = p3 - length * min(_speed(b, a), 1.1) * np.array([math.cos(d1), math.sin(d1)])
        n = max(12, int(length / 2.5))
        t = np.linspace(0, 1, n + 1)[:, None]
        pos = (1 - t) ** 3 * p0 + 3 * (1 - t) ** 2 * t * p1 + 3 * (1 - t) * t**2 * p2 + t**3 * p3
        der = 3 * (1 - t) ** 2 * (p1 - p0) + 6 * (1 - t) * t * (p2 - p1) + 3 * t**2 * (p3 - p2)
        keep = slice(0 if not points else 1, None)
        points.append(pos[keep])
        tangents.append(der[keep])
        stops.append(stops[-1] + n)
    points, tangents = np.vstack(points), np.vstack(tangents)
    return points, tangents / np.linalg.norm(tangents, axis=1)[:, None], stops


def _fit(points, t0, t1, error, out):
    """Ajuste des cubiques sur une suite de points (Schneider)."""
    if len(points) == 2:
        d = np.linalg.norm(points[1] - points[0]) / 3
        out.append((points[0] + t0 * d, points[1] - t1 * d, points[1]))
        return
    u = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(points, axis=0), axis=1))])
    chord = np.linalg.norm(points[-1] - points[0])
    u /= u[-1]
    for _ in range(5):
        b = np.array([(1 - u) ** 3, 3 * u * (1 - u) ** 2, 3 * u**2 * (1 - u), u**3]).T
        a1, a2 = b[:, 1:2] * t0, b[:, 2:3] * -t1
        rest = points - (b[:, :1] + b[:, 1:2]) * points[0] - (b[:, 2:3] + b[:, 3:]) * points[-1]
        m = np.array([[np.sum(a1 * a1), np.sum(a1 * a2)], [np.sum(a1 * a2), np.sum(a2 * a2)]])
        v = np.array([np.sum(a1 * rest), np.sum(a2 * rest)])
        try:
            h0, h1 = np.linalg.solve(m, v)
        except np.linalg.LinAlgError:
            h0 = h1 = chord / 3
        if h0 < chord * 0.02 or h1 < chord * 0.02:
            h0 = h1 = chord / 3
        c = np.array([points[0], points[0] + t0 * h0, points[-1] - t1 * h1, points[-1]])
        delta = b @ c - points
        gaps = np.sum(delta**2, axis=1)
        if gaps.max() < error**2:
            out.append((c[1], c[2], c[3]))
            return
        d1 = 3 * ((1 - u) ** 2)[:, None] * (c[1] - c[0]) + 6 * ((1 - u) * u)[:, None] * (c[2] - c[1]) + 3 * (u**2)[:, None] * (c[3] - c[2])
        d2 = 6 * (1 - u)[:, None] * (c[2] - 2 * c[1] + c[0]) + 6 * u[:, None] * (c[3] - 2 * c[2] + c[1])
        den = np.sum(d1 * d1, axis=1) + np.sum(delta * d2, axis=1)
        u = np.clip(u - np.where(np.abs(den) > 1e-9, np.sum(delta * d1, axis=1) / np.where(den == 0, 1, den), 0), 0, 1)
    k = min(max(int(gaps.argmax()), 1), len(points) - 2)
    mid = points[k + 1] - points[k - 1]
    mid = mid / (np.linalg.norm(mid) or 1)
    _fit(points[: k + 1], t0, mid, error, out)
    _fit(points[k:], mid, t1, error, out)


def _unit(v):
    return v / (np.linalg.norm(v) or 1)


def _closed(path, pieces, error=0.3):
    """Ferme un contour. Deux morceaux qui se suivent en douceur partagent la même tangente."""
    clean = []
    for piece in pieces:
        keep = np.concatenate([[True], np.linalg.norm(np.diff(piece, axis=0), axis=1) > 1e-3])
        if keep.sum() > 1:
            clean.append(piece[keep])
    starts = [_edge_tangent(p[:3]) for p in clean]
    ends = [-_edge_tangent(p[::-1][:3]) for p in clean]
    for k in range(len(clean)):
        n = (k + 1) % len(clean)
        if ends[k] @ starts[n] > 0.9:
            ends[k] = starts[n] = _unit(ends[k] + starts[n])
    pen = path.getPen()
    pen.moveTo(tuple(clean[0][0]))
    for piece, t0, t1 in zip(clean, starts, ends):
        curves = []
        _fit(piece, t0, t1, error, curves)
        for c1, c2, p in curves:
            pen.curveTo(tuple(c1), tuple(c2), tuple(p))
    pen.closePath()


def _edge_tangent(points):
    """Tangente au premier point, par la parabole qui passe par les trois premiers."""
    if len(points) < 3:
        return _unit(points[1] - points[0])
    a, b = np.linalg.norm(points[1] - points[0]), np.linalg.norm(points[2] - points[1])
    first, second = (points[1] - points[0]) / a, (points[2] - points[1]) / b
    return _unit(first + (first - second) * a / (a + b))


def trait(path, knots, start=None, end=None):
    """Trait ouvert. start et end sont les rayons d'arrondi des bouts (None : bout rond)."""
    points, tangents, stops = _centerline(knots)
    s = np.concatenate([[0], np.cumsum(np.linalg.norm(np.diff(points, axis=0), axis=1))])
    widths = [k[3] for k in knots]
    width = PchipInterpolator(s[stops], widths)
    r0 = widths[0] / 2 if start is None else start
    r1 = widths[-1] / 2 if end is None else end
    # Échantillonnage resserré dans les bouts, où l'épaisseur tombe à zéro.
    ease = (1 - np.cos(np.linspace(0, math.pi / 2, 14)))
    grid = np.unique(np.concatenate([ease * r0, s[(s > r0) & (s < s[-1] - r1)], s[-1] - ease * r1]))
    px, py = np.interp(grid, s, points[:, 0]), np.interp(grid, s, points[:, 1])
    tx, ty = np.interp(grid, s, tangents[:, 0]), np.interp(grid, s, tangents[:, 1])
    half = width(grid) / 2
    def cap(distance, radius, edge):
        k = np.clip(distance / radius, 0, 1)
        return np.maximum(edge - radius, 0) + np.minimum(radius, edge) * np.sqrt(1 - (1 - k) ** 2)
    first, last = grid < r0, grid > s[-1] - r1
    half[first] = cap(grid[first], r0, half[first])
    half[last] = cap(s[-1] - grid[last], r1, half[last])
    center = np.stack([px, py], 1)
    normal = np.stack([-ty, tx], 1)
    left, right = center + normal * half[:, None], center - normal * half[:, None]
    i, j = int(first.sum()), len(grid) - int(last.sum()) - 1
    pieces = [right[: i + 1], right[i : j + 1], right[j:], np.array([right[-1], left[-1]]), left[::-1][: len(grid) - j], left[i : j + 1][::-1], left[: i + 1][::-1], np.array([left[0], right[0]])]
    _closed(path, [p for p in pieces if len(p) > 1])


def anneau(path, cx, cy, rx, ry, thick, thin, tilt=14, square=2.15):
    """Trait fermé (o, 0...) : plein sur les côtés, fin en haut et en bas, axe penché."""
    a = np.linspace(0, 2 * math.pi, 241)
    c, s = np.cos(a), np.sin(a)
    center = np.stack([cx + rx * np.sign(c) * np.abs(c) ** (2 / square), cy + ry * np.sign(s) * np.abs(s) ** (2 / square)], 1)
    d = np.gradient(center[:-1], axis=0)
    d = np.roll(center[:-1], -1, 0) - np.roll(center[:-1], 1, 0)
    d = np.vstack([d, d[:1]])
    d /= np.linalg.norm(d, axis=1)[:, None]
    normal = np.stack([d[:, 1], -d[:, 0]], 1)
    half = (thin + (thick - thin) * np.abs(np.cos(a - math.radians(tilt))) ** 1.6) / 2
    for side in (1, -1):
        ring = center + normal * (side * half)[:, None]
        ring = ring if side == 1 else ring[::-1]
        _closed(path, [ring[k : k + 61] for k in range(0, 240, 60)])


def graine(path, cx, cy, rx, ry, angle=0):
    """Point plein, en forme de graine."""
    a = np.linspace(0, 2 * math.pi, 121)
    x, y, r = rx * np.cos(a), ry * np.sin(a), math.radians(angle)
    ring = np.stack([cx + x * math.cos(r) - y * math.sin(r), cy + x * math.sin(r) + y * math.cos(r)], 1)
    _closed(path, [ring[k : k + 31] for k in range(0, 120, 30)])


def fusion(path):
    path.simplify(fix_winding=True, keep_starting_points=False)
    return path


def coupe(path, low=None, high=None):
    """Coupe net au ras de la ligne, pour que les pointes des diagonales s'y posent à plat."""
    box = pathops.Path()
    pen = box.getPen()
    y0, y1 = -2000 if low is None else low, 2000 if high is None else high
    pen.moveTo((-2000, y0)); pen.lineTo((4000, y0)); pen.lineTo((4000, y1)); pen.lineTo((-2000, y1)); pen.closePath()
    path.simplify(fix_winding=True)
    kept = pathops.op(path, box, pathops.PathOp.INTERSECTION)
    path.reset()
    kept.draw(path.getPen())
