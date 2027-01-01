"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";

const steps = [
  { title: "Marier la fleur", time: "Un seul jour", text: "Une pointe de bois soulève la fine membrane qui sépare le pollen du pistil, le pouce les rapproche. Le geste vient d’Edmond Albius, enfant esclave à La Réunion, en 1841." },
  { title: "Attendre", time: "8 à 9 mois", text: "La gousse grandit sur la liane. Verte, elle ne sent rien encore. Autrefois, chaque famille y piquait son motif avec un petit outil de bois garni de pointes." },
  { title: "Échauder, sécher", time: "2 à 3 mois", text: "Trois minutes dans une eau à 65 °C, un à deux jours au chaud sous des couvertures, puis le soleil du matin et l’ombre des claies, jour après jour. La gousse brunit et s’assouplit." },
  { title: "Affiner", time: "Plusieurs mois", text: "Rangées en malles de bois, les gousses finissent de développer leur parfum. On les trie ensuite une à une, au toucher et à l’œil." },
];

/** Montage de scripts/etapes : quatre plans de 7,5 s, fondus compris, et une boucle sans raccord. */
const STEP = 7.5;
const LOOP = STEP * steps.length;
/** Le texte change au milieu du fondu, qui se termine à la fin de chaque plan. */
const EARLY = 0.45;
/** En allant à une étape, on arrive juste après le fondu. */
const startOf = (index: number) => (index ? index * STEP + 0.02 : 0);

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
    const approach = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) { near = true; choose(); approach.disconnect(); } }, { rootMargin: "100% 0px" });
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
    const node = stage.current, film = video.current;
    if (!node || !film || !shape || still) return;
    let raf = 0;
    const tick = () => {
      const time = film.currentTime % LOOP;
      const index = Math.floor((time + EARLY) / STEP) % steps.length;
      setActive(index);
      const inside = (time + EARLY - index * STEP + LOOP) % LOOP;
      bars.current.forEach((bar, i) => { if (bar) bar.style.transform = `scaleX(${i === index ? Math.min(1, inside / STEP) : i < index ? 1 : 0})`; });
      raf = film.paused ? 0 : requestAnimationFrame(tick);
    };
    const onPlay = () => { setPlaying(true); if (!raf) raf = requestAnimationFrame(tick); };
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
  }, [shape, still]);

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
  const poster = (format: string) => `/etapes/${format}${still ? `-${active + 1}` : ""}.webp`;
  return (
    <section className="bg-[#1e120b] pt-16 text-white md:pt-28">
      <h2 className="title shell text-[2.75rem] md:text-7xl">Plus d’un an pour une gousse</h2>
      <div ref={stage} className="relative isolate mt-8 flex min-h-[min(46rem,calc(100svh-9rem))] flex-col justify-end overflow-hidden md:mt-12 md:min-h-[max(38rem,min(calc(100svh-4rem),62vw))]">
        <picture className="contents [&>source]:hidden">
          <source media={WIDE} srcSet={poster("paysage")} />
          <img src={poster("portrait")} alt="" loading="lazy" decoding="async" className="absolute inset-0 -z-20 size-full object-cover" />
        </picture>
        {shape && !still && (
          <video key={shape} ref={video} muted loop playsInline autoPlay={false} preload="auto" aria-label="Les étapes, de la fleur mariée à la main aux gousses affinées" className="absolute inset-0 -z-20 size-full object-cover">
            <source src={`/etapes/${shape}-av1.mp4`} type='video/mp4; codecs="av01.0.09M.08"' />
            <source src={`/etapes/${shape}.mp4`} type="video/mp4" />
          </video>
        )}
        <div aria-hidden className="absolute inset-x-0 top-0 -z-10 h-28 bg-linear-to-b from-[#1e120b] to-transparent md:h-40" />

        {/* Verre fumé : assez sombre pour rester lisible sur la fleur claire comme sur la claie. */}
        <div className="bg-[#1a0f09]/72 backdrop-blur-xl backdrop-saturate-150 [box-shadow:inset_0_1px_0_rgb(255_255_255/0.14)]">
          <div className="shell pt-5 pb-4 md:grid md:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] md:items-start md:gap-16 md:pt-9 md:pb-6">
            {/* Les quatre textes occupent la même case : le panneau garde sa hauteur d'une étape à l'autre. */}
            <div className="grid md:contents">
              {steps.map((item, index) => (
                <div key={item.title} aria-hidden={index !== active} className="col-start-1 row-start-1 md:contents">
                  <div className={`transition-[opacity,translate] duration-500 md:col-start-1 md:row-start-1 ${index === active ? "opacity-100" : "pointer-events-none invisible translate-y-2 opacity-0"}`}>
                    <h3 className="title text-4xl md:text-6xl">{item.title}</h3>
                    <p className="mt-2 font-medium text-[#e6c3a0] md:mt-3 md:text-lg">{item.time}</p>
                  </div>
                  <p className={`mt-3 leading-relaxed text-white/90 transition-[opacity,translate] duration-500 md:col-start-2 md:row-start-1 md:mt-1 md:text-lg ${index === active ? "opacity-100" : "pointer-events-none invisible translate-y-2 opacity-0"}`}>{item.text}</p>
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
