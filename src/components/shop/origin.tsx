import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Photo } from "@/components/photo";

/** Repère de temps, marqué d’une goutte : le même signe de la fleur à la cuisine. */
export function Step({ children, className = "" }: { children: string; className?: string }) {
  return (
    <p className={`flex items-center gap-2.5 font-medium text-brown ${className}`}>
      <svg aria-hidden viewBox="0 0 10 16" className="h-4 fill-current"><path d="M5 0c.6 4.2 4.6 6.4 4.6 11A4.7 4.7 0 0 1 5 16 4.7 4.7 0 0 1 .4 11C.4 6.4 4.4 4.2 5 0Z" /></svg>
      {children}
    </p>
  );
}

const heading = "title mt-4 text-[clamp(2.5rem,11vw,3.25rem)] md:mt-6 md:text-[clamp(3.25rem,5.2vw,5.5rem)]";
const text = "mt-4 max-w-md text-lg leading-relaxed text-white/80 md:mt-6";

/**
 * D’où vient l’essence. Rien ne se fige ici : trois cadrages, trois places différentes,
 * et le filet de la séquence qui vient toucher la première photo.
 */
export function Origin() {
  return (
    <section aria-label="De la fleur à la gousse" className="relative overflow-hidden bg-[#1e120b] pt-32 text-white [--brown:#dba87c] md:pt-56">
      {/* Le filet traverse la couture et tombe sur la première photo. */}
      <div aria-hidden className="pour-line absolute top-0 left-1/2 h-48 w-0.5 origin-top bg-linear-to-b from-transparent to-[#dba87c] md:left-[56%] md:h-80 md:w-1" />

      <div className="shell relative grid md:grid-cols-12 md:items-end">
        <Photo name="pollinisation" sizes="(min-width: 768px) 50vw, 80vw" className="reveal aspect-[4/5] w-[82%] justify-self-end object-[50%_40%] md:col-span-6 md:col-start-7 md:row-start-1 md:w-full" />
        <div className="relative mt-6 md:col-span-7 md:col-start-1 md:row-start-1 md:mt-0 md:pb-16">
          <Step>Jour 1</Step>
          <h2 className={`${heading} md:text-[clamp(4rem,7.5vw,7.5rem)]`}>Une fleur, une seule journée</h2>
          <p className={`${text} md:max-w-sm`}>Aucun insecte ne la féconde à Madagascar. Chaque matin, on passe liane par liane et on marie la fleur à la main.</p>
        </div>
      </div>

      <div className="relative mt-24 flex min-h-[85svh] items-end overflow-hidden md:mt-44 md:min-h-[min(100svh,64rem)]">
        <Photo name="gousses-vertes" sizes="100vw" className="drift absolute inset-0 size-full" />
        <div aria-hidden className="absolute inset-0 bg-linear-to-t from-[#150c07]/95 via-[#150c07]/35 to-transparent" />
        <div className="shell relative pb-10 md:flex md:items-end md:justify-between md:gap-16 md:pb-16">
          <div>
            <Step>Mois 9</Step>
            <h2 className={`${heading} md:max-w-[10ch]`}>Verte, elle ne sent encore rien</h2>
          </div>
          <p className={text}>La gousse a grandi sur la liane. On la cueille juste avant qu’elle s’ouvre. Tout le parfum reste à faire.</p>
        </div>
      </div>

      <div className="shell relative grid py-24 md:grid-cols-12 md:items-center md:py-44">
        <Photo name="recolte" sizes="(min-width: 768px) 42vw, 82vw" className="reveal aspect-[4/5] w-[82%] md:col-span-5 md:w-full" />
        <div className="relative mt-6 md:col-span-6 md:col-start-7 md:mt-0">
          <Step>Mois 12</Step>
          <h2 className={heading}>Le soleil la brunit</h2>
          <p className={text}>Un bain chaud, des nuits sous les couvertures, des matins au soleil. Elle perd son eau, prend sa couleur et s’assouplit.</p>
          <Link href="/vanille-de-madagascar" className="mt-4 inline-flex min-h-11 items-center gap-2 font-medium underline underline-offset-4">Voir toute la préparation <ArrowRight className="size-4" /></Link>
        </div>
      </div>
    </section>
  );
}
