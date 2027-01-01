"use client";

import { useId, useState } from "react";
import { Photo } from "@/components/photo";
import { cn } from "@/lib/utils";

export type Life = { photo: string; title: string; text: string; format: string };

/**
 * Trois usages, un seul ouvert : le panneau choisi prend la place des deux autres.
 * La souris doit bouger pour ouvrir : un panneau qui glisse sous un curseur immobile ne compte pas.
 */
export function Lives({ items }: { items: Life[] }) {
  const [open, setOpen] = useState(0);
  const id = useId();
  return (
    <div data-scene className="flex flex-col max-md:h-[max(40rem,var(--screen))] md:h-[clamp(34rem,78svh,48rem)] md:flex-row md:gap-2">
      {items.map(({ photo, title, text, format }, index) => {
        const active = index === open;
        return (
          <article key={title} className={cn("relative isolate min-w-0 overflow-hidden transition-[flex-grow,height] duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] md:h-full max-md:basis-22 md:basis-0", active ? "max-md:min-h-0 max-md:grow md:grow-[5]" : "max-md:h-22 max-md:shrink-0 md:grow")}>
            <Photo name={photo} sizes="(min-width: 768px) 72vw, 100vw" className="absolute inset-0 -z-20 size-full" />
            <div aria-hidden className={cn("absolute inset-0 -z-10 bg-[#150c07] transition-opacity duration-700", active ? "opacity-10" : "opacity-60")} />
            <div aria-hidden className="absolute inset-x-0 top-0 -z-10 h-12 bg-linear-to-b from-[#1e120b] to-transparent md:hidden" />
            <div aria-hidden className="absolute inset-x-0 bottom-0 -z-10 h-12 bg-linear-to-t from-[#1e120b] to-transparent md:hidden" />
            <h3>
              <button type="button" aria-expanded={active} aria-controls={`${id}-${index}`} onClick={() => setOpen(index)} onPointerMove={(event) => event.pointerType === "mouse" && (event.movementX || event.movementY) && matchMedia("(min-width: 768px)").matches && setOpen(index)} className="absolute inset-0 flex items-center px-5 text-left text-white outline-offset-[-6px] focus-visible:outline-white md:items-end md:p-5">
                <span className={cn("title text-3xl transition-opacity duration-300 lg:text-4xl", active && "opacity-0")}>{title}</span>
              </button>
            </h3>
            <div id={`${id}-${index}`} inert={!active} className={cn("pointer-events-none absolute inset-x-0 bottom-0 p-5 text-white transition-opacity max-md:bg-linear-to-t max-md:from-[#1e120b] max-md:via-[#1e120b]/75 max-md:to-transparent max-md:pt-24 md:border md:border-white/15 md:bg-[#1e120b]/70 md:backdrop-blur-xl md:right-auto md:bottom-5 md:left-5 md:w-[min(26rem,52vw)] md:p-7", active ? "opacity-100 delay-300 duration-500" : "opacity-0 duration-150")}>
              <p aria-hidden className="title text-4xl md:text-5xl">{title}</p>
              <p className="mt-3 leading-relaxed text-white/85 md:text-lg">{text}</p>
              <p className="mt-3 font-medium">{format}</p>
            </div>
          </article>
        );
      })}
    </div>
  );
}
