import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Photo } from "@/components/photo";
import { Origin, Step } from "@/components/shop/origin";
import { Pour } from "@/components/shop/pour";
import { ProductCard } from "@/components/shop/product-card";
import { Button } from "@/components/ui/button";
import { defaultVariant, fromPrice, getProducts, getShippingMethods, inStock, type Product } from "@/lib/catalog";
import { formatPrice, formatPricePerKg } from "@/lib/format";

const uses = [
  { photo: "creme-brulee", title: "Une crème", text: "Fendez une gousse, grattez les grains, laissez infuser le tout 20 minutes dans le lait chaud.", format: "1 gousse pour 50 cl" },
  { photo: "sucre-vanille", title: "Un sucre", text: "Glissez la gousse déjà infusée, rincée et séchée, dans un bocal de sucre. Il sera parfumé en deux semaines.", format: "1 gousse pour 250 g" },
  { photo: "extrait", title: "Un extrait", text: "Fendez les gousses, couvrez-les d’alcool à 40°, rangez le flacon à l’ombre. Commencé ce soir, prêt dans trois mois.", format: "10 gousses pour 25 cl" },
];

function Use({ title, text, format }: { title: string; text: string; format: string }) {
  return (
    <div className="mt-5">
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
      <Link href={`/produit/${product.slug}`} tabIndex={-1} aria-hidden className="block overflow-hidden">
        <Photo name={product.photos[1] ?? product.photos[0] ?? ""} sizes="(min-width: 768px) 58vw, 100vw" className="aspect-square w-full" />
      </Link>
      <div className="max-md:px-5">
        <h3 className="title text-4xl md:text-5xl">{product.name}</h3>
        <p className="mt-3 flex flex-wrap items-baseline gap-2">
          <span className="text-xl tabular-nums">{formatPrice(variant.price)}</span>
          <span className="text-muted-foreground tabular-nums">
            {variant.label}, {formatPricePerKg(variant.price, variant.weight_g)}
          </span>
        </p>
        <p className="mt-3 max-w-md text-lg leading-relaxed text-muted-foreground">{product.tagline}</p>
        <dl className="mt-6 border-b">
          {product.specs.slice(0, 3).map(([label, value]) => (
            <div key={label} className="flex justify-between gap-6 border-t py-3">
              <dt className="text-muted-foreground">{label}</dt>
              <dd className="text-right">{value}</dd>
            </div>
          ))}
        </dl>
        <Button asChild size="lg" className="mt-5 w-full">
          <Link href={`/produit/${product.slug}`}>Choisir un format</Link>
        </Button>
      </div>
    </div>
  );
}

/** Une phrase à la fois pendant que l’essence coule. */
const line = "title max-w-[11ch] text-[clamp(2.75rem,13vw,4rem)] md:text-[clamp(4rem,7vw,7.5rem)]";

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
      <Pour
        beats={[
          {
            from: 0,
            to: 0.27,
            content: (
              <>
                <h1 className="title text-[clamp(3rem,14.5vw,4.25rem)] md:max-w-[7ch] md:text-[clamp(4.5rem,8.5vw,9rem)] md:leading-[0.92]">La vanille, noire et souple</h1>
                <p className="mt-4 max-w-sm text-lg leading-snug text-white/85 md:mt-7">Des gousses Bourbon de Madagascar, charnues, brillantes, prêtes à fendre.</p>
                <Button asChild size="lg" className="mt-6 w-full bg-white text-ink hover:bg-white/90 md:mt-8 md:w-auto">
                  <Link href="/boutique?rayon=vanille">Choisir mes gousses{vanilla[0] && `, dès ${formatPrice(fromPrice(vanilla[0]))}`}</Link>
                </Button>
              </>
            ),
          },
          { from: 0.3, to: 0.56, content: <p className={line}>Neuf mois sur la liane, trois au soleil</p> },
          { from: 0.66, to: 1, content: <p className={line}>Et tout son parfum</p> },
        ]}
      />

      <Origin />

      <section className="py-16 md:py-32">
        <div className="shell">
          <Step>Aujourd’hui</Step>
          <div className="mt-7 mb-8 flex items-end justify-between gap-4 md:mt-12 md:mb-12">
            <h2 className="title text-[2.75rem] md:text-7xl">Elle arrive chez vous</h2>
            <Link href="/boutique?rayon=vanille" className="flex min-h-11 items-center gap-1.5 font-medium whitespace-nowrap underline-offset-4 hover:underline max-md:hidden">
              Toute la vanille <ArrowRight className="size-4" />
            </Link>
          </div>
        </div>
        {star && <Star product={star} />}
        <div className="rail shell mt-12 gap-4 md:mt-20 md:grid md:grid-cols-3 md:gap-6">
          {others.map((product) => (
            <div key={product.id} className="w-[68vw] max-w-72 md:w-auto md:max-w-none">
              <ProductCard product={product} sizes="(min-width: 768px) 33vw, 68vw" />
            </div>
          ))}
        </div>
        {thresholds.length > 0 && <p className="shell mt-10 text-muted-foreground">Livraison offerte dès {formatPrice(Math.min(...thresholds))} en France métropolitaine.</p>}
      </section>

      <section className="bg-secondary py-16 md:py-32">
        <div className="shell">
          <Step>Ce soir</Step>
          <h2 className="title mt-7 mb-8 text-[2.75rem] md:mt-12 md:mb-12 md:text-7xl">Que faire d’une gousse ?</h2>
          <Photo name={first.photo} sizes="(min-width: 1280px) 80rem, 100vw" className="aspect-[4/5] w-full md:aspect-[21/9]" />
          <Use {...first} />
          <div className="mt-14 grid gap-14 md:mt-28 md:grid-cols-12 md:gap-0">
            {rest.map((use, index) => (
              <div key={use.title} className={index ? "md:col-span-4 md:col-start-9 md:mt-40" : "md:col-span-6"}>
                <Photo name={use.photo} sizes="(min-width: 768px) 45vw, 70vw" className={index ? "ml-auto aspect-[4/5] w-3/4 md:w-full" : "aspect-square w-full md:aspect-[5/4]"} />
                <Use {...use} />
              </div>
            ))}
          </div>
          <Button asChild size="lg" className="mt-12 w-full md:mt-16 md:w-auto">
            <Link href="/boutique?rayon=vanille">Choisir mes gousses</Link>
          </Button>
        </div>
      </section>

      <section className="shell py-16 md:py-32">
        <h2 className="title mb-8 max-w-[14ch] text-[2.75rem] md:mb-12 md:text-7xl">Et quelques épices, bien choisies</h2>
        <div className="grid grid-cols-2 gap-x-3 gap-y-8 md:grid-cols-5 md:gap-6">
          {spices.map((product) => (
            <ProductCard key={product.id} product={product} sizes="(min-width: 768px) 20vw, 50vw" />
          ))}
        </div>
      </section>
    </>
  );
}
