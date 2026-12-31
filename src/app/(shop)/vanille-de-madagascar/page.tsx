import type { Metadata } from "next";
import Link from "next/link";
import { Photo } from "@/components/photo";
import { Details } from "@/components/shop/details";
import { ProductCard } from "@/components/shop/product-card";
import { StickyCta } from "@/components/shop/sticky-cta";
import { Story } from "@/components/shop/story";
import { Button } from "@/components/ui/button";
import { fromPrice, getProducts } from "@/lib/catalog";
import { formatPrice } from "@/lib/format";
import { photoUrl } from "@/lib/photo-url";

export const metadata: Metadata = {
  title: "La vanille de Madagascar, de la fleur au tube",
  description: "Fleur mariée à la main, échaudage, séchage, affinage : comment naît une gousse de vanille Bourbon, et comment reconnaître une bonne gousse.",
  alternates: { canonical: "/vanille-de-madagascar" },
  openGraph: { images: [photoUrl("gousses-hero")] },
};

const signs = [
  ["Elle plie", "Enroulée autour du doigt, une bonne gousse ne casse pas. Cassante, elle a trop séché."],
  ["Elle brille", "Une surface brune à noire, un peu grasse. Ce sont ses huiles, pas un défaut."],
  ["Elle est pleine", "Fendue, elle libère une pâte de grains dense et collante."],
  ["Elle sent avant d'être ouverte", "Cacao, pruneau, une pointe de cuir. L'odeur doit être ronde, jamais fumée ni moisie."],
];

const faq = [
  { title: "Pourquoi « Bourbon » ?", content: "C'est l'ancien nom de La Réunion, d'où la culture est partie au XIXe siècle. Aujourd'hui le mot désigne la vanille de l'océan Indien : Madagascar, La Réunion, les Comores." },
  { title: "Combien de temps se garde une gousse ?", content: "Plus d'un an dans un tube fermé, à l'abri de la lumière et à température ambiante. Le réfrigérateur la dessèche et favorise la moisissure." },
  { title: "De petits cristaux blancs sont apparus", content: "C'est probablement du givre : de la vanilline qui cristallise en surface, signe d'une gousse riche. Il brille à la lumière. Un dépôt mat, duveteux ou qui sent le renfermé est de la moisissure : écrivez-nous." },
  { title: "Peut-on réutiliser une gousse ?", content: "Oui. Rincez-la, séchez-la, puis glissez-la dans un bocal de sucre ou mixez-la en poudre." },
];

export default async function Madagascar() {
  const vanilla = (await getProducts()).filter((product) => product.category === "vanille");
  const from = vanilla.length ? formatPrice(fromPrice(vanilla[0])) : null;
  return (
    <>
      <section className="relative isolate flex min-h-[calc(100svh-6.5rem)] flex-col justify-end overflow-hidden bg-primary text-white">
        <Photo name="foret" priority sizes="100vw" className="absolute inset-0 -z-20 size-full" />
        <div className="absolute inset-0 -z-10 bg-linear-to-t from-[#1c0f09]/95 via-[#1c0f09]/40 to-[#1c0f09]/10" />
        <div className="shell pt-40 pb-10 md:pb-20">
          <h1 className="title max-w-[12ch] text-[clamp(2.75rem,12.5vw,7rem)]">Elle naît au nord-est de Madagascar</h1>
          <p className="mt-4 max-w-lg text-lg text-white/85">Forêt humide, chaleur, pluie : la région de la Sava réunit ce que demande cette orchidée. L&apos;île fournit environ 80 % de la vanille du monde.</p>
          <Button asChild size="lg" variant="secondary" className="mt-6 bg-white max-md:w-full hover:bg-white/90"><a href="#choisir">Voir les gousses{from && `, dès ${from}`}</a></Button>
        </div>
      </section>

      <section className="shell grid gap-8 py-16 md:grid-cols-[1fr_1fr] md:items-center md:gap-20 md:py-28">
        <div className="overflow-hidden rounded-lg"><Photo name="fleur" sizes="(min-width: 768px) 45vw, 100vw" className="drift aspect-square w-full" /></div>
        <div className="reveal">
          <h2 className="title text-4xl md:text-6xl">D&apos;abord, une orchidée</h2>
          <p className="mt-5 text-lg leading-relaxed text-muted-foreground">Vanilla planifolia est une liane. Elle grimpe à l&apos;ombre des arbres et fleurit deux à trois mois par an. Chaque fleur s&apos;ouvre un jour, puis tombe si personne ne l&apos;a fécondée. Pendant la floraison, on passe donc tous les matins, sur toutes les lianes.</p>
        </div>
      </section>

      <Story />

      <section className="shell grid gap-10 py-16 md:grid-cols-2 md:gap-20 md:py-28">
        <div className="md:sticky md:top-24 md:self-start">
          <h2 className="title text-4xl md:text-6xl">Reconnaître une bonne gousse</h2>
          <Photo name="gousses-longues" sizes="(min-width: 768px) 45vw, 100vw" className="mt-6 aspect-[4/3] w-full rounded-lg" />
        </div>
        <dl className="self-center">
          {signs.map(([title, text]) => (
            <div key={title} className="reveal border-t py-6 md:py-8">
              <dt className="title text-2xl md:text-3xl">{title}</dt>
              <dd className="mt-2 text-lg leading-relaxed text-muted-foreground">{text}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section id="choisir" className="scroll-mt-16 bg-secondary py-16 md:py-28">
        <h2 className="title shell mb-8 text-4xl md:text-6xl">Choisir la sienne</h2>
        <div className="shell grid grid-cols-2 gap-x-3 gap-y-9 md:grid-cols-4 md:gap-6">
          {vanilla.map((product) => <ProductCard key={product.id} product={product} sizes="(min-width: 768px) 25vw, 50vw" />)}
        </div>
      </section>

      <section className="shell max-w-3xl py-16 md:py-28">
        <h2 className="title mb-6 text-4xl md:text-5xl">Questions fréquentes</h2>
        <Details items={faq} />
        <p className="mt-8 text-muted-foreground">Autre chose ? <Link href="/boutique" className="font-semibold text-foreground underline underline-offset-4">Parcourez la boutique</Link>.</p>
      </section>
      <StickyCta href="#choisir" label="Voir les gousses" note={from ? `dès ${from}` : ""} />
    </>
  );
}
