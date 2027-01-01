"use client";

import { useState } from "react";
import { X, ZoomIn } from "lucide-react";
import { Photo } from "@/components/photo";
import { Dialog, DialogClose, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

/** Agrandissement plein écran : un appui grossit jusqu’à la définition d’origine, le doigt déplace. */
function Zoom({ photo, name, children }: { photo: string; name: string; children: React.ReactNode }) {
  const [close, setClose] = useState(false);
  return (
    <Dialog onOpenChange={() => setClose(false)}>
      <DialogTrigger className="group/zoom relative block size-full cursor-zoom-in" aria-label={`Agrandir la photo, ${name}`}>
        {children}
        <span className="absolute top-3 right-3 grid size-10 place-items-center bg-white/90 text-ink md:opacity-0 md:transition-opacity md:group-hover/zoom:opacity-100 md:group-focus-visible/zoom:opacity-100"><ZoomIn className="size-4.5" strokeWidth={1.5} /></span>
      </DialogTrigger>
      <DialogContent showCloseButton={false} aria-describedby={undefined} className="h-svh w-screen max-w-none gap-0 rounded-none border-0 bg-panel p-0 sm:max-w-none">
        <DialogTitle className="sr-only">{name}</DialogTitle>
        <div className="size-full overflow-auto overscroll-contain">
          <button type="button" onClick={() => setClose(!close)} aria-label={close ? "Revenir à la photo entière" : "Voir de plus près"} className={cn("block", close ? "w-[260vw] cursor-zoom-out md:w-[180vw]" : "size-full cursor-zoom-in")}>
            <Photo name={photo} sizes={close ? "260vw" : "100vw"} className={cn("dark:brightness-100", close ? "h-auto w-full" : "size-full bg-transparent! object-contain")} />
          </button>
        </div>
        <DialogClose className="absolute top-4 right-4 grid size-11 place-items-center bg-white text-ink" aria-label="Fermer"><X className="size-5" strokeWidth={1.5} /></DialogClose>
      </DialogContent>
    </Dialog>
  );
}

/** Téléphone : le doigt fait défiler, l’indicateur suit sur le compositeur. Grand écran : toutes les photos, d’un coup d’œil. */
export function Gallery({ photos, name }: { photos: string[]; name: string }) {
  return (
    <div className="rail-scope relative">
      <div className="rail rail-timeline [scroll-padding-inline:0] md:grid md:grid-cols-2 md:gap-2" tabIndex={0} role="region" aria-label={`Photos, ${name}`}>
        {photos.map((photo, index) => (
          <div key={photo} className={cn("w-full", (index === 0 || (photos.length % 2 === 0 && index === photos.length - 1)) && "md:col-span-2")}>
            <Zoom photo={photo} name={name}>
              <Photo name={photo} priority={index === 0} sizes="(min-width: 768px) 55vw, 100vw" className="aspect-[4/5] w-full" />
            </Zoom>
          </div>
        ))}
      </div>
      {photos.length > 1 && (
        <div className="absolute inset-x-5 bottom-4 h-0.5 overflow-hidden bg-white/45 md:hidden">
          <div className="rail-progress h-full origin-left bg-white" />
        </div>
      )}
    </div>
  );
}
