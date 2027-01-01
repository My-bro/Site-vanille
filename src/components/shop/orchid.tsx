import { Photo } from "@/components/photo";

/** La forêt s'éteint, la fleur s'allume : une seule image plein écran, sans bord visible. */
export function Orchid() {
  const line = "block whitespace-nowrap text-[15.2vw] md:text-[clamp(7rem,15.2vw,16rem)]";
  return (
    <section data-scene aria-labelledby="orchidee" className="relative isolate flex min-h-[max(38rem,var(--screen))] flex-col justify-between overflow-hidden bg-[#1e120b] text-white md:min-h-[max(var(--screen),62vw)]">
      <Photo name="pollinisation" sizes="(min-aspect-ratio: 1/1) 100vw, 150vh" className="drift absolute inset-0 -z-20 size-full object-[47%_30%]" />
      <div aria-hidden className="absolute inset-x-0 top-0 -z-10 h-1/2 bg-linear-to-b from-[#1e120b] via-[#1e120b]/45 to-transparent" />
      <div aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-2/3 bg-linear-to-t from-[#1e120b] via-[#1e120b]/60 to-transparent" />
      <h2 id="orchidee" className="title px-5 pt-20 leading-[0.95] tracking-[-0.045em] md:px-[3vw] md:pt-24">
        <span className={line}>D’abord,</span> <span className={`${line} pt-3 text-right md:pt-6`}>une orchidée</span>
      </h2>
      <p className="relative px-5 pb-10 text-lg leading-relaxed md:max-w-xl md:px-[3vw] md:pb-16 md:text-xl md:leading-relaxed">Venue du Mexique, elle arrive sur l’île au XIXe siècle. Ici, aucun insecte ne la féconde : chaque fleur est mariée à la main, le seul matin où elle s’ouvre.</p>
    </section>
  );
}
