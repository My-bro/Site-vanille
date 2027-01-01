"""Assemble les deux calculs en une boucle : un profil (r, z) par image, du col à l'onde.

python formes.py <formes.npz> [maille]   (environ 3 minutes, `pip install numpy scipy contourpy`, compilateur C)
"""
import os
import subprocess
import sys
import contourpy
import numpy as np
from scipy.ndimage import gaussian_filter1d
import goutte

out, h = os.path.abspath(sys.argv[1]), float(sys.argv[2]) if len(sys.argv) > 2 else 0.03
N = 560                                   # images de la boucle : 9,3 s à 60 images/s
FLOOR = 5.0                               # distance de la pointe à la surface
CRASH, NU = 6.3, 0.02                     # vitesse d'impact et viscosité du calcul
here = os.path.dirname(os.path.abspath(__file__))
tmp = os.path.splitext(out)[0]

# 1. Gouttes : on prend le troisième cycle, déjà périodique.
goutte.PER_UNIT = 220
cache = f"{tmp}-gouttes.npy"
if os.path.exists(cache):
    bodies, cuts = np.load(cache, allow_pickle=True)
else:
    bodies, cuts = goutte.run(10.6, 4.9)
    box = np.empty(2, dtype=object); box[0], box[1] = bodies, cuts
    np.save(cache, box, allow_pickle=True)
falls = [t for t, _, v in cuts if v > 1]
period = falls[-1] - falls[-2]
start = falls[-2] - 2.2                   # la boucle commence 1,5 s avant la chute
at = lambda i: bodies[int(round((start + i * period / N) * goutte.PER_UNIT)) - 1]


def outline(z, v, pinned):
    """Profil fermé sur l'axe, échantillonné finement et lissé."""
    r = np.sqrt(v / np.pi / np.diff(z))
    rn = np.concatenate([[goutte.R0 if pinned else 0], (r[1:] + r[:-1]) / 2, [0]])
    # Bouts ronds : près d'un pôle, r² varie linéairement.
    fine = np.linspace(0, 1, 1200)
    length = np.concatenate([[0], np.cumsum(np.hypot(np.diff(z), np.diff(rn)))])
    s = fine * length[-1]
    R, Z = np.interp(s, length, rn), np.interp(s, length, z)
    step = s[1]
    sigma = (0.07 if z[-1] - z[0] > 0.8 else 0.015) / step
    if pinned:
        R, Z = np.concatenate([2 * R[0] - R[1:][::-1], R, -R[:-1][::-1]]), np.concatenate([2 * Z[0] - Z[1:][::-1], Z, Z[:-1][::-1]])
    else:
        R, Z = np.concatenate([-R[1:][::-1], R, -R[:-1][::-1]]), np.concatenate([Z[1:][::-1], Z, Z[:-1][::-1]])
    R, Z = gaussian_filter1d(R, sigma)[1199:2399], gaussian_filter1d(Z, sigma)[1199:2399]
    return np.stack([np.maximum(R, 0), -Z], -1).astype(np.float32)


frames, hit = [], None
for i in range(N):
    shapes = []
    for k, (z, v, u) in enumerate(at(i)):
        if k and z[-1] >= FLOOR - 0.03:
            if v.sum() > 1 and hit is None:
                hit = i, (z, v, u)
            continue
        if k and v.sum() > 1 and hit is not None:
            continue
        shapes.append(outline(z, v, k == 0))
    frames.append(shapes)
first, (z, v, u) = hit
speed = (u[1:] + u[:-1]) @ v / 2 / v.sum()
print("période", round(period, 3), "impact image", first, "vitesse", round(speed, 2))

# 2. Impact : la même goutte, de même forme, entre dans le bain.
nr, nz, zb = round(9.6 / h), round(8.0 / h), -4.8
path = outline(z, v, False)
r, zz = (np.arange(nr) + 0.5) * h, zb + (np.arange(nz) + 0.5) * h
Z, R = np.meshgrid(zz, r, indexing="ij")
center = (path[:, 1].max() + path[:, 1].min()) / 2
drop = np.full(Z.shape, 9.0, np.float32)
near = (R < 1.6) & (Z < 2.4) & (Z > -0.6)
p = np.stack([R[near], Z[near]], -1)
p[:, 1] -= path[:, 1].min() - 0.0
p = np.stack([R[near], Z[near] + path[:, 1].min()], -1)
dist = np.sqrt(((p[:, None] - path[None, ::4]) ** 2).sum(-1)).min(1)
half = np.interp(-p[:, 1], -path[:, 1], path[:, 0], left=0, right=0)
drop[near] = np.where(p[:, 0] < half, -dist, dist)
k = 0.16
e = np.maximum(k - np.abs(drop - Z), 0) / k
phi = np.minimum(drop, Z) - e * e * k / 4
w = -CRASH * np.clip(0.5 + (Z - 0.02) / 0.10, 0, 1) * (R < 1.2)
with open(f"{tmp}-depart.bin", "wb") as f:
    phi.astype("f4").tofile(f); w.astype("f4").tofile(f)
slow = CRASH / speed                      # l'impact est joué ralenti : la goutte garde sa vitesse à l'écran
rate = slow * N / period
# Le premier choc garde tout son ralenti, puis le temps se détend peu à peu : l'onde ne traîne pas.
after = np.concatenate([[0], np.cumsum(np.interp(np.arange(N), [0, 50, 170], [1, 1, 1.75]))])
length = 430
if not os.path.exists(f"{tmp}-impact.bin"):
    subprocess.run(["gcc", "-O3", "-march=native", "-ffast-math", f"{here}/impact.c", "-o", f"{tmp}-calcul", "-lm"], check=True)
    subprocess.run([f"{tmp}-calcul", f"{tmp}-depart.bin", f"{tmp}-impact.bin", str(h), str(nr), str(nz), str(zb), str(after[length] / rate), str(rate), str(NU)], check=True)
field = np.memmap(f"{tmp}-impact.bin", np.float32, "r").reshape(-1, nz, nr)
print("images d'impact", len(field))
pools = [None] * N
flat = np.stack([np.linspace(0, 9, 700), np.zeros(700)], -1)
for i in range(N):
    step = (i - first) % N
    if step >= length:
        pools[i] = [flat.astype(np.float32)]
        continue
    j = min(after[step], len(field) - 1.001)
    f = field[int(j)] * (1 - j % 1) + field[int(j) + 1] * (j % 1)
    f = np.concatenate([f[:, :1], f], 1)
    lines = contourpy.contour_generator(np.concatenate([[0], r]), zz, f, line_type="Separate").lines(0)
    keep = []
    for line in lines:
        if len(line) < 12:
            continue
        outer = line[:, 0].max() > r[-1] - 2 * h
        d = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(line, axis=0).T))])
        if not outer and (line[:, 1].mean() < -0.1 or d[-1] < 0.3):
            continue                      # bulles et poussières de calcul
        if line[0, 0] > line[-1, 0]:
            line, = (line[::-1],)
        s = np.linspace(0, d[-1], max(40, int(d[-1] / 0.012)))
        a, b = np.interp(s, d, line[:, 0]), np.interp(s, d, line[:, 1])
        sig = 0.045 / s[1]
        m = len(a) - 1
        a = gaussian_filter1d(np.concatenate([-a[1:][::-1], a]), sig, mode="nearest")[m:]
        b = gaussian_filter1d(np.concatenate([b[1:][::-1], b]), sig, mode="nearest")[m:]
        if outer:
            # Le calcul s'arrête à 9,6 : l'onde s'éteint avant. En fin de boucle, le bain redevient lisse.
            b = b * np.clip((9 - a) / 3, 0, 1) * np.clip((length - step) / 110, 0, 1)
            a[0] = 0
        keep.append(np.stack([np.maximum(a, 0), b], -1).astype(np.float32))
    pools[i] = keep
box = np.empty((N, 2), dtype=object)
for i in range(N):
    box[i, 0], box[i, 1] = frames[i], pools[i]
np.savez_compressed(out, formes=box, impact=first, sol=FLOOR)
