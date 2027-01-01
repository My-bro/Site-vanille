import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Photo } from "@/components/photo";
import { Thread } from "./thread";

const chapters = [
  { step: "Jour 1", photo: "pollinisation", position: "object-[50%_40%]", surface: "bg-stage-1", title: "Une fleur, une seule journée", text: "Aucun insecte ne la féconde à Madagascar. Chaque matin, on passe liane par liane et on marie la fleur à la main." },
  { step: "Mois 9", photo: "gousses-vertes", position: "", surface: "bg-stage-2 [--brown:#7a4526] dark:[--brown:#dba87c]", title: "Verte, elle ne sent encore rien", text: "La gousse a grandi sur la liane. On la cueille juste avant qu’elle s’ouvre. Tout le parfum reste à faire." },
  { step: "Mois 12", photo: "recolte", position: "", surface: "bg-stage-3 text-stage-3-foreground [--brown:#dba87c]", title: "Le soleil la brunit", text: "Un bain chaud, des nuits sous les couvertures, des matins au soleil. Elle perd son eau, prend sa couleur et s’assouplit." },
] as const;

/**
 * Chaque étape se fige à l’écran, laisse le temps de lire, puis la suivante glisse par-dessus.
 * Le fond brunit en même temps que la gousse. La section ne crée pas de boîte : la dernière étape
 * reste figée sous la suite de la page, qui partage le même parent.
 */
export function Chapters() {
  return (
    <section aria-label="De la fleur à la gousse" className="contents">
      {chapters.map(({ step, photo, position, surface, title, text }, index) => (
        <article key={step} className={`grid grid-rows-[minmax(9rem,1fr)_auto] md:grid-cols-2 md:grid-rows-1 tall:sticky tall:top-16 tall:mb-[35svh] tall:h-[calc(100svh-8rem-env(safe-area-inset-bottom))] tall:md:h-[calc(100svh-4rem)] ${surface}`}>
          <div className="relative overflow-hidden">
            <Photo name={photo} sizes="(min-width: 768px) 50vw, 100vw" className={`absolute inset-0 size-full ${position}`} />
          </div>
          <div className="flex flex-col px-5 pt-5 pb-6 md:justify-between md:p-12 lg:p-16">
            <Thread step={step} />
            <div className="mt-5 md:mt-0">
              <h2 className="title max-w-[11ch] text-[clamp(2.5rem,12vw,3.25rem)] md:text-[clamp(3.25rem,5.6vw,6rem)]">{title}</h2>
              <p className="mt-3 max-w-md leading-normal opacity-80 md:mt-6 md:text-lg md:leading-relaxed">{text}</p>
              {index === chapters.length - 1 && (
                <Link href="/vanille-de-madagascar" className="mt-2 inline-flex md:mt-4 min-h-11 items-center gap-2 font-medium underline underline-offset-4">Voir toute la préparation <ArrowRight className="size-4" /></Link>
              )}
            </div>
          </div>
        </article>
      ))}
    </section>
  );
}
