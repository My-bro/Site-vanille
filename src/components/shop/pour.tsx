"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** Séquence calculée par scripts/essence : un dossier par orientation, deux définitions chacun. `focus` : partie gardée au recadrage. `intro` : images jouées seules à l’arrivée, avant que la goutte touche le titre ou le bas de l’écran. */
const FRAMES = 80;
/** Durée de l'arrivée : l'essence descend seule dans la fente et gonfle, le premier cran de défilement la fait tomber. */
const INTRO_MS = 2400;
/** Images décodées gardées autour de l'image affichée. Au-delà, la mémoire d'un téléphone souffre. */
const WINDOW = { 720: 7, 1080: 7, 1440: 7, 2560: 4 };
const SETS = {
  telephone: { width: 1080, height: 1920, sizes: [720, 1080], focus: [0.5, 1], intro: 17 },
  ecran: { width: 2560, height: 1440, sizes: [1440, 2560], focus: [0.64, 1], intro: 19 },
} as const;
const WIDE = "(min-aspect-ratio: 1/1)";

/** À augmenter quand les images sont recalculées : les navigateurs les gardent une semaine. */
const VERSION = 2;
const url = (set: keyof typeof SETS, size: number, frame: number) => `/essence/${set}-${size}/${String(frame).padStart(2, "0")}.webp?v=${VERSION}`;

/** Charge d'abord une image sur 8, puis comble : le geste répond tout de suite, même sur un réseau lent. */
function loadingOrder() {
  const order: number[] = [];
  for (const step of [8, 4, 2, 1]) for (let i = 0; i < FRAMES; i += step) if (!order.includes(i)) order.push(i);
  return order;
}

type Beat = { from: number; to: number; className?: string; content: ReactNode };

/**
 * L'essence coule au rythme du doigt : chaque cran de défilement fait avancer l'image, sans temps mort.
 * `beats` : textes affichés entre deux moments de la descente, de 0 (en haut) à 1 (nappe formée).
 */
export function Pour({ beats }: { beats: Beat[] }) {
  const track = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const texts = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    const section = track.current, surface = canvas.current;
    const context = surface?.getContext("2d", { alpha: false });
    if (!section || !surface || !context) return;
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const blobs = new Map<number, Blob>();
    const bitmaps = new Map<number, ImageBitmap | null>();
    const order = loadingOrder();
    let set: keyof typeof SETS = "ecran", size: keyof typeof WINDOW | 0 = 0, generation = 0, complete = false;
    /** L'image peinte en ce moment : gardée pour la repeindre si la fenêtre change de taille. */
    let shown: { bitmap: ImageBitmap; focus: readonly [number, number] } | null = null;
    let abort = new AbortController();
    let started = 0, position = 0, drawn = -1, raf = 0, visible = true, ended = false;

    const room = () => section.offsetHeight - surface.offsetHeight;
    const target = () => {
      const travel = room();
      if (travel <= 0) return 0;
      const top = section.getBoundingClientRect().top - parseFloat(getComputedStyle(surface.parentElement!).top || "0");
      return Math.min(1, Math.max(0, -top / travel));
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

    /** Sans défilement à suivre (écran couché trop bas), seules les images de l'arrivée servent. */
    const load = async () => {
      abort.abort(); abort = new AbortController();
      complete = room() > 0;
      const signal = abort.signal, queue = order.filter((frame) => !blobs.has(frame) && (complete || frame <= SETS[set].intro));
      const worker = async () => {
        for (let frame = queue.shift(); frame !== undefined; frame = queue.shift()) {
          try {
            const response = await fetch(url(set, size, frame), { signal, priority: frame < SETS[set].intro ? "high" : "low" } as RequestInit);
            if (response.ok) blobs.set(frame, await response.blob());
          } catch {
            if (signal.aborted) return;
          }
          wake();
        }
      };
      await Promise.all(Array.from({ length: 6 }, worker));
    };

    const fit = () => {
      const ratio = Math.min(devicePixelRatio || 1, 3);
      const width = Math.round(surface.offsetWidth * ratio), height = Math.round(surface.offsetHeight * ratio);
      if (surface.width !== width || surface.height !== height) {
        surface.width = width; surface.height = height;
        if (shown) paint(shown);
      }
      const nextSet = matchMedia(WIDE).matches ? "ecran" : "telephone";
      const source = SETS[nextSet];
      const needed = source.width * Math.max(width / source.width, height / source.height);
      const nextSize = room() > 0 && needed > source.sizes[0] * 1.15 ? source.sizes[1] : source.sizes[0];
      if (nextSet !== set || nextSize > size) {
        generation++;
        bitmaps.forEach((bitmap) => { if (bitmap !== shown?.bitmap) bitmap?.close(); }); bitmaps.clear(); blobs.clear();
        set = nextSet; size = nextSize; drawn = -1;
        load();
      } else if (!complete && room() > 0) load();
      wake();
    };

    const paint = ({ bitmap, focus }: NonNullable<typeof shown>) => {
      const scale = Math.max(surface.width / bitmap.width, surface.height / bitmap.height);
      const width = bitmap.width * scale, height = bitmap.height * scale;
      context.imageSmoothingQuality = "high";
      context.drawImage(bitmap, (surface.width - width) * focus[0], (surface.height - height) * focus[1], width, height);
      surface.style.opacity = "1";
    };
    const draw = (frame: number) => {
      const bitmap = bitmaps.get(frame);
      if (!bitmap) return;
      // L'image d'une série abandonnée n'est libérée qu'une fois remplacée à l'écran.
      if (shown && ![...bitmaps.values()].includes(shown.bitmap)) shown.bitmap.close();
      shown = { bitmap, focus: SETS[set].focus };
      paint(shown);
      drawn = frame;
    };

    const tick = (now: number) => {
      raf = 0;
      const goal = target();
      // Un cran de molette saute de 100 px : on glisse vers sa cible au lieu de sauter avec lui.
      position += (goal - position) * 0.22;
      if (Math.abs(goal - position) < 0.0008) position = goal;
      if (!started && blobs.has(0)) started = now;
      const intro = started ? Math.min(1, (now - started) / INTRO_MS) * SETS[set].intro : 0;
      const frame = Math.round(intro + position * (FRAMES - 1 - intro));

      // L'image voulue, sinon la plus proche déjà prête.
      let best = -1;
      bitmaps.forEach((bitmap, index) => { if (bitmap && (best < 0 || Math.abs(index - frame) < Math.abs(best - frame))) best = index; });
      if (best >= 0 && best !== drawn) draw(best);

      // Hors de l'écran, on ne garde que l'image affichée.
      const reach = visible && size ? WINDOW[size] : -3;
      for (const index of [...bitmaps.keys()]) if (Math.abs(index - frame) > reach + 2 && index !== drawn && bitmaps.get(index)) { bitmaps.get(index)?.close(); bitmaps.delete(index); }
      for (let offset = 0; offset <= reach; offset++) { decode(frame + offset); decode(frame - offset); }
      if (visible && !blobs.has(frame)) {
        let near = -1;
        blobs.forEach((_, index) => { if (near < 0 || Math.abs(index - frame) < Math.abs(near - frame)) near = index; });
        if (near >= 0 && Math.abs(near - frame) < Math.abs(best - frame || Infinity)) decode(near);
      }

      beats.forEach(({ from, to }, index) => {
        const node = texts.current[index];
        if (!node) return;
        const fade = 0.05;
        const enter = from <= 0 ? 1 : Math.min(1, Math.max(0, (position - from) / fade));
        const leave = to >= 1 ? 1 : Math.min(1, Math.max(0, (to - position) / fade));
        const opacity = Math.min(enter, leave);
        node.style.opacity = String(opacity);
        node.style.transform = `translate3d(0, ${(1 - enter) * 24 - (1 - leave) * 24}px, 0)`;
        node.style.visibility = opacity > 0 ? "visible" : "hidden";
      });
      if (visible && (position !== goal || (started && intro < SETS[set].intro))) wake();
    };
    const wake = () => { if (!raf && !ended) raf = requestAnimationFrame(tick); };

    const resize = new ResizeObserver(fit);
    const sight = new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; wake(); });
    resize.observe(surface);
    sight.observe(section);
    addEventListener("scroll", wake, { passive: true });
    return () => {
      ended = true;
      abort.abort();
      cancelAnimationFrame(raf);
      resize.disconnect();
      sight.disconnect();
      removeEventListener("scroll", wake);
      bitmaps.forEach((bitmap) => bitmap?.close());
      shown?.bitmap.close();
    };
  }, [beats]);

  // Écran couché trop bas (téléphone, petite fenêtre) : rien ne se fige, le bloc suit la hauteur du texte et seule l'arrivée se joue.
  return (
    <section ref={track} aria-label="L’essence de vanille" className="relative h-[330svh] bg-[#1e120b] text-white motion-reduce:h-auto [@media(max-height:640px)_and_(min-aspect-ratio:1/1)]:h-auto">
      <div className="sticky top-16 h-[calc(100svh-8rem-env(safe-area-inset-bottom))] min-h-96 overflow-hidden md:h-[calc(100svh-4rem)] [@media(max-height:640px)_and_(min-aspect-ratio:1/1)]:static [@media(max-height:640px)_and_(min-aspect-ratio:1/1)]:h-auto">
        <picture className="contents [&>source]:hidden">
          <source media={`(prefers-reduced-motion: reduce) and ${WIDE}`} srcSet={url("ecran", 2560, 24)} />
          <source media="(prefers-reduced-motion: reduce)" srcSet={url("telephone", 1080, 24)} />
          <source media={WIDE} srcSet={`${url("ecran", 1440, 0)} 1440w, ${url("ecran", 2560, 0)} 2560w`} sizes="100vw" />
          <img suppressHydrationWarning src={url("telephone", 720, 0)} srcSet={`${url("telephone", 720, 0)} 720w, ${url("telephone", 1080, 0)} 1080w`} sizes="100vw" alt="Une gousse de vanille d’où coule un filet d’essence ambrée" fetchPriority="high" className="absolute inset-0 size-full object-cover object-[50%_100%] landscape:object-[64%_100%]" />
        </picture>
        <canvas ref={canvas} aria-hidden className="absolute inset-0 size-full opacity-0 transition-opacity duration-500" />
        <div aria-hidden className="absolute inset-x-0 bottom-0 h-3/5 bg-linear-to-t from-[#1e120b] via-[#1e120b]/60 to-transparent md:landscape:hidden" />
        <div aria-hidden className="absolute inset-x-0 bottom-0 hidden h-40 bg-linear-to-t from-[#1e120b] to-transparent md:landscape:block" />
        {beats.map(({ from, className, content }, index) => (
          <div key={index} className={cn("pointer-events-none absolute inset-0 flex items-end pb-16 md:landscape:items-center md:landscape:pb-0", from > 0 ? "invisible opacity-0 motion-reduce:hidden [@media(max-height:640px)_and_(min-aspect-ratio:1/1)]:hidden" : "[@media(max-height:640px)_and_(min-aspect-ratio:1/1)]:relative [@media(max-height:640px)_and_(min-aspect-ratio:1/1)]:min-h-96 [@media(max-height:640px)_and_(min-aspect-ratio:1/1)]:items-center [@media(max-height:640px)_and_(min-aspect-ratio:1/1)]:py-10", className)} ref={(node) => { texts.current[index] = node; }}>
            <div className="shell [&_a]:pointer-events-auto">{content}</div>
          </div>
        ))}
      </div>
    </section>
  );
}
