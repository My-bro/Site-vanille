"""Encode le ralenti de l'accueil : python encode.py <ecran|telephone> <dossier des PNG> <public/essence>

60 images/s, boucle sans raccord. Deux définitions, H.264 pour tous et AV1 quand la puce le lit.
"""
import subprocess
import sys

device, source, out = sys.argv[1:4]
sizes = {"ecran": ((1920, 1080, 22, 31), (1280, 720, 23, 37)), "telephone": ((1080, 1920, 22, 31), (720, 1280, 23, 37))}[device]
run = lambda *args: subprocess.run(["ffmpeg", "-v", "error", "-y", "-framerate", "60", "-i", f"{source}/%03d.png", *args], check=True)
for w, h, crf, av1 in sizes:
    name = f"{out}/{device}-{min(w, h)}"
    meta = ["-an", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-movflags", "+faststart"]
    fit = f"scale={w}:{h}:flags=lanczos"
    # H.264 découpe les dégradés sombres en blocs. Un grain immobile les efface : l'image clé, soignée, le porte,
    # et les suivantes le recopient presque sans rien peser. Une seule image clé : une autre en cours de film ferait sauter le grain.
    x264 = "chroma-qp-offset=-6:deadzone-inter=21:deadzone-intra=4:ipratio=5:scenecut=0"
    run("-vf", f"{fit},noise=alls=3,format=yuv420p", *meta, "-c:v", "libx264", "-preset", "slow", "-profile:v", "high", "-crf", str(crf), "-g", "560", "-maxrate", "6M", "-bufsize", "12M", "-aq-mode", "3", "-aq-strength", "1.2", "-x264-params", x264, f"{name}.mp4")
    # AV1 sur 10 bits : les dégradés restent lisses sans grain (codecs="av01.0.09M.10").
    run("-vf", f"{fit},format=yuv420p10le", *meta, "-c:v", "libsvtav1", "-preset", "5", "-crf", str(av1), "-g", "560", f"{name}-av1.mp4")
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", f"{source}/000.png", "-c:v", "libwebp", "-quality", "86", f"{out}/{device}.webp"], check=True)
