"use client";

import { useActionState, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { requestStockAlert } from "@/app/actions/shop";
import type { Variant } from "@/lib/catalog";
import { addToCart } from "@/lib/cart";
import { formatPrice, formatPricePerKg, formatPricePerPod, formatWeight } from "@/lib/format";
import { MAX_QUANTITY } from "@/lib/pricing";
import { cn } from "@/lib/utils";
import { QuantityStepper } from "./cart-drawer";
import { Field, FormMessage } from "./form";

type Props = { product: { slug: string; name: string; photo: string | null }; variants: Variant[]; delivery: string };

function StockAlert({ variant }: { variant: Variant }) {
  const [state, action, pending] = useActionState(requestStockAlert, { ok: false, message: "" });
  if (state.ok) return <FormMessage {...state} />;
  return (
    <form action={action} className="grid gap-3 rounded-lg bg-secondary p-4" noValidate>
      <p className="font-semibold">{variant.label} est épuisé. Laissez votre e-mail, nous vous prévenons à son retour.</p>
      <input type="hidden" name="variantId" value={variant.id} />
      <Field label="Votre e-mail" name="email" type="email" inputMode="email" autoComplete="email" required error={state.message || undefined} className="[&_input]:bg-background" />
      <Button size="lg" disabled={pending}>{pending ? "Envoi…" : "Me prévenir"}</Button>
    </form>
  );
}

const never = () => () => {};
const dock = () => document.getElementById("dock");

export function BuyBox({ product, variants, delivery }: Props) {
  /** Téléphone : le bouton d’achat se pose au-dessus de la barre du pouce, dans le flux (voir shell.tsx). */
  const place = useSyncExternalStore(never, dock, () => null);
  const [selected, setSelected] = useState((variants.find((variant) => variant.stock > 0) ?? variants[0]).id);
  const [quantity, setQuantity] = useState(1);
  const variant = variants.find((candidate) => candidate.id === selected)!;
  const max = Math.min(variant.stock, MAX_QUANTITY);
  const available = variant.stock > 0;
  const add = () => addToCart({ variantId: variant.id, slug: product.slug, name: product.name, label: variant.label, price: variant.price, photo: product.photo }, Math.min(quantity, max));

  return (
    <>
      <fieldset>
        <legend className="mb-2 font-medium">Format</legend>
        <div className={cn("grid grid-cols-2 gap-2", variants.length === 3 && "lg:grid-cols-3")}>
          {variants.map((option) => (
            <label key={option.id} className={cn("grid cursor-pointer content-start gap-0.5 rounded-lg border p-3.5 has-focus-visible:outline-2 has-focus-visible:outline-ring", option.id === selected ? "border-foreground bg-secondary ring-1 ring-foreground" : "border-input", option.stock === 0 && "text-muted-foreground")}>
              <input type="radio" name="variant" className="sr-only" checked={option.id === selected} onChange={() => { setSelected(option.id); setQuantity(1); }} />
              <span className="font-medium">{option.label}</span>
              <span className="text-[15px] tabular-nums">{option.stock === 0 ? "Épuisé" : formatPrice(option.price)}</span>
              {formatPricePerPod(option.price, option.label) && <span className="mt-1.5 text-sm text-muted-foreground tabular-nums">{formatPricePerPod(option.price, option.label)}</span>}
              <span className="text-sm text-muted-foreground tabular-nums">{formatPricePerKg(option.price, option.weight_g, option.label)}</span>
            </label>
          ))}
        </div>
      </fieldset>

      {available ? (
        <div className="mt-5 grid gap-3">
          <div className="flex gap-3">
            <div className="flex items-center"><QuantityStepper min={1} max={max} value={Math.min(quantity, max)} label={product.name} onChange={setQuantity} /></div>
            <Button size="lg" className="h-12 flex-1 max-md:hidden" onClick={add}>Ajouter au panier, {formatPrice(variant.price * Math.min(quantity, max))}</Button>
          </div>
          <p className="text-[15px] text-muted-foreground">
            {variant.stock <= 5 && <strong className="text-brown">Plus que {variant.stock} en stock. </strong>}
            {delivery}
          </p>
        </div>
      ) : (
        <div className="mt-5"><StockAlert key={variant.id} variant={variant} /></div>
      )}

      {available && place && createPortal(
        <div data-buy-bar className="page-in flex items-center gap-4 border-t bg-background px-4 py-2.5 md:hidden">
          <p className="min-w-0 leading-tight">
            <span className="block text-lg font-semibold tabular-nums">{formatPrice(variant.price * Math.min(quantity, max))}</span>
            <span className="block truncate text-sm text-muted-foreground">{variant.label}, {formatWeight(variant.weight_g * Math.min(quantity, max))}</span>
          </p>
          <Button size="lg" className="flex-1" onClick={add}>Ajouter au panier</Button>
        </div>, place,
      )}
    </>
  );
}
