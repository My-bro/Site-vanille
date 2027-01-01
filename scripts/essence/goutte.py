"""Goutte qui perle, se détache et tombe : équations du filet élancé (Eggers et Dupont, 1994), tranches qui suivent le liquide.

Unités : longueur capillaire (2,1 mm) et temps capillaire (14,6 ms). À 3000 images/s, une unité de temps vaut 44 images.
python goutte.py <sortie.npz>
"""
import sys
import numpy as np

R0, OH = 0.56, 0.035        # rayon mouillé à la pointe, viscosité (fraction du capillaire)
PER_UNIT = 44
H = 7.0                     # hauteur de chute, de la pointe à la surface


def target(z, v):
    """Redécoupe un corps : tranches courtes où le rayon est petit, ou près des bouts."""
    dz = np.diff(z); r = np.sqrt(v / np.pi / dz)
    mid = (z[1:] + z[:-1]) / 2
    end = np.minimum(mid - z[0], z[-1] - mid)
    want = np.clip(np.minimum(0.35 * r, 0.02 + 0.25 * end), 0.012, 0.06)
    density = np.concatenate([[0], np.cumsum(dz / want)])
    n = max(6, int(np.ceil(density[-1])))
    return np.interp(np.linspace(0, density[-1], n + 1), density, z)


def remesh(z, v, u):
    new = target(z, v)
    V = np.concatenate([[0], np.cumsum(v)])
    nv = np.diff(np.interp(new, z, V))
    nu = np.interp(new, z, u)
    # quantité de mouvement conservée à l'échelle du corps
    def mom(v, u): return (v * (u[1:] + u[:-1]) / 2).sum()
    nu += (mom(v, u) - mom(nv, nu)) / nv.sum()
    return new, nv, nu


def accel(z, v, u, pinned):
    """z croît vers le bas. Nœuds z, volumes v entre nœuds, vitesses u aux nœuds."""
    dz = np.diff(z)
    a = v / dz                      # aire x
    r = np.sqrt(a / np.pi)
    # rayon aux nœuds ; 0 aux bouts libres
    rn = np.empty(len(z)); rn[1:-1] = (r[1:] + r[:-1]) / 2
    rn[0], rn[-1] = (R0 if pinned else 0), 0
    # énergie de surface : troncs de cône entre nœuds
    dr = rn[1:] - rn[:-1]
    L = np.sqrt(dz * dz + dr * dr)
    S = rn[1:] + rn[:-1]
    # dE = pi * (S*L)
    dE_dz = np.pi * S * dz / L
    dE_dr1 = np.pi * (L + S * dr / L)
    dE_dr0 = np.pi * (L - S * dr / L)
    g_rn = np.zeros(len(z)); g_rn[1:] += dE_dr1; g_rn[:-1] += dE_dr0
    g_r = np.zeros(len(r)); g_r += g_rn[1:-1].sum() * 0
    g_r[1:] += g_rn[1:-1] / 2; g_r[:-1] += g_rn[1:-1] / 2
    g_dz = dE_dz + g_r * (-0.5 * r / dz)
    visc = 3 * OH * a * np.diff(u) / dz
    t = g_dz + visc                 # tension portée par chaque tranche
    f = np.zeros(len(z)); f[1:] -= t; f[:-1] += t
    m = np.zeros(len(z)); m[1:] += v / 2; m[:-1] += v / 2
    return f / m + 1.0, r


def run(period, cycles=4):
    Q = None
    z = np.linspace(0, 0.9, 40); v = np.pi * R0**2 * np.maximum(1 - ((z[1:] + z[:-1]) / 1.8) ** 2, .05) * np.diff(z); u = np.zeros(40)
    bodies = [[z, v, u, True]]
    Q = VOL / period
    t, frame, out, cuts = 0.0, 0, [], []
    while frame < period * PER_UNIT * cycles:
        small = min(np.diff(b[0]).min() for b in bodies)
        dt = min(0.18 * small**1.5 if small < 1 else 1, 2e-3, 0.2 * small**2 / (3 * OH))
        nxt = (frame + 1) / PER_UNIT
        dt = min(dt, nxt - t + 1e-12)
        for b in bodies:
            z, v, u, pinned = b
            a, r = accel(z, v, u, pinned)
            u = u + dt * a
            if pinned:
                u[0] = 0; v = v.copy(); v[0] += Q * dt
            b[0], b[1], b[2] = z + dt * u, v, u
        t += dt
        b = bodies[0]
        out_cut = None
        for k, b in enumerate(bodies):
            z, v, u, pinned = b
            if k > 0 and not (z[-1] - z[0] > 1.0 and len(v) > 12): continue
            r = np.sqrt(v / np.pi / np.diff(z)); mid = (z[1:] + z[:-1]) / 2
            ok = (mid - z[0] > 0.12) & (z[-1] - mid > 0.12)
            if ok.any():
                i = np.where(ok)[0][np.argmin(r[ok])]
                if r[i] < 0.028 and i > 2 and i < len(v) - 3:
                    out_cut = (k, i); break
        if out_cut:
            k, i = out_cut
            z, v, u, pinned = bodies[k]
            bodies[k] = [z[:i + 1], v[:i], u[:i + 1], pinned]
            bodies.append([z[i + 1:], v[i + 1:], u[i + 1:], False])
            cuts.append((t, z[i], v[i + 1:].sum()))
        for b in bodies:
            dz = np.diff(b[0])
            if b[0].size < 7 and not b[3]: continue
            b[0], b[1], b[2] = remesh(b[0], b[1], b[2]) if STEP[0] % 12 == 0 else (b[0], b[1], b[2])
        STEP[0] += 1
        bodies = [b for b in bodies if b[3] or (b[0][-1] < H + 1.2 and b[1].sum() > 2e-4)]
        if t >= nxt - 1e-9:
            frame += 1
            out.append([(b[0].copy(), b[1].copy(), b[2].copy()) for b in bodies])
    return out, cuts


STEP = [0]
VOL = 2.45
if __name__ == "__main__":
    import time
    s = time.time()
    period = float(sys.argv[2]) if len(sys.argv) > 2 else 600 / PER_UNIT
    out, cuts = run(period, float(sys.argv[3]) if len(sys.argv) > 3 else 3)
    print(time.time() - s, "s", STEP, [tuple(round(float(x), 3) for x in c) for c in cuts])
    np.savez_compressed(sys.argv[1], frames=np.array([[(z, v, u) for z, v, u in f] for f in out] + [None], dtype=object)[:-1])
