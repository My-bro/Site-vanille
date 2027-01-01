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

      <div className="relative">
        <div className="reveal"><Photo name="mains" sizes="(min-width: 768px) 84vw, 100vw" className="ml-auto aspect-[4/5] w-full object-[52%_50%] sm:aspect-[16/10] md:aspect-[2/1] md:w-[84%]" /></div>
        <div aria-hidden className="absolute inset-x-0 bottom-0 h-1/2 bg-linear-to-t from-[#1e120b] to-transparent" />
      </div>
      <div className="shell relative -mt-20 md:-mt-[clamp(6rem,9vw,10rem)] md:grid md:grid-cols-12 md:items-end md:gap-6">
        <div className="md:col-span-8">
          <Step>Jour 1</Step>
          <h2 className={`${heading} md:text-[clamp(4rem,8vw,8.5rem)] md:leading-[0.92]`}>On la marie à la main</h2>
        </div>
        <p className={`${text} md:col-span-4 md:pb-3`}>Chaque fleur ne s’ouvre qu’un matin, et à Madagascar aucun insecte ne la féconde. On passe donc liane par liane, fleur par fleur.</p>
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

      <div className="relative pt-24 pb-20 md:pt-44 md:pb-36">
        <div className="shell md:flex md:flex-col md:items-end md:text-right">
          <Step>Mois 12</Step>
          <h2 className={`${heading} md:text-[clamp(4rem,8vw,8.5rem)] md:leading-[0.92]`}>Brune, elle sent enfin</h2>
        </div>
        <div className="reveal"><Photo name="recolte" sizes="(min-width: 768px) 84vw, 90vw" className="mt-8 aspect-[4/3] w-[90%] md:mt-14 md:aspect-[5/2] md:w-[84%]" /></div>
        <div className="shell mt-6 md:mt-8 md:flex md:items-start md:justify-end md:gap-12">
          <p className="max-w-md text-lg leading-relaxed text-white/80">Un bain chaud, des nuits sous les couvertures, des matins au soleil. Elle perd son eau, prend sa couleur et s’assouplit.</p>
          <Link href="/vanille-de-madagascar" className="inline-flex min-h-11 items-center gap-2 font-medium whitespace-nowrap underline underline-offset-4 max-md:mt-3">Voir toute la préparation <ArrowRight className="size-4" /></Link>
        </div>
      </div>
    </section>
  );
}
