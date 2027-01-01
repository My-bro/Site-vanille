"""Double la cadence d'un film calculé à 15 images/s, par flot optique dense (aucun bloc, aucun fantôme net).

python fluide.py <entrée.mp4> <sortie.mp4> <largeur> <hauteur>
"""
import subprocess
import sys

import cv2
import numpy as np

source, target, W, H = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4])
video = cv2.VideoCapture(source)
flow = cv2.DISOpticalFlow_create(cv2.DISOPTICAL_FLOW_PRESET_MEDIUM)
X, Y = np.meshgrid(np.arange(W, dtype=np.float32), np.arange(H, dtype=np.float32))
pipe = subprocess.Popen(["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{W}x{H}", "-r", "30", "-i", "-", "-c:v", "libx264", "-preset", "fast", "-crf", "10", "-pix_fmt", "yuv420p", target], stdin=subprocess.PIPE)
grey = lambda image: cv2.createCLAHE(3).apply(cv2.cvtColor(image, cv2.COLOR_BGR2GRAY))


def middle(a, b):
    """Image à mi-chemin : chaque côté avance de la moitié du mouvement ; là où ils se contredisent, on garde le plus sûr."""
    ga, gb = grey(a), grey(b)
    ab, ba = (cv2.GaussianBlur(flow.calc(p, q, None), (0, 0), 1.5) for p, q in ((ga, gb), (gb, ga)))
    half = (ab - ba) / 4
    wa = cv2.remap(a, X - half[..., 0], Y - half[..., 1], cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    wb = cv2.remap(b, X + half[..., 0], Y + half[..., 1], cv2.INTER_CUBIC, borderMode=cv2.BORDER_REPLICATE)
    return cv2.addWeighted(wa, 0.5, wb, 0.5, 0)


last = None
while True:
    ok, image = video.read()
    if not ok:
        break
    image = cv2.resize(image, (W, H), interpolation=cv2.INTER_AREA)
    if last is not None:
        pipe.stdin.write(middle(last, image).tobytes())
    pipe.stdin.write(image.tobytes())
    last = image
pipe.stdin.write(last.tobytes())
pipe.stdin.close()
pipe.wait()
