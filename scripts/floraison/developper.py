"""Développement de l'image comme une photo : halo, franges, grain, vignettage, léger flou d'optique."""
import sys, numpy as np
from PIL import Image
im = Image.open(sys.argv[1]).convert("RGB"); W, H = im.size; a = np.asarray(im, np.float32) / 255; rng = np.random.default_rng(int("".join(c for c in sys.argv[1].replace("\\", "/").split("/")[-1] if c.isdigit()) or 5)); k = max(W, H) / 1920
def blur(x, r):
    fy, fx = np.fft.fftfreq(H)[:, None, None], np.fft.rfftfreq(W)[None, :, None]
    return np.fft.irfft2(np.fft.rfft2(x, axes=(0, 1)) * np.exp(-2 * (np.pi * r) ** 2 * (fx ** 2 + fy ** 2)), (H, W), axes=(0, 1)).astype(np.float32)
a = a * .75 + blur(a, .8 * k) * .25
hi = np.clip(a - .72, 0, 1); a = a + blur(hi, 9 * k) * np.array([.55, .28, .14]) + blur(hi, 40 * k) * .25
y, x = np.mgrid[0:H, 0:W]; d = np.hypot(x - W / 2, y - H / 2) / (max(W, H) / 2); a *= (1 - .17 * d ** 2.2)[..., None]
for ch, s in ((0, .9988), (1, .9992), (2, .9996)):
    a[..., ch] = np.asarray(Image.fromarray(a[..., ch]).transform((W, H), Image.AFFINE, (s, 0, W / 2 * (1 - s), 0, s, H / 2 * (1 - s)), Image.BICUBIC))
g = rng.normal(0, 1, (H, W, 3)).astype(np.float32) * .45 + rng.normal(0, 1, (H, W, 1)).astype(np.float32) * .8; g = blur(g, .55); g /= g.std()
a = np.clip(a, 0, 1); a = a * .72 + (a * a * (3 - 2 * a)) * .28; m = a.mean(-1, keepdims=True); a = m + (a - m) * 1.08; a *= np.array([.985, 1.0, .965], np.float32)   # courbe douce, rose retiré
l = a.mean(-1, keepdims=True); a += g * .010 * (.5 + 1.2 * np.sqrt(np.clip(l * (1 - l), 0, 1)))
Image.fromarray((np.clip(a, 0, 1) * 255 + .5).astype(np.uint8)).save(sys.argv[2], quality=95)
