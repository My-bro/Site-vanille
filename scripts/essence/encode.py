"""Encode le ralenti de l'accueil : python encode.py <ecran|telephone> <dossier des PNG> <public/essence>

60 images/s, boucle sans raccord. Deux définitions, H.264 pour tous et AV1 quand la puce le lit.
"""
import subprocess
import sys

device, source, out = sys.argv[1:4]
sizes = {"ecran": ((1920, 1080, 27, 40), (1280, 720, 29, 45)), "telephone": ((1080, 1920, 27, 40), (720, 1280, 29, 45))}[device]
run = lambda *args: subprocess.run(["ffmpeg", "-v", "error", "-y", "-framerate", "60", "-i", f"{source}/%03d.png", *args], check=True)
for w, h, crf, av1 in sizes:
    name = f"{out}/{device}-{min(w, h)}"
    # Un grain très léger évite les marches dans les dégradés sombres.
    tone = f"scale={w}:{h}:flags=lanczos,noise=alls=2:allf=t,format=yuv420p"
    meta = ["-an", "-color_primaries", "bt709", "-color_trc", "bt709", "-colorspace", "bt709", "-movflags", "+faststart"]
    run("-vf", tone, *meta, "-c:v", "libx264", "-preset", "slow", "-profile:v", "high", "-crf", str(crf), "-g", "120", "-maxrate", "4M" if min(w, h) > 800 else "1600k", "-bufsize", "4M", f"{name}.mp4")
    run("-vf", tone, *meta, "-c:v", "libsvtav1", "-preset", "5", "-crf", str(av1), "-g", "240", f"{name}-av1.mp4")
subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", f"{source}/000.png", "-c:v", "libwebp", "-quality", "86", f"{out}/{device}.webp"], check=True)
