import type { Metadata } from "next";
import Link from "next/link";
import { Photo } from "@/components/photo";
import { Details } from "@/components/shop/details";
import { Orchid } from "@/components/shop/orchid";
import { QuickAdd } from "@/components/shop/quick-add";
import { Signs } from "@/components/shop/signs";
import { Story } from "@/components/shop/story";
import { Button } from "@/components/ui/button";
import { defaultVariant, fromPrice, getProducts, inStock } from "@/lib/catalog";
import { formatPrice, formatPricePerKg } from "@/lib/format";
import { photoUrl } from "@/lib/photo-url";

export const metadata: Metadata = {
  title: "La vanille de Madagascar, de la fleur au tube",
  description: "Fleur mariée à la main, échaudage, séchage, affinage : comment naît une gousse de vanille Bourbon, et comment reconnaître une bonne gousse.",
  alternates: { canonical: "/vanille-de-madagascar" },
  openGraph: { images: [photoUrl("gousses-hero")] },
};

const faq = [
  { title: "Pourquoi « Bourbon » ?", content: "C’est l’ancien nom de La Réunion, d’où la culture est partie au XIXe siècle. Aujourd’hui le mot désigne la vanille de l’océan Indien : Madagascar, La Réunion, les Comores." },
  { title: "Combien de temps se garde une gousse ?", content: "Plus d’un an dans un tube fermé, à l’abri de la lumière et à température ambiante. Le réfrigérateur la dessèche et favorise la moisissure." },
  { title: "De petits cristaux blancs sont apparus", content: "C’est probablement du givre : de la vanilline qui cristallise en surface, signe d’une gousse riche. Il brille à la lumière. Un dépôt mat, duveteux ou qui sent le renfermé est de la moisissure : écrivez-nous." },
  { title: "Peut-on réutiliser une gousse ?", content: "Oui. Rincez-la, séchez-la, puis glissez-la dans un bocal de sucre ou mixez-la en poudre." },
];

export default async function Madagascar() {
  const vanilla = (await getProducts()).filter((product) => product.category === "vanille");
  const from = vanilla.length ? formatPrice(fromPrice(vanilla[0])) : null;
  return (
    <>
      <section className="relative isolate flex min-h-[calc(100svh-11rem)] flex-col justify-end overflow-hidden bg-panel text-white">
        <Photo name="foret" priority sizes="(min-aspect-ratio: 2/3) 100vw, 67vh" className="absolute inset-0 -z-20 size-full object-[50%_42%]" />
        <div className="absolute inset-0 -z-10 bg-linear-to-t from-[#1c0f09]/95 via-[#1c0f09]/40 to-[#1c0f09]/10" />
        <div className="shell pt-40 pb-10 md:pb-20">
          <h1 className="title max-w-[12ch] text-[clamp(2.75rem,12.5vw,7rem)]">Elle pousse à l’est de Madagascar</h1>
          <p className="mt-4 max-w-lg text-lg text-white/85">Forêt humide, chaleur, pluie : la côte est réunit ce que demande cette orchidée. La Sava, au nord-est, en est le cœur.</p>
          <Button asChild size="lg" variant="secondary" className="mt-6 bg-white text-ink hover:bg-white/90"><a href="#choisir">Voir les gousses{from && `, dès ${from}`}</a></Button>
        </div>
      </section>

      <Orchid />

      <Story />

      <Signs />

      <section id="choisir" className="scroll-mt-16 py-16 md:py-32">
        <h2 className="title shell mb-8 text-right text-[2.75rem] md:mb-14 md:text-[clamp(4rem,8vw,8rem)]">Choisir la sienne</h2>
        <ul className="border-t">
          {vanilla.map((product) => {
            const variant = defaultVariant(product);
            return (
              <li key={product.id} className="group relative border-b transition-colors duration-300 hover:bg-secondary">
                <div className="shell grid grid-cols-[1fr_auto] items-center gap-x-5 py-5 md:grid-cols-[1.3fr_1fr_11rem_auto] md:gap-x-10 md:py-6">
                  <h3 className="title text-[2rem] md:text-[clamp(2.5rem,4vw,4rem)]"><Link href={`/produit/${product.slug}`} className="after:absolute after:inset-0">{product.name}</Link></h3>
                  <p className="text-muted-foreground max-md:hidden">{product.tagline}</p>
                  <Photo name={product.photos[0] ?? ""} alt="" sizes="(min-width: 768px) 11rem, 6rem" className="aspect-[4/5] w-24 md:aspect-[4/3] md:w-44" />
                  <div className="flex items-center justify-between gap-6 max-md:col-span-2 max-md:mt-4 md:w-60">
                    <p>
                      <span className="block text-lg tabular-nums">{formatPrice(variant.price)}</span>
                      <span className="text-sm text-muted-foreground tabular-nums">{variant.label}, {formatPricePerKg(variant.price, variant.weight_g, variant.label)}</span>
                    </p>
                    <div className="relative z-10">
                      {inStock(product)
                        ? <QuickAdd item={{ variantId: variant.id, slug: product.slug, name: product.name, label: variant.label, price: variant.price, photo: product.photos[0] ?? null }} />
                        : <span className="text-sm font-semibold">Épuisé</span>}
                    </div>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      <section className="bg-panel text-white">
        <div className="shell py-16 md:py-32 [--border:rgb(255_255_255/0.2)] [--muted-foreground:rgb(255_255_255/0.85)] [--foreground:#fff]">
          <h2 className="title mb-8 text-[2.75rem] md:mb-16 md:text-[clamp(4rem,8vw,8rem)]">Questions fréquentes</h2>
          <div className="md:ml-auto md:w-2/3">
            <Details items={faq} />
            <p className="mt-8 text-white/85">Autre chose ? <Link href="/boutique" className="font-semibold text-white underline underline-offset-4">Parcourez la boutique</Link>.</p>
          </div>
        </div>
      </section>
    </>
  );
}
