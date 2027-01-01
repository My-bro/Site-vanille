"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import { Photo } from "@/components/photo";
import { Button } from "@/components/ui/button";
import type { CartItem } from "@/lib/cart";
import { formatPrice, formatPricePerKg } from "@/lib/format";
import { cn } from "@/lib/utils";
import { QuickAdd } from "./quick-add";

export type StageItem = { slug: string; name: string; tagline: string; photo: string; weight: number; available: boolean; item: Omit<CartItem, "quantity"> };

const glass = "border border-white/15 bg-[#1e120b]/70 text-white backdrop-blur-xl";

function Offer({ product, large }: { product: StageItem; large?: boolean }) {
  const { item, slug, weight, tagline, available } = product;
  return (
    <>
      <p className={cn("leading-snug text-white/85", large && "text-lg")}>{tagline}</p>
      <p className={cn("mt-3 flex flex-wrap items-baseline gap-x-2", large && "mt-5")}>
        <span className="text-xl tabular-nums">{formatPrice(item.price)}</span>
        <span className="text-sm text-white/75 tabular-nums">{item.label}, {formatPricePerKg(item.price, weight, item.label)}</span>
      </p>
      <div className={cn("mt-4 flex gap-2", large && "mt-6")}>
        <Button asChild size="lg" className="h-11 flex-1 bg-white text-ink hover:bg-white/90">
          <Link href={`/produit/${slug}`} aria-label={`${available ? "Choisir un format" : "Être prévenu"}, ${product.name}`}>{available ? "Choisir un format" : "Épuisé, me prévenir"}</Link>
        </Button>
        {available && <QuickAdd item={item} />}
      </div>
    </>
  );
}

/**
 * Les vanilles sur une seule scène. Grand écran : la liste de noms commande la photo et l’offre.
 * Téléphone : une vanille par écran, qu’on fait glisser.
 */
export function Stage({ products, heading, more }: { products: StageItem[]; heading: ReactNode; more?: ReactNode }) {
  const [active, setActive] = useState(0);
  const current = products[active] ?? products[0];
  if (!current) return null;
  return (
    <>
      <section className="pt-16 pb-14 md:hidden">
        <div className="shell">{heading}</div>
        <ul className="rail mt-8 gap-3 px-5" aria-label="Nos vanilles" tabIndex={0}>
          {products.map((product) => (
            <li key={product.slug} className="relative flex h-[min(70svh,36rem)] min-h-108 w-[86vw] items-end overflow-hidden rounded-lg">
              <Photo name={product.photo} sizes="86vw" className="absolute inset-0 size-full" />
              <div className={cn("relative m-2.5 w-full rounded-md p-4", glass)}>
                <h3 className="title mb-2 text-3xl">{product.name}</h3>
                <Offer product={product} />
              </div>
            </li>
          ))}
        </ul>
        {more && <div className="shell mt-8 text-muted-foreground">{more}</div>}
      </section>

      <section className="relative isolate flex min-h-[max(44rem,calc(100svh-4rem))] flex-col overflow-hidden bg-[#1e120b] text-white [--brown:#dba87c] max-md:hidden">
        {products.map((product, index) => (
          <div key={product.slug} aria-hidden={index !== active} className={cn("absolute inset-0 -z-20 transition-opacity duration-700 ease-out", index === active ? "opacity-100" : "opacity-0")}>
            <Photo name={product.photo} sizes="100vw" className="size-full" />
          </div>
        ))}
        <div aria-hidden className="absolute inset-0 -z-10 bg-linear-to-r from-[#150c07]/95 via-[#1e120b]/80 via-45% to-transparent to-85%" />
        <div aria-hidden className="absolute inset-x-0 top-0 -z-10 h-2/5 bg-linear-to-b from-[#150c07]/50 to-transparent" />
        <div className="shell flex flex-1 flex-col justify-between gap-12 py-16 lg:py-20">
          {heading}
          <div className="flex items-end justify-between gap-12">
            <ul aria-label="Nos vanilles" className="min-w-0 flex-1">
              {products.map((product, index) => (
                <li key={product.slug}>
                  <button
                    type="button"
                    aria-pressed={index === active}
                    onClick={() => setActive(index)}
                    onFocus={() => setActive(index)}
                    onPointerEnter={(event) => event.pointerType === "mouse" && setActive(index)}
                    className={cn("flex w-full max-w-2xl items-baseline justify-between gap-6 border-t border-white/25 py-3.5 text-left transition-colors duration-300 lg:py-4", index === active ? "text-white" : "text-white/75 hover:text-white")}
                  >
                    <span className="title text-3xl lg:text-5xl">{product.name}</span>
                    <span className="whitespace-nowrap tabular-nums">{product.available ? formatPrice(product.item.price) : "Épuisé"}</span>
                  </button>
                </li>
              ))}
            </ul>
            <div className={cn("w-80 shrink-0 rounded-lg p-6 lg:w-96 lg:p-7", glass)}>
              <h3 className="title mb-3 text-3xl">{current.name}</h3>
              <Offer product={current} large />
            </div>
          </div>
          {more && <div className="text-white/80">{more}</div>}
        </div>
      </section>
    </>
  );
}
