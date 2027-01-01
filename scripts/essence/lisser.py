"""Lisse les formes calculées avant le rendu : python lisser.py <formes.npz> <formes-lisses.npz>

Le calcul du choc laisse sur la surface un relief de la taille de sa grille. Invisible à l'œil nu, il casse les reflets
en zigzag sur les anneaux. On lisse chaque profil le long de lui-même, puis l'onde d'une image à l'autre.
"""
import sys
import numpy as np
from scipy.ndimage import gaussian_filter1d

data = np.load(sys.argv[1], allow_pickle=True)
forms = data["formes"]
STEP, FAR = 0.008, 9.4


def along(line, sigma, mirror=True):
    """Lissage à pas constant ; de l'autre côté de l'axe, le profil continue en miroir : aucune pointe au centre."""
    d = np.concatenate([[0], np.cumsum(np.hypot(*np.diff(line, axis=0).T))])
    s = np.linspace(0, d[-1], max(int(d[-1] / STEP), 60))
    r, z = np.interp(s, d, line[:, 0]), np.interp(s, d, line[:, 1])
    n = len(r)
    rr = np.concatenate([-r[::-1], r[1:]]); zz = np.concatenate([z[::-1], z[1:]])
    k = sigma / (s[1] - s[0])
    for _ in range(2):
        rr, zz = gaussian_filter1d(rr, k, mode="nearest"), gaussian_filter1d(zz, k, mode="nearest")
    r, z = rr[n - 1:], zz[n - 1:]
    r[0] = 1e-4
    return np.stack([np.maximum(r, 1e-4), z], -1)


grid = np.linspace(0, FAR, 1400)
pools = []
for frame in range(len(forms)):
    bath = next((line for line in forms[frame][1] if line[-1, 0] > 5), None)
    pools.append(None if bath is None else along(bath if bath[0, 0] < bath[-1, 0] else bath[::-1], 0.075))

# Loin du choc, la surface est une simple hauteur h(r) : on l'adoucit aussi dans le temps, et elle meurt sans marche.
heights = np.zeros((len(forms), len(grid)))
for f, line in enumerate(pools):
    if line is not None:
        outer = line[np.maximum.accumulate(line[:, 0]) <= line[:, 0] + 1e-9]
        heights[f] = np.interp(grid, outer[:, 0], outer[:, 1])
heights = gaussian_filter1d(gaussian_filter1d(heights, 0.06 / (grid[1] - grid[0]), axis=1), 1.6, axis=0)
fade = lambda r, a, b: np.clip((r - a) / (b - a), 0, 1) ** 2 * (3 - 2 * np.clip((r - a) / (b - a), 0, 1))
out = np.empty(len(forms), object)
for f, line in enumerate(pools):
    others = [along(l, 0.03) if l[0, 0] < 0.05 and len(l) > 20 else l for l in forms[f][1] if l[-1, 0] <= 5]
    if line is not None:
        w = fade(line[:, 0], 2.6, 3.8)
        line = np.stack([line[:, 0], line[:, 1] * (1 - w) + np.interp(line[:, 0], grid, heights[f]) * w], -1)
        line[:, 1] *= 1 - fade(line[:, 0], 7.0, FAR)
        others = [line] + others
    out[f] = (forms[f][0], others)
np.savez_compressed(sys.argv[2], formes=out, sol=data["sol"])
