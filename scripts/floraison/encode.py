"""Convertit les images calculées en WebP, une définition par dossier : python encode.py <telephone|ecran> <source> <public/floraison>"""
import glob
import os
import sys
import numpy as np
from PIL import Image

# Ombres éclaircies, puis un grain très fin : sans lui, les dégradés bruns se coupent en bandes.
grain = np.random.default_rng(1)


def grade(image):
    x = np.asarray(image, np.float32) / 255
    x = x ** 0.86
    x = x + 0.10 * x * (1 - x) * (x - 0.25)
    x = x * 255 + grain.normal(0, 1.1, x.shape[:2])[..., None]
    return Image.fromarray(np.clip(x + 0.5, 0, 255).astype(np.uint8))


device, source, out = sys.argv[1:4]
for width in {"telephone": (720, 1080), "ecran": (1440, 2560)}[device]:
    folder = f"{out}/{device}-{width}"
    os.makedirs(folder, exist_ok=True)
    for path in sorted(glob.glob(f"{source}/v*.png")):
        image = Image.open(path).convert("RGB")
        height = round(width * (16 / 9 if device == "telephone" else 9 / 16))
        if image.width != width:
            image = image.resize((width, height), Image.LANCZOS)
        grade(image).save(f"{folder}/{int(os.path.basename(path)[1:4]):02d}.webp", quality=90, method=6)
