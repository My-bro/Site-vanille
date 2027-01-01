"use client";

import { useEffect, useRef } from "react";
import { Photo } from "@/components/photo";

/** À passer à true quand les 80 images de public/floraison sont livrées. */
const READY = false;
const FRAMES = 80;
/** Images décodées gardées de part et d'autre de l'image affichée. */
const WINDOW = 7;
const SETS = {
  telephone: { width: 1080, height: 1920, sizes: [720, 1080] },
  ecran: { width: 2560, height: 1440, sizes: [1440, 2560] },
} as const;
const WIDE = "(min-aspect-ratio: 1/1)";

const url = (set: keyof typeof SETS, size: number, frame: number) => `/floraison/${set}-${size}/${String(frame).padStart(2, "0")}.webp`;

/** Une image sur 8 d'abord, puis le reste : la fleur avance tout de suite, même sur un réseau lent. */
function loadingOrder() {
  const order = new Set<number>();
  for (const step of [8, 4, 2, 1]) for (let frame = 0; frame < FRAMES; frame += step) order.add(frame);
  return [...order];
}

/** La liane pousse et fleurit pendant que le bloc traverse l'écran. Le défilement n'est jamais retenu. */
function Bloom() {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const surface = canvas.current, context = surface?.getContext("2d", { alpha: false });
    if (!surface || !context || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const blobs = new Map<number, Blob>();
    const bitmaps = new Map<number, ImageBitmap | null>();
    let set: keyof typeof SETS = "ecran", size = 0, generation = 0, abort = new AbortController();
    let position = 0, drawn = -1, raf = 0, near = false, visible = false, ended = false;

    /** 0 quand le bloc entre par le bas, 1 un peu avant sa sortie : la fleur est ouverte quand il est au centre. */
    const target = () => {
      const { top, height } = surface.getBoundingClientRect();
      const crossed = (innerHeight - top) / (innerHeight + height);
      return Math.min(1, Math.max(0, (crossed - 0.12) / 0.66));
    };
    const nearest = (frames: Iterable<number>, frame: number) => {
      let best = -1;
      for (const index of frames) if (best < 0 || Math.abs(index - frame) < Math.abs(best - frame)) best = index;
      return best;
    };
    const decode = (frame: number) => {
      const blob = blobs.get(frame);
      if (!blob || bitmaps.has(frame)) return;
      const mine = generation;
      bitmaps.set(frame, null);
      createImageBitmap(blob).then((bitmap) => {
        if (mine !== generation || ended) return bitmap.close();
        bitmaps.set(frame, bitmap);
        wake();
      }, () => bitmaps.delete(frame));
    };
    const load = () => {
      const { signal } = abort, queue = loadingOrder();
      const worker = async () => {
        for (let frame = queue.shift(); frame !== undefined; frame = queue.shift()) {
          try {
            const response = await fetch(url(set, size, frame), { signal, priority: "low" } as RequestInit);
            if (response.ok && !signal.aborted) blobs.set(frame, await response.blob());
          } catch {
            if (signal.aborted) return;
          }
          wake();
        }
      };
      for (let index = 0; index < 6; index++) worker();
    };
    const fit = () => {
      const ratio = Math.min(devicePixelRatio || 1, 3);
      const width = Math.round(surface.offsetWidth * ratio), height = Math.round(surface.offsetHeight * ratio);
      if (surface.width !== width || surface.height !== height) { surface.width = width; surface.height = height; drawn = -1; }
      if (near) {
        const nextSet = matchMedia(WIDE).matches ? "ecran" : "telephone", source = SETS[nextSet];
        const needed = source.width * Math.max(width / source.width, height / source.height);
        const nextSize = needed > source.sizes[0] * 1.15 ? source.sizes[1] : source.sizes[0];
        if (nextSet !== set || nextSize > size) {
          abort.abort(); abort = new AbortController(); generation++;
          bitmaps.forEach((bitmap) => bitmap?.close()); bitmaps.clear(); blobs.clear();
          set = nextSet; size = nextSize; drawn = -1;
          load();
        }
      }
      wake();
    };
    const tick = () => {
      raf = 0;
      const goal = target();
      position += (goal - position) * 0.22;
      if (Math.abs(goal - position) < 0.0008) position = goal;
      const frame = Math.round(position * (FRAMES - 1));

      const best = nearest([...bitmaps].filter(([, bitmap]) => bitmap).map(([index]) => index), frame);
      const bitmap = bitmaps.get(best);
      if (bitmap && best !== drawn) {
        const scale = Math.max(surface.width / bitmap.width, surface.height / bitmap.height);
        const width = bitmap.width * scale, height = bitmap.height * scale;
        context.imageSmoothingQuality = "high";
        context.drawImage(bitmap, (surface.width - width) / 2, (surface.height - height) / 2, width, height);
        surface.style.opacity = "1";
        drawn = best;
      }
      for (const index of [...bitmaps.keys()]) if (Math.abs(index - frame) > WINDOW + 2 && index !== drawn) { bitmaps.get(index)?.close(); bitmaps.delete(index); }
      for (let offset = 0; offset <= WINDOW; offset++) { decode(frame + offset); decode(frame - offset); }
      if (!blobs.has(frame) && blobs.size) {
        const fallback = nearest(blobs.keys(), frame);
        if (best < 0 || Math.abs(fallback - frame) < Math.abs(best - frame)) decode(fallback);
      }
      if (visible && position !== goal) wake();
    };
    const wake = () => { if (!raf && !ended) raf = requestAnimationFrame(tick); };
    const scroll = () => { if (visible) wake(); };

    // Le chargement attend que le bloc approche : il est loin sous le premier écran.
    const approach = new IntersectionObserver(([entry]) => { if (entry.isIntersecting && !near) { near = true; fit(); } }, { rootMargin: "150% 0px" });
    const sight = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; if (visible) wake(); });
    const resize = new ResizeObserver(fit);
    approach.observe(surface);
    sight.observe(surface);
    resize.observe(surface);
    addEventListener("scroll", scroll, { passive: true });
    return () => {
      ended = true;
      abort.abort();
      cancelAnimationFrame(raf);
      approach.disconnect();
      sight.disconnect();
      resize.disconnect();
      removeEventListener("scroll", scroll);
      bitmaps.forEach((bitmap) => bitmap?.close());
    };
  }, []);

  return (
    <>
      <picture className="contents [&>source]:hidden">
        <source media={WIDE} srcSet={`${url("ecran", 1440, FRAMES - 1)} 1440w, ${url("ecran", 2560, FRAMES - 1)} 2560w`} sizes="100vw" />
        <img suppressHydrationWarning src={url("telephone", 720, FRAMES - 1)} srcSet={`${url("telephone", 720, FRAMES - 1)} 720w, ${url("telephone", 1080, FRAMES - 1)} 1080w`} sizes="100vw" loading="lazy" alt="Une liane de vanille pousse, puis sa fleur jaune pâle s’ouvre" className="absolute inset-0 size-full object-cover" />
      </picture>
      <canvas ref={canvas} aria-hidden className="absolute inset-0 size-full opacity-0 transition-opacity duration-500" />
    </>
  );
}

/** Le titre commence sur la page et se termine sur l'image : sa deuxième ligne est posée sur la fleur. */
export function Orchid() {
  const line = "block whitespace-nowrap text-[15.2vw] md:text-[clamp(7rem,15.2vw,16rem)]";
  return (
    <section aria-labelledby="orchidee" className="pt-16 md:pt-28">
      <h2 id="orchidee" className="title relative z-10 px-5 leading-[0.95] tracking-[-0.045em] md:px-[3vw]">
        <span className={line}>D’abord,</span> <span className={`${line} pt-3 text-right text-white md:pt-6`}>une orchidée</span>
      </h2>
      <div className="relative -mt-[16.8vw] flex h-[min(165vw,100svh)] min-h-[36rem] items-end overflow-hidden bg-[#1e120b] text-white md:-mt-[clamp(7.9rem,16.6vw,17rem)] md:h-[max(100svh,62vw)]">
        {READY ? <Bloom /> : <Photo name="pollinisation" sizes="(min-aspect-ratio: 1/1) 100vw, 150vh" className="drift absolute inset-0 size-full object-[47%_30%]" />}
        <div aria-hidden className="absolute inset-x-0 top-0 h-1/2 bg-linear-to-b from-[#1e120b]/75 to-transparent" />
        <div aria-hidden className="absolute inset-x-0 bottom-0 h-2/3 bg-linear-to-t from-[#1e120b]/95 via-[#1e120b]/55 to-transparent" />
        <p className="relative px-5 pb-10 text-lg leading-relaxed md:max-w-xl md:px-[3vw] md:pb-16 md:text-xl md:leading-relaxed">Vanilla planifolia est une liane. Elle grimpe à l’ombre des arbres et fleurit deux à trois mois par an. Chaque fleur s’ouvre un jour, puis tombe si personne ne l’a fécondée. Pendant la floraison, on passe donc tous les matins, sur toutes les lianes.</p>
      </div>
    </section>
  );
}
