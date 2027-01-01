import Link from "next/link";
import { Photo } from "@/components/photo";
import { defaultVariant, inStock, type Product } from "@/lib/catalog";
import { formatPrice, formatPricePerKg } from "@/lib/format";
import { QuickAdd } from "./quick-add";

export function ProductCard({ product, sizes, priority }: { product: Product; sizes: string; priority?: boolean }) {
  const variant = defaultVariant(product);
  return (
    <article className="group relative">
      <div className="relative overflow-hidden rounded-lg">
        <Photo name={product.photos[0] ?? ""} sizes={sizes} priority={priority} className="aspect-[4/5] w-full" />
        {product.photos[1] && (
          <div className="absolute inset-0 opacity-0 transition-opacity duration-500 group-hover:opacity-100 max-md:hidden" aria-hidden>
            <Photo name={product.photos[1]} alt="" sizes={sizes} className="size-full" />
          </div>
        )}
        <div className="absolute right-2 bottom-2 z-10">
          {inStock(product)
            ? <QuickAdd item={{ variantId: variant.id, slug: product.slug, name: product.name, label: variant.label, price: variant.price, photo: product.photos[0] ?? null }} />
            : <span className="rounded-md bg-white text-ink px-2.5 py-1.5 text-sm font-semibold">Épuisé</span>}
        </div>
      </div>
      <h3 className="mt-3 leading-snug font-medium">
        <Link href={`/produit/${product.slug}`} className="after:absolute after:inset-0">{product.name}</Link>
      </h3>
      <p className="text-[15px] text-muted-foreground">{variant.label}</p>
      <p className="mt-1 flex flex-wrap items-baseline gap-x-2">
        <span className="tabular-nums">{formatPrice(variant.price)}</span>
        <span className="text-sm text-muted-foreground tabular-nums">{formatPricePerKg(variant.price, variant.weight_g, variant.label)}</span>
      </p>
    </article>
  );
}
