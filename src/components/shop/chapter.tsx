import type { ReactNode } from "react";
import { Photo } from "@/components/photo";

/** Une image plein écran qui naît du brun et y retourne : d'une scène à l'autre, aucun bord ne se voit. */
export function Chapter({ photo, position = "", title, right, children }: { photo: string; position?: string; title: string; right?: boolean; children: ReactNode }) {
  return (
    <section data-scene className="relative isolate flex min-h-[max(34rem,var(--screen))] items-end overflow-hidden bg-[#1e120b] text-white">
      <Photo name={photo} sizes="(min-aspect-ratio: 1/1) 100vw, 150vh" className={`drift absolute inset-0 -z-20 size-full ${position}`} />
      <div aria-hidden className="absolute inset-x-0 top-0 -z-10 h-1/3 bg-linear-to-b from-[#1e120b] to-transparent" />
      <div aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-3/4 bg-linear-to-t from-[#1e120b] from-30% via-[#1e120b]/70 via-55% to-transparent md:h-2/3 md:from-0% md:via-50%" />
      <div className={`shell pb-12 md:flex md:items-end md:justify-between md:gap-16 md:pb-20 ${right ? "md:flex-row-reverse" : ""}`}>
        <h2 className={`title text-[clamp(2.5rem,11vw,3.25rem)] md:max-w-[11ch] md:text-[clamp(4rem,7vw,7.5rem)] md:leading-[0.92] ${right ? "md:text-right" : ""}`}>{title}</h2>
        <p className="mt-4 max-w-md text-lg leading-relaxed text-white/85 md:mt-0 md:pb-3">{children}</p>
      </div>
    </section>
  );
}
