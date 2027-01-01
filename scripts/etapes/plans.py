"""Cadre les vraies photos des étapes « attendre » et « affiner ».

python plans.py <attendre|affiner> <paysage|portrait> <fichier.mp4>   (pip install numpy opencv-python-headless)
La caméra avance et la lumière passe. La photo n'est jamais déformée. « Marier la fleur » est une vraie vidéo (photos/videos.json).
"""
import os
import subprocess
import sys
import cv2
import numpy as np

plan, shape, out = sys.argv[1:4]
step = int(sys.argv[4]) if len(sys.argv) > 4 else 1
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "../../photos/originals/")
W, H = (1920, 1080) if shape == "paysage" else (1080, 1350)
FPS, SECONDS = 30, 8.4
TAU = 2 * np.pi


def ease(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def smooth(d, a, b):
    """Douceur de bord : 1 en dessous de a, 0 au-dessus de b."""
    return 1 - ease((d - a) / (b - a))


def blur(x, s):
    return cv2.GaussianBlur(x, (0, 0), s)


class Plan:
    """Une photo de travail en BGR flottant, un cadre de départ et un cadre d'arrivée (centre x, centre y, largeur)."""

    def __init__(self, file, width, seconds, start, end):
        image = cv2.imread(ROOT + file)
        self.h, self.w = round(image.shape[0] * width / image.shape[1]), width
        self.photo = cv2.resize(image, (self.w, self.h), interpolation=cv2.INTER_AREA).astype(np.float32) / 255
        self.frames, self.start, self.end = int(seconds * FPS), np.array(start, float), np.array(end, float)
        self.prepare()

    def prepare(self): ...

    def motion(self, X, Y, t, p):
        return X, Y

    def light(self, image, X, Y, t, p):
        return image

    def frame(self, i):
        p, t = i / (self.frames - 1), i / FPS
        # Travelling presque linéaire : il ne s'arrête jamais, les fondus s'enchaînent sur un mouvement.
        q = 0.75 * p + 0.25 * ease(p)
        cx, cy, width = self.start + (self.end - self.start) * q
        zoom = width * self.w / W
        x, y = np.meshgrid((np.arange(W) - W / 2 + 0.5) * zoom + cx * self.w, (np.arange(H) - H / 2 + 0.5) * zoom + cy * self.h)
        sx, sy = self.motion(x.astype(np.float32), y.astype(np.float32), t, p)
        image = cv2.remap(self.photo, sx.astype(np.float32), sy.astype(np.float32), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT)
        image = self.light(np.clip(image, 0, 1), sx, sy, t, p)
        u, v = np.meshgrid(np.linspace(-1, 1, W), np.linspace(-1, 1, H))
        image = image * (1 - 0.30 * np.clip(u**2 * 0.8 + v**2 * 0.7, 0, 1.4))[..., None]
        return (np.clip(image, 0, 1) * 255 + 0.5).astype(np.uint8)


def sample(mask, X, Y):
    return cv2.remap(mask, X.astype(np.float32), Y.astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE)


def warm(image, sat, gain, tint=(0.86, 0.96, 1.06), gamma=1.0):
    grey = image @ np.array([0.11, 0.59, 0.30], np.float32)
    image = grey[..., None] + (image - grey[..., None]) * sat
    return np.clip(image * gain, 0, 1) ** gamma * np.array(tint, np.float32)


class Attendre(Plan):
    def light(self, image, X, Y, t, p):
        # Du matin au soir : une bande de lumière traverse la liane, puis tout se réchauffe.
        u, v = X / self.w, Y / self.h
        beam = np.exp(-(((u - 0.35 * v - (-0.45 + 1.75 * p)) / 0.34) ** 2)).astype(np.float32)[..., None]
        evening = ease((p - 0.55) / 0.45)
        tint = np.array([0.88 - 0.20 * evening, 0.98 - 0.06 * evening, 1.02 + 0.10 * evening], np.float32)
        base = warm(image, 0.80, 0.78 - 0.14 * evening, (1, 1, 1), 1.04) * tint
        return base * (0.80 + 0.62 * beam)


class Affiner(Plan):
    def light(self, image, X, Y, t, p):
        u = X / self.w
        v = Y / self.h
        beam = np.exp(-(((u + 0.4 * v - (0.25 + 0.95 * p)) / 0.42) ** 2)).astype(np.float32)[..., None]
        return warm(image, 0.95, 0.72, (0.80, 0.92, 1.03), 1.15) * (0.72 + 0.42 * beam)


wide = shape == "paysage"
PLANS = {
    "attendre": lambda: Attendre(ATTENDRE, 3400, SECONDS, (0.50, 0.46, 0.94) if wide else (0.27, 0.49, 0.44), (0.47, 0.52, 0.80) if wide else (0.32, 0.50, 0.39)),
    "affiner": lambda: Affiner("pexels-14381802.jpg", 3600, SECONDS, (0.50, 0.42, 0.95) if wide else (0.55, 0.45, 0.62), (0.53, 0.38, 0.72) if wide else (0.56, 0.40, 0.50)),
}
ATTENDRE = "unsplash-1659608300925.jpg"

if __name__ == "__main__":
    shot = PLANS[plan]()
    if step > 1:  # planche de contrôle
        os.makedirs(out, exist_ok=True)
        for i in range(0, shot.frames, step):
            cv2.imwrite(f"{out}/{i:04d}.jpg", shot.frame(i), [cv2.IMWRITE_JPEG_QUALITY, 96])
    else:
        pipe = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-preset", "fast", "-crf", "12", "-pix_fmt", "yuv420p", out], stdin=subprocess.PIPE)
        for i in range(shot.frames):
            pipe.stdin.write(shot.frame(i).tobytes())
        pipe.stdin.close()
        pipe.wait()
    print(plan, shape, shot.frames)
