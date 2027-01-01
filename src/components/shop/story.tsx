"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { scroller } from "@/lib/scroll";

const steps = [
  { title: "Marier la fleur", time: "Un seul jour", short: "Une pointe de bois, une fleur, un seul matin pour la féconder.", text: "Une pointe de bois soulève la fine membrane qui sépare le pollen du pistil, le pouce les rapproche. Le geste vient d’Edmond Albius, enfant esclave à La Réunion, en 1841." },
  { title: "Attendre", time: "8 à 9 mois", short: "La gousse grandit sur la liane. Verte, elle ne sent rien encore.", text: "La gousse grandit sur la liane. Verte, elle ne sent rien encore. Autrefois, chaque famille y piquait son motif avec un petit outil de bois garni de pointes." },
  { title: "Échauder, sécher", time: "2 à 3 mois", short: "Soleil le matin, ombre l’après-midi. Elle brunit et s’assouplit.", text: "Trois minutes dans une eau à 65 °C, un à deux jours au chaud sous des couvertures, puis le soleil du matin et l’ombre des claies, jour après jour. La gousse brunit et s’assouplit." },
  { title: "Affiner", time: "Plusieurs mois", short: "En malle de bois, le parfum se développe lentement.", text: "Rangées en malles de bois, les gousses finissent de développer leur parfum. On les trie ensuite une à une, au toucher et à l’œil." },
];

/** Montage de scripts/etapes : quatre plans de 7,5 s, fondus compris, et une boucle sans raccord. */
const STEP = 7.5;
const LOOP = STEP * steps.length;
/** Le texte change au milieu du fondu, qui se termine à la fin de chaque plan. */
const EARLY = 0.45;
/** En allant à une étape, on arrive juste après le fondu. */
const startOf = (index: number) => (index ? index * STEP + 0.02 : 0);

/** À augmenter à chaque nouveau montage. */
const VERSION = 4;
const WIDE = "(min-width: 768px)";
const shapeNow = () => (matchMedia(WIDE).matches ? "paysage" : "portrait");

export function Story() {
  const stage = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const bars = useRef<(HTMLSpanElement | null)[]>([]);
  const stopped = useRef(false);
  const [shape, setShape] = useState<"paysage" | "portrait" | null>(null);
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(false);
  /** Mouvement réduit : pas de vidéo, une image fixe par étape. */
  const [still, setStill] = useState(false);
  /** Film chargé en entier avant lecture : Safari n'a besoin d'aucune requête partielle, et rien ne se fige en route. */
  const [source, setSource] = useState<{ shape: string; url: string } | null>(null);
  const [shown, setShown] = useState(false);

  // La vidéo n'est demandée qu'à l'approche, dans le format de l'écran.
  useEffect(() => {
    const node = stage.current;
    if (!node) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)"), wide = matchMedia(WIDE);
    let near = false;
    const choose = () => {
      setStill(reduced.matches);
      if (near) setShape(shapeNow());
    };
    const approach = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { near = true; choose(); approach.disconnect(); } }, { root: scroller(), rootMargin: "100% 0px" });
    approach.observe(node);
    reduced.addEventListener("change", choose);
    wide.addEventListener("change", choose);
    const first = requestAnimationFrame(choose);
    return () => {
      cancelAnimationFrame(first);
      approach.disconnect();
      reduced.removeEventListener("change", choose);
      wide.removeEventListener("change", choose);
    };
  }, []);

  useEffect(() => {
    if (!shape || still) return;
    const abort = new AbortController();
    let url = "";
    const modern = document.createElement("video").canPlayType('video/mp4; codecs="av01.0.09M.08"') === "probably";
    (async () => {
      for (const file of modern ? [`${shape}-av1`, shape] : [shape]) {
        const response = await fetch(`/etapes/${file}.mp4?v=${VERSION}`, { signal: abort.signal });
        if (!response.ok) continue;
        url = URL.createObjectURL(await response.blob());
        if (abort.signal.aborted) return URL.revokeObjectURL(url);
        return setSource({ shape, url });
      }
    })().catch(() => {});
    return () => { abort.abort(); if (url) URL.revokeObjectURL(url); setSource(null); setShown(false); };
  }, [shape, still]);

  useEffect(() => {
    const node = stage.current, film = video.current;
    if (!node || !film || !source) return;
    let raf = 0;
    const tick = () => {
      const time = film.currentTime % LOOP;
      const index = Math.floor((time + EARLY) / STEP) % steps.length;
      setActive(index);
      const inside = (time + EARLY - index * STEP + LOOP) % LOOP;
      bars.current.forEach((bar, i) => { if (bar) bar.style.transform = `scaleX(${i === index ? Math.min(1, inside / STEP) : i < index ? 1 : 0})`; });
      raf = film.paused ? 0 : requestAnimationFrame(tick);
    };
    const onPlay = () => { setPlaying(true); setShown(true); if (!raf) raf = requestAnimationFrame(tick); };
    const onPause = () => setPlaying(false);
    const onSeek = () => { if (!raf) raf = requestAnimationFrame(tick); };
    film.addEventListener("play", onPlay);
    film.addEventListener("pause", onPause);
    film.addEventListener("seeked", onSeek);
    const sight = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) film.pause();
      else if (!stopped.current) film.play().catch(() => {});
    }, { threshold: 0.25 });
    sight.observe(node);
    return () => {
      cancelAnimationFrame(raf);
      sight.disconnect();
      film.removeEventListener("play", onPlay);
      film.removeEventListener("pause", onPause);
      film.removeEventListener("seeked", onSeek);
    };
  }, [source]);

  const go = (index: number) => {
    setActive(index);
    const film = video.current;
    if (still || !film) return;
    film.currentTime = startOf(index);
    if (!stopped.current) film.play().catch(() => {});
  };
  const toggle = () => {
    const film = video.current;
    if (!film) return;
    stopped.current = !film.paused;
    if (film.paused) film.play().catch(() => {});
    else film.pause();
  };

  const step = steps[active];
  const poster = (format: string) => `/etapes/${format}${still || (!shown && active) ? `-${active + 1}` : ""}.webp?v=${VERSION}`;
  return (
    <section data-scene className="relative bg-[#1e120b] text-white">
      <h2 className="title shell z-10 text-[2.75rem] absolute inset-x-0 top-20 md:top-28 md:text-7xl">Plus d’un an pour une gousse</h2>
      <div ref={stage} className="relative isolate flex min-h-[max(34rem,var(--screen))] flex-col justify-end overflow-hidden md:min-h-[max(38rem,min(var(--screen),62vw))]">
        <picture className="contents [&>source]:hidden">
          <source media={WIDE} srcSet={poster("paysage")} />
          <img suppressHydrationWarning src={poster("portrait")} alt="" loading="lazy" decoding="async" className="absolute inset-0 -z-20 size-full object-cover" />
        </picture>
        {source && <video key={source.url} ref={video} src={source.url} muted loop playsInline preload="auto" aria-label="Les étapes, de la fleur mariée à la main aux gousses affinées" className={`absolute inset-0 -z-20 size-full object-cover transition-opacity duration-700 ${shown ? "opacity-100" : "opacity-0"}`} />}
        <div aria-hidden className="absolute inset-x-0 top-0 -z-10 h-72 bg-linear-to-b from-[#1e120b] to-transparent md:h-96" />
        <div aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-64 bg-linear-to-t from-[#1e120b] to-transparent" />

        {/* Téléphone : rien que l'image et le texte. Grand écran : un verre fumé léger, sans bord. */}
        <div className="relative">
          <div aria-hidden className="absolute inset-x-0 -top-24 bottom-0 -z-10 bg-linear-to-t from-[#1e120b]/75 to-[#1e120b]/25 md:backdrop-blur-[5px] [mask-image:linear-gradient(to_top,black_62%,transparent)] md:-top-32" />
          <div className="shell pt-5 pb-4 md:grid md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:items-start md:gap-16 md:pt-9 md:pb-6">
            {/* Les quatre textes occupent la même case : le panneau garde sa hauteur d'une étape à l'autre. */}
            <div className="grid md:contents">
              {steps.map((item, index) => (
                <div key={item.title} aria-hidden={index !== active} className="col-start-1 row-start-1 md:contents">
                  <div className={`transition-[opacity,translate] duration-500 md:col-start-1 md:row-start-1 ${index === active ? "opacity-100" : "pointer-events-none invisible translate-y-2 opacity-0"}`}>
                    <h3 className="title text-4xl md:text-6xl">{item.title}</h3>
                    <p className="mt-2 font-medium text-[#e6c3a0] md:mt-3 md:text-lg">{item.time}</p>
                  </div>
                  <p className={`mt-3 text-white md:leading-relaxed transition-[opacity,translate] duration-500 md:col-start-2 md:row-start-1 md:mt-1 md:text-lg ${index === active ? "opacity-100" : "pointer-events-none invisible translate-y-2 opacity-0"}`}><span className="md:hidden">{item.short}</span><span className="max-md:hidden">{item.text}</span></p>
                </div>
              ))}
            </div>
          </div>
          <div className="shell flex items-end gap-3 pb-4 md:gap-6 md:pb-7">
            <ol className="grid flex-1 grid-cols-4 gap-2 md:gap-6">
              {steps.map((item, index) => (
                <li key={item.title}>
                  <button type="button" onClick={() => go(index)} aria-label={`Étape ${index + 1} : ${item.title}`} aria-current={index === active ? "step" : undefined} className={`flex min-h-11 w-full flex-col justify-end gap-2.5 pb-2 text-left font-medium transition-colors focus-visible:outline-white ${index === active ? "text-white" : "text-white/75 hover:text-white"}`}>
                    <span className="max-md:hidden">{item.title}</span>
                    <span className="block h-0.5 w-full overflow-hidden rounded-full bg-white/30">
                      <span ref={(node) => { bars.current[index] = node; }} style={{ transform: `scaleX(${still && index <= active ? 1 : 0})` }} className="block h-full origin-left bg-white" />
                    </span>
                  </button>
                </li>
              ))}
            </ol>
            {!still && (
              <button type="button" onClick={toggle} aria-label={playing ? "Mettre la vidéo en pause" : "Lire la vidéo"} className="-mr-2 grid size-11 shrink-0 place-items-center rounded-full transition-colors hover:bg-white/10 focus-visible:outline-white">
                {playing ? <Pause className="size-5" strokeWidth={1.5} /> : <Play className="size-5" strokeWidth={1.5} />}
              </button>
            )}
          </div>
        </div>
        <p className="sr-only" aria-live="off">{`Étape ${active + 1} sur ${steps.length} : ${step.title}`}</p>
      </div>
    </section>
  );
}
