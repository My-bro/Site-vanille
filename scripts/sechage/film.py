"""Assemble les images d'un dossier en vidéo : python film.py <dossier> <sortie.mp4> <images/s>"""
import sys, glob, subprocess, os
import numpy as np, imageio_ffmpeg
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
src, out, fps = sys.argv[1:4]; here = os.path.dirname(os.path.abspath(__file__)); files = sorted(glob.glob(src + "/*.png")); tmp = src + "-dev"; os.makedirs(tmp, exist_ok=True)
with ThreadPoolExecutor(6) as ex: list(ex.map(lambda f: subprocess.run([sys.executable, here + "/developper.py" if os.path.exists(here + "/developper.py") else here + "/dev.py", f, f"{tmp}/{os.path.basename(f)[:-4]}.jpg"], check=True), files))
subprocess.run([imageio_ffmpeg.get_ffmpeg_exe(), "-y", "-loglevel", "error", "-framerate", fps, "-i", tmp + "/%03d.jpg", "-c:v", "libx264", "-crf", "16", "-pix_fmt", "yuv420p", "-movflags", "+faststart", out], check=True)
a = [np.asarray(Image.open(f"{tmp}/{os.path.basename(f)[:-4]}.jpg").convert("RGB"), float) for f in files]
print("luminosité", [round(x.mean()) for x in a]); print("écart entre images", [round(np.abs(x - y).mean(), 1) for x, y in zip(a, a[1:])])
