import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Photo } from "@/components/photo";
import { Chapters } from "@/components/shop/chapters";
import { ProductCard } from "@/components/shop/product-card";
import { Thread } from "@/components/shop/thread";
import { Button } from "@/components/ui/button";
import { defaultVariant, fromPrice, getProducts, getShippingMethods, inStock, type Product } from "@/lib/catalog";
import { formatPrice, formatPricePerKg } from "@/lib/format";

const uses = [
  { photo: "creme-brulee", title: "Une crème", text: "Fendez une gousse, grattez les grains, laissez infuser le tout 20 minutes dans le lait chaud.", format: "1 gousse pour 50 cl" },
  { photo: "sucre-vanille", title: "Un sucre", text: "Glissez la gousse déjà infusée, rincée et séchée, dans un bocal de sucre. Il sera parfumé en deux semaines.", format: "1 gousse pour 250 g" },
  { photo: "extrait", title: "Un extrait", text: "Fendez les gousses, couvrez-les d’alcool à 40°, rangez le flacon à l’ombre. Commencé ce soir, prêt dans trois mois.", format: "10 gousses pour 25 cl" },
];

function Use({ title, text, format, compact }: { title: string; text: string; format: string; compact?: boolean }) {
  return (
    <div className={compact ? "md:mt-4" : "mt-5"}>
      <h3 className="title text-3xl">{title}</h3>
      <p className="mt-2 max-w-lg leading-relaxed text-muted-foreground">{text}</p>
      <p className="mt-2 font-medium">{format}</p>
    </div>
  );
}

function Star({ product }: { product: Product }) {
  const variant = defaultVariant(product);
  return (
    <div className="md:shell grid gap-6 md:items-center md:grid-cols-[1.45fr_1fr] md:gap-14">
      <Link href={`/produit/${product.slug}`} tabIndex={-1} aria-hidden className="block overflow-hidden"><Photo name={product.photos[1] ?? product.photos[0] ?? ""} sizes="(min-width: 768px) 58vw, 100vw" className="aspect-square w-full" /></Link>
      <div className="max-md:px-5">
        <h3 className="title text-4xl md:text-5xl">{product.name}</h3>
        <p className="mt-3 flex flex-wrap items-baseline gap-2"><span className="text-xl tabular-nums">{formatPrice(variant.price)}</span><span className="text-muted-foreground tabular-nums">{variant.label}, {formatPricePerKg(variant.price, variant.weight_g)}</span></p>
        <p className="mt-3 max-w-md text-lg leading-relaxed text-muted-foreground">{product.tagline}</p>
        <dl className="mt-6 border-b">
          {product.specs.slice(0, 3).map(([label, value]) => <div key={label} className="flex justify-between gap-6 border-t py-3"><dt className="text-muted-foreground">{label}</dt><dd className="text-right">{value}</dd></div>)}
        </dl>
        <Button asChild size="lg" className="mt-5 w-full"><Link href={`/produit/${product.slug}`}>Choisir un format</Link></Button>
      </div>
    </div>
  );
}

export default async function Home() {
  const [products, methods] = await Promise.all([getProducts(), getShippingMethods()]);
  const vanilla = products.filter((product) => product.category === "vanille");
  const spices = products.filter((product) => product.category === "epices");
  // La première gousse en stock est présentée en grand, les autres à la suite.
  const star = vanilla.find(inStock) ?? vanilla[0];
  const others = vanilla.filter((product) => product !== star).slice(0, 3);
  const [first, ...rest] = uses;
  const thresholds = methods.flatMap((method) => method.free_from ?? []);

  return (
    <>
      {/* Téléphone et tablette : photo puis aplat brun. Grand écran : texte posé sur le tissu clair de la photo, sans voile. */}
      <section className="relative flex min-h-[calc(100svh-10.5rem)] flex-col bg-panel text-white lg:min-h-[min(52rem,calc(100svh-6.25rem))] lg:bg-[#d9cfc9] lg:text-ink dark:lg:text-white">
        <div className="relative min-h-72 flex-1 overflow-hidden lg:absolute lg:inset-0">
          <Photo name="gousses-hero" priority sizes="100vw" className="absolute inset-0 size-full object-[62%_50%] lg:object-[50%_10%] dark:lg:brightness-[0.42] dark:lg:sepia-[0.6] dark:lg:saturate-150" />
        </div>
        <div className="shell relative pt-8 pb-7 lg:flex lg:flex-1 lg:flex-col lg:items-start lg:pt-20">
          <h1 className="title text-[clamp(3rem,14.5vw,4.25rem)] lg:max-w-[7ch] lg:text-[clamp(5rem,8.5vw,8.5rem)] lg:leading-[0.92]">La vanille, noire et souple</h1>
          <p className="mt-4 max-w-sm text-lg leading-snug text-white/80 lg:mt-7 lg:text-current">Des gousses Bourbon de Madagascar, charnues, brillantes, prêtes à fendre.</p>
          <Button asChild size="lg" className="mt-6 w-full bg-white text-ink hover:bg-white/90 lg:mt-8 lg:w-auto lg:bg-ink lg:text-white lg:hover:bg-ink/90 dark:lg:bg-white dark:lg:text-ink"><Link href="/boutique?rayon=vanille">Choisir mes gousses{vanilla[0] && `, dès ${formatPrice(fromPrice(vanilla[0]))}`}</Link></Button>
        </div>
      </section>

      <div className="relative">
        <Chapters />

        {/* Ce qui suit passe par-dessus le dernier chapitre figé. */}
        <div className="relative bg-background">
          <section className="py-16 md:py-32">
            <div className="shell">
              <Thread step="Aujourd’hui" />
              <div className="mt-7 mb-8 flex items-end justify-between gap-4 md:mt-12 md:mb-12">
                <h2 className="title text-[2.75rem] md:text-7xl">Elle arrive chez vous</h2>
                <Link href="/boutique?rayon=vanille" className="flex min-h-11 items-center gap-1.5 font-medium whitespace-nowrap underline-offset-4 hover:underline max-md:hidden">Toute la vanille <ArrowRight className="size-4" /></Link>
              </div>
            </div>
            {star && <Star product={star} />}
            <div className="rail shell mt-12 gap-4 md:mt-20 md:grid md:grid-cols-3 md:gap-6">
              {others.map((product) => (
                <div key={product.id} className="w-[68vw] max-w-72 md:w-auto md:max-w-none"><ProductCard product={product} sizes="(min-width: 768px) 33vw, 68vw" /></div>
              ))}
            </div>
            {thresholds.length > 0 && <p className="shell mt-10 text-muted-foreground">Livraison offerte dès {formatPrice(Math.min(...thresholds))} en France métropolitaine.</p>}
          </section>

          <section className="bg-secondary py-16 md:py-32">
            <div className="shell">
              <Thread step="Ce soir" />
              <h2 className="title mt-7 mb-8 text-[2.75rem] md:mt-12 md:mb-12 md:text-7xl">Que faire d’une gousse ?</h2>
              <div className="grid gap-10 md:grid-cols-[1.3fr_1fr] md:gap-16">
                <div>
                  <Photo name={first.photo} sizes="(min-width: 768px) 55vw, 100vw" className="aspect-[4/5] w-full" />
                  <Use {...first} />
                </div>
                <div className="grid content-between gap-10">
                  {rest.map((use) => (
                    <div key={use.title} className="grid grid-cols-[2fr_3fr] items-start gap-4 md:block">
                      <Photo name={use.photo} sizes="(min-width: 768px) 35vw, 40vw" className="aspect-[4/5] w-full md:aspect-[3/2]" />
                      <Use {...use} compact />
                    </div>
                  ))}
                </div>
              </div>
              <Button asChild size="lg" className="mt-12 w-full md:mt-16 md:w-auto"><Link href="/boutique?rayon=vanille">Choisir mes gousses</Link></Button>
            </div>
          </section>

          <section className="shell py-16 md:py-32">
            <h2 className="title mb-8 max-w-[14ch] text-[2.75rem] md:mb-12 md:text-7xl">Et quelques épices, bien choisies</h2>
            <div className="grid grid-cols-2 gap-x-3 gap-y-8 md:grid-cols-5 md:gap-6">
              {spices.map((product) => <ProductCard key={product.id} product={product} sizes="(min-width: 768px) 20vw, 50vw" />)}
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
