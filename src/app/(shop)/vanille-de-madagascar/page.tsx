import type { Metadata } from "next";
import Link from "next/link";
import { Photo } from "@/components/photo";
import { Details } from "@/components/shop/details";
import { Chapter } from "@/components/shop/chapter";
import { Orchid } from "@/components/shop/orchid";
import { QuickAdd } from "@/components/shop/quick-add";
import { Sava } from "@/components/shop/sava";
import { Signs } from "@/components/shop/signs";
import { Button } from "@/components/ui/button";
import { defaultVariant, fromPrice, getProducts, inStock } from "@/lib/catalog";
import { formatPrice, formatPricePerKg } from "@/lib/format";
import { photoUrl } from "@/lib/photo-url";

export const metadata: Metadata = {
  title: "Madagascar, l’île de la vanille",
  description: "La Sava, les alizés, l’orchidée fécondée à la main : d’où vient la vanille Bourbon, et comment reconnaître une bonne gousse.",
  alternates: { canonical: "/vanille-de-madagascar" },
  openGraph: { images: [photoUrl("gousses-hero")] },
};

const faq = [
  { title: "Pourquoi « Bourbon » ?", content: "C’est l’ancien nom de La Réunion, d’où la culture est partie au XIXe siècle. Aujourd’hui le mot désigne la vanille de l’océan Indien : Madagascar, La Réunion, les Comores." },
  { title: "Combien de temps se garde une gousse ?", content: "Plus d’un an dans un tube fermé, à l’abri de la lumière et à température ambiante. Le réfrigérateur la dessèche et favorise la moisissure." },
  { title: "De petits cristaux blancs sont apparus", content: "C’est probablement du givre : de la vanilline qui cristallise en surface, signe d’une gousse riche. Il brille à la lumière. Un dépôt mat, duveteux ou qui sent le renfermé est de la moisissure : écrivez-nous." },
  { title: "Peut-on réutiliser une gousse ?", content: "Oui. Rincez-la, séchez-la, puis glissez-la dans un bocal de sucre ou mixez-la en poudre." },
];

export default async function Madagascar() {
  const vanilla = (await getProducts()).filter((product) => product.category === "vanille");
  const from = vanilla.length ? formatPrice(fromPrice(vanilla[0])) : null;
  return (
    <>
      <section className="relative isolate flex min-h-[max(31rem,calc(var(--screen)-6.3rem))] flex-col justify-end overflow-hidden bg-[#1e120b] text-white">
        <Photo name="rizieres" priority sizes="(min-aspect-ratio: 2/3) 100vw, 67vh" className="absolute inset-0 -z-20 size-full object-[38%_50%] max-md:object-[86%_50%]" />
        <div className="absolute inset-0 -z-10 bg-linear-to-t from-[#1e120b] via-[#1e120b]/45 to-[#1e120b]/10" />
        <div className="shell pt-40 pb-10 md:pb-20">
          <h1 className="title max-w-[12ch] text-[clamp(2.75rem,12.5vw,7rem)]">Madagascar, l’île de la vanille</h1>
          <p className="mt-4 max-w-lg text-lg text-white/85">Elle en est le premier producteur au monde. Sa vanille vient surtout d’un coin de côte, au nord-est.</p>
          <Button asChild size="lg" variant="secondary" className="mt-6 bg-white text-ink hover:bg-white/90"><a href="#choisir">Voir les gousses{from && `, dès ${from}`}</a></Button>
        </div>
      </section>

      <Sava />

      <Chapter photo="pirogue" position="object-[52%_50%] max-md:h-[78%]" title="L’océan lui envoie la pluie">
        Chargés d’eau, les alizés arrosent la côte est toute l’année. Il y fait chaud et humide : l’orchidée ne demande rien d’autre. Entre décembre et avril, un cyclone peut tout emporter.
      </Chapter>

      <Orchid />

      <Chapter photo="gousses-vertes" title="Parfois signée, encore verte" right>
        Une gousse mûrit neuf mois sur la liane, le temps d’attirer les voleurs. Certains planteurs piquent donc leur marque dans la peau verte.
      </Chapter>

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
