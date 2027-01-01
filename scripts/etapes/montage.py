"""Assemble la boucle des étapes, sans raccord visible.

python montage.py <paysage|portrait> <dossier des plans> <film du séchage.mp4> <public/etapes> [public/floraison]
Plans attendus : mains, attendre et affiner en -paysage.mp4 et -portrait.mp4 (plans.py), séchage en film à 60 images/s (claude/sechage-essais).
Avec un dossier de floraison (80 images par format, comme public/essence), les gousses 3D remplacent le plan « attendre ».
"""
import glob
import os
import subprocess
import sys
import cv2
import numpy as np

shape, plans, drying, out = sys.argv[1:5]
bloom = sys.argv[5] if len(sys.argv) > 5 else None
W, H = (1920, 1080) if shape == "paysage" else (1080, 1350)
FPS = 30
CLIP, FADE = round(8.4 * FPS), round(0.9 * FPS)
STEP = CLIP - FADE
os.makedirs(out, exist_ok=True)


def cover(image):
    h, w = image.shape[:2]
    s = max(W / w, H / h)
    image = cv2.resize(image, (round(w * s), round(h * s)), interpolation=cv2.INTER_AREA if s < 1 else cv2.INTER_LANCZOS4)
    y, x = (image.shape[0] - H) // 2, (image.shape[1] - W) // 2
    return image[y:y + H, x:x + W]


class Video:
    def __init__(self, path):
        self.path, self.reader, self.at, self.last = path, None, -1, None

    def __call__(self, i):
        if self.reader is None or i < self.at:
            self.reader, self.at = cv2.VideoCapture(self.path), -1
        while self.at < i:
            ok, image = self.reader.read()
            self.at += 1
            if ok:
                self.last = image
        return self.last.astype(np.float32) / 255


class Sped:
    """Un film lu à une autre vitesse. La dernière image reste à l'écran."""

    def __init__(self, path, step):
        self.video, self.step = Video(path), step

    def __call__(self, i):
        return cover(self.video(round(i * self.step)))


class Images:
    """Images tenues, comme en stop motion. La dernière reste à l'écran."""

    def __init__(self, files, rate, grade=False):
        self.files, self.rate, self.grade, self.key = files, rate, grade, None

    def __call__(self, i):
        key = min(len(self.files) - 1, int(i * self.rate / FPS))
        if key != self.key:
            image = cover(cv2.imread(self.files[key])).astype(np.float32) / 255
            if self.grade:
                grey = image.mean(-1, keepdims=True)
                image = np.clip(grey + (image - grey) * 0.86, 0, 1) ** 0.92
            self.key, self.image = key, image
        return self.image


growing = Images(sorted(glob.glob(f"{bloom}/{'ecran-2560' if shape == 'paysage' else 'telephone-1080'}/*.webp"))[40:], 5) if bloom else Video(f"{plans}/attendre-{shape}.mp4")
clips = [Video(f"{plans}/mains-{shape}.mp4"), growing, Sped(drying, 1.4), Video(f"{plans}/affiner-{shape}.mp4")]
u, v = np.meshgrid(np.linspace(0, 1, W, dtype=np.float32), np.linspace(0, 1, H, dtype=np.float32))
rng = np.random.default_rng(1)


def melt(a, b, p):
    """Fondu de matière : les lumières du plan suivant percent d'abord, portées par une diagonale, puis les ombres suivent."""
    p = p * p * (3 - 2 * p)
    light = cv2.GaussianBlur(cv2.resize(b, (W // 8, H // 8), interpolation=cv2.INTER_AREA).mean(-1), (0, 0), 2)
    light = cv2.resize(light / (light.max() + 1e-3), (W, H))
    order = 0.55 * (1 - light) + 0.45 * (0.6 * u + 0.4 * v)
    soft = 0.45
    alpha = np.clip((p * (1 + soft) - order) / soft, 0, 1)[..., None]
    glow = 1 + 0.16 * np.sin(np.pi * p) * alpha * (1 - alpha) * 4
    return (a * (1 - alpha) + b * alpha) * glow


# Image d'attente, puis une image fixe par étape pour les écrans qui refusent le mouvement.
STILLS = {0: "", 90: "-1", 340: "-2", 585: "-3", 774: "-4"}
master = f"{plans}/boucle-{shape}.mp4"
pipe = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", str(FPS), "-i", "-", "-c:v", "libx264", "-preset", "fast", "-crf", "12", "-pix_fmt", "yuv420p", master], stdin=subprocess.PIPE)
for frame in range(4 * STEP):
    at = frame + FADE
    k, i = at // STEP, at % STEP
    # Pendant FADE images, le plan k entre sur la fin du plan précédent.
    current = clips[k % 4](i) if k < 4 else clips[0](i)
    if i < FADE:
        current = melt(clips[(k - 1) % 4](STEP + i), current, (i + 1) / (FADE + 1))
    if frame in STILLS:
        cv2.imwrite(f"{out}/{shape}{STILLS[frame]}.webp", (np.clip(current, 0, 1) * 255 + 0.5).astype(np.uint8), [cv2.IMWRITE_WEBP_QUALITY, 84])
    pipe.stdin.write((np.clip(current, 0, 1) * 255 + rng.random((H, W, 1), np.float32)).clip(0, 255).astype(np.uint8).tobytes())
pipe.stdin.close()
pipe.wait()

common = ["ffmpeg", "-v", "error", "-y", "-i", master, "-an", "-pix_fmt", "yuv420p", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709"]
rate = 1450 if shape == "paysage" else 1250  # kbit/s : 30 s tiennent sous 6 Mo
log = f"{plans}/x264-{shape}"
for run in (1, 2):
    target = ["-f", "null", "/dev/null"] if run == 1 else ["-movflags", "+faststart", f"{out}/{shape}.mp4"]
    subprocess.run([*common, "-c:v", "libx264", "-preset", "slow", "-b:v", f"{rate}k", "-maxrate", f"{rate * 2}k", "-bufsize", f"{rate * 4}k", "-pass", str(run), "-passlogfile", log, *target], check=True)
subprocess.run([*common, "-c:v", "libsvtav1", "-preset", "5", "-crf", "36", "-g", "150", "-movflags", "+faststart", f"{out}/{shape}-av1.mp4"], check=True)
