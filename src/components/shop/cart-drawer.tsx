"use client";

import Link from "next/link";
import { Minus, Plus, X } from "lucide-react";
import { Drawer, DrawerContent, DrawerDescription, DrawerTitle } from "@/components/ui/drawer";
import { Button } from "@/components/ui/button";
import { Photo } from "@/components/photo";
import { setCartOpen, setQuantity, useCart, useCartOpen, type CartItem } from "@/lib/cart";
import { formatPrice } from "@/lib/format";
import { MAX_QUANTITY } from "@/lib/pricing";
import { useMedia } from "@/lib/use-media";

export function QuantityStepper({ value, max = MAX_QUANTITY, min = 0, label, onChange }: { value: number; max?: number; min?: number; label: string; onChange: (value: number) => void }) {
  return (
    <div className="flex items-center rounded-md border border-input" role="group" aria-label={`Quantité, ${label}`}>
      <button type="button" className="grid size-11 place-items-center disabled:opacity-35" disabled={value <= min} aria-label={value === 1 && min === 0 ? "Retirer l’article" : "Diminuer"} onClick={() => onChange(value - 1)}>
        <Minus className="size-4" />
      </button>
      <span key={value} className="pop w-6 text-center font-semibold tabular-nums" aria-live="polite">{value}</span>
      <button type="button" className="grid size-11 place-items-center disabled:opacity-35" disabled={value >= max} aria-label="Augmenter" onClick={() => onChange(value + 1)}>
        <Plus className="size-4" />
      </button>
    </div>
  );
}

function Line({ item }: { item: CartItem }) {
  return (
    <li className="flex gap-4 py-4">
      <Photo name={item.photo ?? ""} alt="" sizes="88px" className="size-22 shrink-0 rounded-md" />
      <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
        <div className="flex justify-between gap-3">
          <Link href={`/produit/${item.slug}`} onClick={() => setCartOpen(false)} className="min-w-0">
            <span className="block leading-snug font-semibold">{item.name}</span>
            <span className="text-sm text-muted-foreground">{item.label}</span>
          </Link>
          <span className="font-semibold tabular-nums">{formatPrice(item.price * item.quantity)}</span>
        </div>
        <div className="flex">
          <QuantityStepper value={item.quantity} label={item.name} onChange={(quantity) => setQuantity(item.variantId, quantity)} />
        </div>
      </div>
    </li>
  );
}

function FreeShipping({ amount, threshold }: { amount: number; threshold: number }) {
  const missing = threshold - amount;
  return (
    <div className="border-b px-5 pb-4">
      <p className="mb-2 text-sm">
        {missing > 0 ? <>Plus que <strong className="tabular-nums">{formatPrice(missing)}</strong> pour la livraison offerte</> : <strong>La livraison est offerte</strong>}
      </p>
      <div className="h-1 overflow-hidden rounded-full bg-border">
        <div className="h-full w-full origin-left rounded-full bg-brown transition-transform duration-500 ease-out" style={{ transform: `scaleX(${Math.min(1, Math.max(0.02, amount / threshold))})` }} />
      </div>
    </div>
  );
}

/** Feuille qui monte du bas sur téléphone, panneau à droite sur grand écran. */
export function CartDrawer({ freeFrom }: { freeFrom: number | null }) {
  const open = useCartOpen();
  const { items, code } = useCart();
  const desktop = useMedia("(min-width: 768px)");
  const subtotal = items.reduce((sum, item) => sum + item.price * item.quantity, 0);
  const discount = Math.round((subtotal * (code?.discountPct ?? 0)) / 100);

  return (
    <Drawer open={open} onOpenChange={setCartOpen} direction={desktop ? "right" : "bottom"}>
      <DrawerContent className="data-[vaul-drawer-direction=bottom]:max-h-[88dvh] data-[vaul-drawer-direction=right]:sm:max-w-md">
        <div className="flex items-center justify-between py-2 pr-2 pl-5">
          <DrawerTitle className="title text-2xl font-light">Votre panier</DrawerTitle>
          <DrawerDescription className="sr-only">Articles choisis et total avant livraison</DrawerDescription>
          <Button variant="ghost" size="icon" aria-label="Fermer le panier" onClick={() => setCartOpen(false)}><X className="size-5" /></Button>
        </div>
        {items.length === 0 ? (
          <div className="px-5 pt-4 pb-10">
            <p className="mb-6 text-muted-foreground">Il est vide pour l’instant. Les gousses Gourmet sont un bon début.</p>
            <Button asChild size="lg" className="w-full" onClick={() => setCartOpen(false)}><Link href="/boutique">Voir la boutique</Link></Button>
          </div>
        ) : (
          <>
            {freeFrom !== null && <FreeShipping amount={subtotal - discount} threshold={freeFrom} />}
            <ul className="flex-1 divide-y overflow-y-auto overscroll-contain px-5">
              {items.map((item) => <Line key={item.variantId} item={item} />)}
            </ul>
            <div className="border-t px-5 pt-4 pb-safe">
              {discount > 0 && (
                <p className="mb-1 flex justify-between text-sm text-success"><span>Code {code!.code}</span><span className="tabular-nums">-{formatPrice(discount)}</span></p>
              )}
              <p className="mb-3 flex items-baseline justify-between"><span>Total hors livraison</span><span className="text-xl font-semibold tabular-nums">{formatPrice(subtotal - discount)}</span></p>
              <Button asChild size="lg" className="w-full" onClick={() => setCartOpen(false)}><Link href="/commande">Passer la commande</Link></Button>
            </div>
          </>
        )}
      </DrawerContent>
    </Drawer>
  );
}
