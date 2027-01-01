"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { scroller } from "@/lib/scroll";
import { cn } from "@/lib/utils";

const WIDE = "(min-aspect-ratio: 1/1)";

/** Ce que l'appareil peut porter : rien en économie de données, la petite version s'il a peu de mémoire ou un réseau faible. */
function budget(): "aucun" | "petit" | "grand" {
  const { connection, deviceMemory } = navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string }; deviceMemory?: number };
  if (connection?.saveData || /2g/.test(connection?.effectiveType ?? "")) return "aucun";
  return connection?.effectiveType === "3g" || (deviceMemory ?? 8) <= 4 ? "petit" : "grand";
}

/** La puce décode-t-elle l'AV1 sans effort ? Sinon, H.264, que tout le monde lit. */
async function smoothAv1(width: number, height: number, framerate: number) {
  try {
    const info = await navigator.mediaCapabilities.decodingInfo({ type: "file", video: { contentType: 'video/mp4; codecs="av01.0.09M.08"', width, height, bitrate: 3_000_000, framerate } });
    return info.supported && info.smooth && info.powerEfficient;
  } catch {
    return false;
  }
}

/**
 * Un film en boucle, plein cadre, décodé par la puce de l'appareil : le défilement n'attend jamais après lui.
 * Fichiers attendus dans public/<dossier> : {ecran,telephone}.webp, {ecran,telephone}-{1080,720}[-av1].mp4.
 * L'image d'attente est la première image du film, il démarre donc sans saut. Loin de l'écran, il rend sa mémoire.
 */
export function Film({ folder, version, framerate = 60, alt, priority, className, imageClassName }: { folder: string; version: number; framerate?: number; alt: string; priority?: boolean; className?: string; imageClassName?: string }) {
  const frame = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const stopped = useRef(false);
  const [near, setNear] = useState(false);
  const [source, setSource] = useState<string | null>(null);
  const [shown, setShown] = useState(false);
  const [playing, setPlaying] = useState(false);
  const url = (file: string) => `/${folder}/${file}?v=${version}`;

  useEffect(() => {
    const node = frame.current;
    if (!node || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const sight = new IntersectionObserver(([entry]) => setNear(entry.isIntersecting), { root: scroller(), rootMargin: "120% 0px" });
    sight.observe(node);
    return () => sight.disconnect();
  }, []);

  // Le fichier arrive en entier avant la lecture : aucune coupure en route, et Safari n'a pas besoin de requêtes partielles.
  useEffect(() => {
    if (!near) return;
    const wide = matchMedia(WIDE);
    let abort = new AbortController(), address = "", turn = 0;
    const load = async () => {
      const size = budget(), mine = ++turn;
      abort.abort(); abort = new AbortController();
      if (size === "aucun") return;
      const { signal } = abort, device = wide.matches ? "ecran" : "telephone";
      const pixels = Math.min(innerWidth, innerHeight) * Math.min(devicePixelRatio || 1, 3);
      const height = size === "petit" || pixels <= 800 ? 720 : 1080;
      const modern = await smoothAv1(wide.matches ? (height * 16) / 9 : height, wide.matches ? height : (height * 16) / 9, framerate);
      try {
        const response = await fetch(`/${folder}/${device}-${height}${modern ? "-av1" : ""}.mp4?v=${version}`, { signal, priority: "low" } as RequestInit);
        if (!response.ok) return;
        const file = await response.blob();
        if (signal.aborted || mine !== turn) return;
        const old = address;
        address = URL.createObjectURL(file);
        setShown(false); setSource(address);
        if (old) URL.revokeObjectURL(old);
      } catch {
        // Réseau coupé : l'image fixe suffit.
      }
    };
    // Après le reste de la page : le film ne retarde ni le texte ni les boutons.
    const start = () => void load();
    const waiting = document.readyState !== "complete";
    if (waiting) addEventListener("load", start, { once: true }); else start();
    wide.addEventListener("change", start);
    return () => {
      turn++;
      abort.abort();
      removeEventListener("load", start);
      wide.removeEventListener("change", start);
      if (address) URL.revokeObjectURL(address);
      setSource(null); setShown(false); setPlaying(false);
    };
  }, [near, folder, version, framerate]);

  useEffect(() => {
    const film = video.current, node = frame.current;
    if (!source || !film || !node) return;
    let visible = false;
    const play = () => { if (visible && !stopped.current && film.paused) film.play().catch(() => {}); };
    const sight = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) play(); else film.pause(); });
    sight.observe(node);
    // Mode économie d'énergie : iOS refuse le départ automatique, le premier toucher suffit.
    addEventListener("touchend", play, { passive: true });
    return () => { sight.disconnect(); removeEventListener("touchend", play); };
  }, [source]);

  const toggle = () => {
    const film = video.current;
    if (!film) return;
    stopped.current = !film.paused;
    if (film.paused) film.play().catch(() => {}); else film.pause();
  };

  return (
    <div ref={frame} data-film={shown ? "joue" : "attend"} className={cn("overflow-hidden", className)}>
      <picture className="contents [&>source]:hidden">
        <source media={WIDE} srcSet={url("ecran.webp")} />
        <img suppressHydrationWarning src={url("telephone.webp")} alt={alt} {...(priority ? { fetchPriority: "high" as const } : { loading: "lazy" as const })} decoding="async" className={cn("absolute inset-0 size-full object-cover", imageClassName)} />
      </picture>
      {source && (
        <video key={source} ref={video} src={source} muted loop playsInline disableRemotePlayback preload="auto" aria-hidden onPlaying={() => { setShown(true); setPlaying(true); }} onPause={() => setPlaying(false)} className={cn("absolute inset-0 size-full object-cover transition-opacity duration-500", shown ? "opacity-100" : "opacity-0", imageClassName)} />
      )}
      {shown && (
        <button type="button" onClick={toggle} aria-label={playing ? "Mettre le film en pause" : "Lire le film"} className="absolute top-2 right-2 z-10 grid size-11 place-items-center rounded-full text-white/70 transition-colors hover:text-white focus-visible:outline-white md:top-auto md:right-6 md:bottom-6">
          {playing ? <Pause className="size-4.5" strokeWidth={1.5} /> : <Play className="size-4.5" strokeWidth={1.5} />}
        </button>
      )}
    </div>
  );
}
