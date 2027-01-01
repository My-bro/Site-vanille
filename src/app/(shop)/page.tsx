import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Photo } from "@/components/photo";
import { Lives } from "@/components/shop/lives";
import { Origin, Step } from "@/components/shop/origin";
import { Pour } from "@/components/shop/pour";
import { QuickAdd } from "@/components/shop/quick-add";
import { Stage } from "@/components/shop/stage";
import { Button } from "@/components/ui/button";
import { defaultVariant, fromPrice, getProducts, getShippingMethods, inStock, type Product } from "@/lib/catalog";
import { formatPrice, formatPricePerKg } from "@/lib/format";
import sizes from "@/lib/photos.json";

const uses = [
  { photo: "creme-brulee", title: "Une crème", text: "Fendez une gousse, grattez les grains, laissez infuser le tout 20 minutes dans le lait chaud.", format: "1 gousse pour 50 cl" },
  { photo: "sucre-vanille", title: "Un sucre", text: "Glissez la gousse déjà infusée, rincée et séchée, dans un bocal de sucre. Il sera parfumé en deux semaines.", format: "1 gousse pour 250 g" },
  { photo: "extrait", title: "Un extrait", text: "Fendez les gousses, couvrez-les d’alcool à 40°, rangez le flacon à l’ombre. Commencé ce soir, prêt dans trois mois.", format: "10 gousses pour 25 cl" },
];

/** Cinq cadrages pour les épices, posés en escalier. La première ouvre la planche en grand. */
const frames = [
  { cell: "max-md:col-span-2 md:col-span-7 md:col-start-6 md:row-start-1", ratio: "aspect-[4/3] md:aspect-[16/10]", sizes: "(min-width: 768px) 58vw, 100vw" },
  { cell: "md:col-span-4 md:col-start-1 md:row-start-2 md:-mt-28", ratio: "aspect-[4/5]", sizes: "(min-width: 768px) 33vw, 50vw" },
  { cell: "max-md:mt-14 md:col-span-3 md:col-start-6 md:row-start-2 md:mt-10", ratio: "aspect-square", sizes: "(min-width: 768px) 25vw, 50vw" },
  { cell: "md:col-span-4 md:col-start-9 md:row-start-2 md:mt-32 md:pl-12", ratio: "aspect-[3/4]", sizes: "(min-width: 768px) 33vw, 50vw" },
  { cell: "max-md:mt-14 md:col-span-3 md:col-start-3 md:row-start-3 md:-mt-24", ratio: "aspect-square", sizes: "(min-width: 768px) 25vw, 50vw" },
];

function Spice({ product, frame }: { product: Product; frame: (typeof frames)[number] }) {
  const variant = defaultVariant(product);
  return (
    <article className={`group relative ${frame.cell}`}>
      <div className="relative overflow-hidden">
        <Photo name={product.photos[0] ?? ""} sizes={frame.sizes} className={`w-full transition-transform duration-700 ease-out group-hover:scale-[1.03] ${frame.ratio}`} />
        <div className="absolute right-2 bottom-2 z-10">{inStock(product) ? <QuickAdd item={cartItem(product)} /> : <span className="bg-white px-2.5 py-1.5 text-sm font-semibold text-ink">Épuisé</span>}</div>
      </div>
      <h3 className="title mt-3 text-2xl md:text-3xl">
        <Link href={`/produit/${product.slug}`} className="after:absolute after:inset-0">{product.name}</Link>
      </h3>
      <p className="mt-1.5 flex flex-wrap items-baseline gap-x-2">
        <span className="tabular-nums">{formatPrice(variant.price)}</span>
        <span className="text-sm text-muted-foreground tabular-nums">{variant.label}, {formatPricePerKg(variant.price, variant.weight_g, variant.label)}</span>
      </p>
    </article>
  );
}

function cartItem(product: Product) {
  const variant = defaultVariant(product);
  return { variantId: variant.id, slug: product.slug, name: product.name, label: variant.label, price: variant.price, photo: product.photos[0] ?? null };
}

/** Pour une scène plein écran, la plus grande des deux premières photos. */
const widthOf = (name = "") => (name.startsWith("media:") ? Number(name.split(":")[2]?.split("x")[0]) || 0 : (sizes as Record<string, { width: number }>)[name]?.width ?? 0);
const scene = ({ photos: [first, second] }: Product) => (widthOf(second) > widthOf(first) ? second : first) ?? "";

/** Une phrase à la fois pendant que l’essence coule. */
const line = "title max-w-[11ch] text-[clamp(2.75rem,13vw,4rem)] md:max-w-[8ch] md:text-[clamp(4rem,7vw,7.5rem)]";

export default async function Home() {
  const [products, methods] = await Promise.all([getProducts(), getShippingMethods()]);
  const vanilla = products.filter((product) => product.category === "vanille");
  const spices = products.filter((product) => product.category === "epices");
  // Les vanilles disponibles d’abord : la première ouvre la scène.
  const stage = [...vanilla].sort((a, b) => Number(inStock(b)) - Number(inStock(a))).slice(0, 5);
  const thresholds = methods.flatMap((method) => method.free_from ?? []);

  return (
    <>
      <Pour
        beats={[
          {
            from: 0,
            to: 0.17,
            content: (
              <>
                <h1 className="title text-[clamp(3rem,14.5vw,4.25rem)] md:max-w-[8ch] md:text-[clamp(4.5rem,8.5vw,9rem)] md:leading-[0.92]">La vanille, dès qu’on la fend</h1>
                <p className="mt-4 max-w-sm text-lg leading-snug text-white/85 md:mt-7">Des gousses Bourbon de Madagascar, noires et souples, à fendre en cuisine.</p>
                <Button asChild size="lg" className="mt-6 w-full bg-white text-ink hover:bg-white/90 md:mt-8 md:w-auto">
                  <Link href="/boutique?rayon=vanille">Choisir mes gousses{vanilla[0] && `, dès ${formatPrice(fromPrice(vanilla[0]))}`}</Link>
                </Button>
              </>
            ),
          },
          { from: 0.2, to: 0.38, content: <p className={line}>Plus d’un an dans une goutte</p> },
          { from: 0.46, to: 1, content: <p className={line}>Tout le parfum est là</p> },
        ]}
      />

      <Origin />

      <Stage
        products={stage.map((product) => ({ slug: product.slug, name: product.name, tagline: product.tagline, photo: scene(product), weight: defaultVariant(product).weight_g, available: inStock(product), item: cartItem(product) }))}
        heading={
          <div>
            <Step>Aujourd’hui</Step>
            <h2 className="title mt-5 text-[2.75rem] md:text-6xl lg:text-7xl">Elle arrive chez vous</h2>
          </div>
        }
        more={thresholds.length > 0 && <p>Livraison offerte dès {formatPrice(Math.min(...thresholds))} en France métropolitaine.</p>}
      />

      <section className="bg-secondary pt-16 md:pt-32">
        <div className="shell mb-8 md:mb-14 md:flex md:items-end md:justify-between md:gap-10">
          <div>
            <Step>Ce soir</Step>
            <h2 className="title mt-5 text-[2.75rem] md:text-7xl">Que faire d’une gousse ?</h2>
          </div>
          <Link href="/boutique?rayon=vanille" className="inline-flex min-h-11 items-center gap-1.5 font-medium underline underline-offset-4 max-md:mt-3">
            Toute la vanille <ArrowRight className="size-4" />
          </Link>
        </div>
        <Lives items={uses} />
      </section>

      <section className="shell grid grid-cols-2 gap-x-4 gap-y-10 py-16 md:grid-cols-12 md:gap-x-6 md:gap-y-16 md:py-32">
        <h2 className="title max-w-[10ch] text-[2.75rem] max-md:col-span-2 md:col-span-5 md:col-start-1 md:row-start-1 md:text-6xl lg:text-7xl">Et quelques épices entières</h2>
        {spices.slice(0, frames.length).map((product, index) => (
          <Spice key={product.id} product={product} frame={frames[index]} />
        ))}
        <Link href="/boutique?rayon=epices" className="inline-flex min-h-11 items-center gap-1.5 self-end font-medium underline underline-offset-4 md:col-span-4 md:col-start-9 md:row-start-3 md:pl-12">
          Toutes les épices <ArrowRight className="size-4" />
        </Link>
      </section>
    </>
  );
}
