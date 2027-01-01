import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Photo } from "@/components/photo";
import { ProductCard } from "@/components/shop/product-card";
import { Button } from "@/components/ui/button";
import { fromPrice, getProducts, getShippingMethods } from "@/lib/catalog";
import { formatPrice } from "@/lib/format";

const uses = [
  { photo: "creme-brulee", title: "Une crème", text: "Fendez une gousse, grattez les grains, laissez infuser le tout 20 minutes dans le lait chaud.", format: "1 gousse pour 50 cl" },
  { photo: "sucre-vanille", title: "Un sucre", text: "Glissez la gousse déjà infusée, rincée et séchée, dans un bocal de sucre. Il sera parfumé en deux semaines.", format: "1 gousse pour 250 g" },
  { photo: "gousses-graines", title: "Un poisson", text: "Quelques grains dans un beurre blanc avec un trait de citron. La vanille aime le sel autant que le sucre.", format: "½ gousse pour 4 personnes" },
];

export default async function Home() {
  const [products, methods] = await Promise.all([getProducts(), getShippingMethods()]);
  const vanilla = products.filter((product) => product.category === "vanille");
  const spices = products.filter((product) => product.category === "epices");
  const thresholds = methods.flatMap((method) => method.free_from ?? []);

  return (
    <>
      {/* Téléphone et tablette : photo puis aplat brun. Grand écran : texte posé sur le tissu clair de la photo, sans voile. */}
      <section className="relative flex min-h-[calc(100svh-10.5rem)] flex-col bg-primary text-white lg:min-h-[min(52rem,calc(100svh-6.25rem))] lg:bg-[#d9cfc9] lg:text-foreground">
        <div className="relative min-h-72 flex-1 overflow-hidden lg:absolute lg:inset-0">
          <Photo name="gousses-hero" priority sizes="100vw" className="absolute inset-0 size-full object-[62%_50%] lg:object-[50%_10%]" />
        </div>
        <div className="shell relative pt-8 pb-7 lg:flex lg:flex-1 lg:flex-col lg:items-start lg:pt-20">
          <h1 className="title text-[clamp(3rem,14.5vw,4.25rem)] lg:max-w-[7ch] lg:text-[clamp(5rem,8.5vw,8.5rem)] lg:leading-[0.92]">La vanille, noire et souple</h1>
          <p className="mt-4 max-w-sm text-lg leading-snug text-white/80 lg:mt-7 lg:text-foreground">Des gousses Bourbon de Madagascar, charnues, brillantes, prêtes à fendre.</p>
          <Button asChild size="lg" className="mt-6 w-full bg-white text-foreground hover:bg-white/90 lg:mt-8 lg:w-auto lg:bg-primary lg:text-white lg:hover:bg-primary/90"><Link href="/boutique?rayon=vanille">Choisir mes gousses{vanilla[0] && `, dès ${formatPrice(fromPrice(vanilla[0]))}`}</Link></Button>
        </div>
      </section>

      <section className="py-16 md:py-32">
        <div className="shell mb-8 flex md:mb-10 items-end justify-between gap-4">
          <h2 className="title text-[2.75rem] md:text-6xl">Côté vanille</h2>
          <Link href="/boutique?rayon=vanille" className="flex min-h-11 items-center gap-1.5 font-medium whitespace-nowrap underline-offset-4 hover:underline">Tout voir <ArrowRight className="size-4" /></Link>
        </div>
        <div className="rail shell gap-4 md:grid md:grid-cols-4 md:gap-6">
          {vanilla.slice(0, 4).map((product) => (
            <div key={product.id} className="w-[68vw] max-w-72 md:w-auto md:max-w-none"><ProductCard product={product} sizes="(min-width: 768px) 25vw, 68vw" /></div>
          ))}
        </div>
        {thresholds.length > 0 && <p className="shell mt-8 text-[15px] text-muted-foreground">Livraison offerte dès {formatPrice(Math.min(...thresholds))} en France métropolitaine.</p>}
      </section>

      <section className="grid bg-secondary md:grid-cols-2">
        <div className="overflow-hidden"><Photo name="pollinisation" sizes="(min-width: 768px) 50vw, 100vw" className="drift aspect-[4/5] w-full md:h-full" /></div>
        <div className="flex flex-col justify-center px-5 py-14 md:px-16">
          <h2 className="title max-w-[8ch] text-[3.25rem] md:text-7xl">Une fleur, un jour, un geste</h2>
          <p className="mt-5 max-w-lg text-lg leading-relaxed text-muted-foreground">La fleur de vanille ne vit qu’une journée. À Madagascar, aucun insecte ne la féconde : il faut passer liane par liane et marier la fleur à la main. Neuf mois plus tard, la gousse est mûre. Le plus long reste à faire.</p>
          <Button asChild size="lg" className="mt-8 md:self-start"><Link href="/vanille-de-madagascar">Suivre la gousse pas à pas</Link></Button>
        </div>
      </section>

      <section className="shell py-16 md:py-32">
        <h2 className="title mb-8 text-[2.75rem] md:mb-10 md:text-6xl">Et quelques épices, bien choisies</h2>
        <div className="grid grid-cols-2 gap-x-3 gap-y-8 md:grid-cols-5 md:gap-6">
          {spices.map((product) => <ProductCard key={product.id} product={product} sizes="(min-width: 768px) 20vw, 50vw" />)}
        </div>
      </section>

      <section className="border-t py-16 md:py-32">
        <h2 className="title shell mb-8 text-[2.75rem] md:mb-10 md:text-6xl">Que faire d’une gousse ?</h2>
        <div className="rail shell gap-4 md:grid md:grid-cols-3 md:gap-8">
          {uses.map((use) => (
            <div key={use.title} className="w-[80vw] max-w-96 md:w-auto md:max-w-none">
              <Photo name={use.photo} sizes="(min-width: 768px) 33vw, 80vw" className="aspect-[4/3] w-full rounded-lg" />
              <h3 className="title mt-5 text-3xl">{use.title}</h3>
              <p className="mt-1.5 leading-relaxed text-muted-foreground">{use.text}</p>
              <p className="mt-2 font-medium">{use.format}</p>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}
