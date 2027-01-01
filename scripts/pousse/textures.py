"""Prépare tex.npz : peau des gousses, feuilles et fond, pris dans la vraie photo (à plat, lumière retirée)."""
import sys, numpy as np, cv2
from scipy.ndimage import gaussian_filter
SRC = sys.argv[1] if len(sys.argv) > 1 else "/home/user/site-vanille/photos/originals/unsplash-1659608300925.jpg"
im = cv2.imread(SRC)[:, :, ::-1].astype(np.float32) / 255
lin = np.where(im <= .04045, im / 12.92, ((im + .055) / 1.055) ** 2.4).astype(np.float32)
LUM = np.array([.2126, .7152, .0722], np.float32)

def unwrap(left, right, W, H, inset=(0, 1), off=(0, 0), s=1.):
    """Déplie une forme décrite par ses deux bords : colonnes = d'un bord à l'autre, lignes = le long."""
    L, R = np.array(left, float), np.array(right, float)
    for P in (L, R): P[:, 0] = (P[:, 0] - off[0]) / s + off[2]; P[:, 1] = P[:, 1] / s + off[3]
    y = np.linspace(max(L[0, 1], R[0, 1]), min(L[-1, 1], R[-1, 1]), H)
    a, b = np.interp(y, L[:, 1], L[:, 0]), np.interp(y, R[:, 1], R[:, 0])
    u = np.linspace(*inset, W)
    mx = (a[:, None] + (b - a)[:, None] * u[None]).astype(np.float32); my = np.repeat(y[:, None], W, 1).astype(np.float32)
    return cv2.remap(lin, mx, my, cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE).clip(1e-4, 4), (b - a) / (y[-1] - y[0])

def flat(t, sx, sy, keep=0.):
    """Retire l'éclairage : rapport au voisinage ; garde la couleur locale en partie."""
    low = np.stack([gaussian_filter(t[..., c], (sy, sx), mode="nearest") for c in range(3)], -1)
    return t / low

# --- gousses
def pod(rows, H=1280):
    L = [(a, y) for y, a, b in rows]; R = [(b, y) for y, a, b in rows]
    return unwrap(L, R, 128, H, (.13, .87), (0, 0, 1000, 900), .75)[0]
P = [pod(r) for r in (
    [(150, 235, 290), (300, 233, 300), (450, 242, 318), (600, 250, 332), (800, 258, 343), (1000, 258, 342), (1200, 248, 328)],
    [(150, 312, 360), (300, 318, 385), (450, 325, 405), (600, 340, 420), (750, 348, 432), (900, 358, 445), (1050, 370, 458), (1170, 383, 465)],
    [(150, 378, 455), (300, 400, 480), (450, 415, 500), (600, 432, 518), (750, 445, 528), (880, 452, 532)],
    [(300, 120, 190), (450, 90, 165), (600, 80, 160), (750, 78, 155), (900, 88, 158), (1000, 115, 168)])]
skins = []
for t in P:
    f = flat(t, 22, 30); skins.append(1 + (f - 1) * 1.0)
scar, _ = unwrap([(518, 290), (530, 400), (530, 520), (534, 600)], [(572, 290), (588, 400), (592, 520), (596, 600)], 128, 400, (.06, .94), (0, 0, 1000, 900), .75)
base = np.median(scar.reshape(-1, 3), 0); sc = scar / base
red = scar[..., 0] / (scar[..., 1] + .01); m = gaussian_filter(((red > 1.05) & (scar[..., 0] > .06)).astype(np.float32), 1.3)
skins.append(np.concatenate([scar * 1., m[..., None]], -1))

# --- feuilles
def leaf(L, R, off, s, W=512, H=1536, sig=(60, 90)):
    t, w = unwrap(L, R, W, H, (.012, .988), off, s); return flat(t, *sig), w, t
B = leaf([(85, 100), (77, 200), (80, 350), (72, 500), (60, 620), (51, 760), (62, 850), (80, 950), (103, 1030), (117, 1120), (142, 1200), (176, 1270), (207, 1325), (222, 1380), (226, 1405)],
         [(200, 100), (290, 125), (330, 200), (360, 275), (388, 360), (410, 460), (424, 560), (430, 680), (427, 780), (414, 900), (394, 1040), (359, 1150), (319, 1230), (274, 1300), (250, 1370), (238, 1405)], (0, 0, 2650, 600), .7)
C = leaf([(830, 77), (770, 140), (725, 220), (685, 310), (650, 410), (615, 530), (585, 640), (556, 740), (536, 840), (521, 940), (517, 1020), (526, 1110), (546, 1200), (564, 1260), (566, 1285)],
         [(940, 77), (934, 140), (908, 250), (878, 370), (843, 490), (803, 630), (754, 780), (708, 900), (663, 1030), (618, 1140), (582, 1205), (573, 1260), (573, 1285)], (489, 0, 1550, 1400), .75)
A = leaf([(1290, 60), (1240, 130), (1200, 220), (1160, 320), (1120, 440), (1085, 570), (1067, 680), (1060, 780), (1067, 880), (1081, 960), (1088, 1050), (1076, 1120), (1072, 1180)],
         [(1530, 60), (1574, 120), (1594, 200), (1589, 310), (1564, 450), (1518, 580), (1449, 720), (1369, 860), (1288, 970), (1198, 1050), (1130, 1110), (1094, 1150), (1077, 1180)], (1014, 0, 3550, 700), .8)

# --- fond : la photo entière, liens bleus et trouées mauves éteints
g = lin.copy(); cold = np.clip((g[..., 2] - g[..., 1] * 1.02) / (g[..., 1] + .02), 0, 1); cold = cv2.GaussianBlur(cold, (0, 0), 9)[..., None]
lum = (g @ LUM)[..., None]; dull = np.minimum(lum, .10) * np.array([.75, 1.0, .72], np.float32)
g = g * (1 - np.clip(cold * 3, 0, 1)) + dull * np.clip(cold * 3, 0, 1)
bg = cv2.resize(cv2.GaussianBlur(g, (0, 0), 5), (2400, 1351), interpolation=cv2.INTER_AREA)
out = dict(skin0=skins[0], skin1=skins[1], skin2=skins[2], skin3=skins[3], scar=skins[4], leafA=A[0], leafB=B[0], leafC=C[0], widA=A[1], widB=B[1], widC=C[1], fond=bg)
np.savez_compressed("/tmp/pousse/tex.npz", **{k: v.astype(np.float16) for k, v in out.items()})
enc = lambda x: (np.clip(x, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)[:, :, ::-1]
row = [enc(s * .25)[:1280] for s in skins[:4]] + [cv2.resize(enc(x[0] * .25), (427, 1280)) for x in (A, B, C)] + [cv2.copyMakeBorder(enc(scar * 3), 0, 880, 0, 0, cv2.BORDER_CONSTANT)]
cv2.imwrite("/tmp/pousse/tex_vue.png", np.concatenate(row, 1)); cv2.imwrite("/tmp/pousse/tex_fond.jpg", enc(bg))
for n, t in zip("ABC", (A, B, C)): print(n, np.median(t[2].reshape(-1, 3), 0))
for t in P: print(np.median(t.reshape(-1, 3), 0))
