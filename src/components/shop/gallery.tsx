"use client";

import { useRef } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Photo } from "@/components/photo";

/** Le doigt fait défiler, l’indicateur suit le défilement sur le compositeur. */
export function Gallery({ photos, name }: { photos: string[]; name: string }) {
  const rail = useRef<HTMLDivElement>(null);
  const move = (direction: number) => rail.current?.scrollBy({ left: direction * rail.current.clientWidth, behavior: "smooth" });
  return (
    <div className="rail-scope relative md:sticky md:top-20">
      <div ref={rail} className="rail rail-timeline [scroll-padding-inline:0] md:rounded-lg" tabIndex={0} role="region" aria-label={`Photos, ${name}`}>
        {photos.map((photo, index) => (
          <div key={photo} className="w-full">
            <Photo name={photo} priority={index === 0} sizes="(min-width: 768px) 55vw, 100vw" className="aspect-[4/5] w-full" />
          </div>
        ))}
      </div>
      {photos.length > 1 && (
        <>
          <div className="absolute inset-x-5 bottom-4 h-0.5 overflow-hidden rounded-full bg-white/45">
            <div className="rail-progress h-full origin-left bg-white" />
          </div>
          <div className="absolute right-4 bottom-8 hidden gap-2 md:flex">
            <button type="button" aria-label="Photo précédente" onClick={() => move(-1)} className="grid size-11 place-items-center rounded-md bg-white"><ChevronLeft className="size-5" /></button>
            <button type="button" aria-label="Photo suivante" onClick={() => move(1)} className="grid size-11 place-items-center rounded-md bg-white"><ChevronRight className="size-5" /></button>
          </div>
        </>
      )}
    </div>
  );
}
