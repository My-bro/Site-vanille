"use client";

import Link from "next/link";
import { startTransition, useActionState, useEffect, useMemo, useRef, useState } from "react";
import { ChevronDown, Tag, X } from "lucide-react";
import { toast } from "sonner";
import { getQuote, placeOrder } from "@/app/actions/shop";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { Checkbox } from "@/components/ui/checkbox";
import { Photo } from "@/components/photo";
import { replaceItems, setCartCode, setQuantity, useCart, useCartReady } from "@/lib/cart";
import { formatLongDate, formatPrice } from "@/lib/format";
import type { Quote } from "@/lib/orders";
import { shippingPrice, type ShippingMethod } from "@/lib/pricing";
import { cn } from "@/lib/utils";
import { AddressFields } from "./address-fields";
import { QuantityStepper } from "./cart-drawer";
import { Field, FormMessage } from "./form";

export type CheckoutMethod = ShippingMethod & { from: string; to: string };

function CodeField({ quote }: { quote: Quote | null }) {
  const { items, code } = useCart();
  const [value, setValue] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  if (code) {
    return (
      <p className="flex items-center gap-2 rounded-md bg-secondary pl-3 text-[15px] font-medium text-success">
        <Tag className="size-4" aria-hidden /> Code {code.code}{quote?.discountPct ? `, -${quote.discountPct} %` : ""}
        <button type="button" className="ml-auto grid size-11 place-items-center text-foreground" aria-label="Retirer le code" onClick={() => setCartCode(null)}><X className="size-4" /></button>
      </p>
    );
  }
  const apply = async () => {
    if (!value.trim()) return;
    setPending(true);
    try {
      const result = await getQuote(items.map(({ variantId, quantity }) => ({ variantId, quantity })), value, null);
      if (result.code) setCartCode({ code: result.code, discountPct: result.discountPct });
      else setError("Ce code n'existe pas ou n'est plus actif.");
    } catch {
      setError("Vérification impossible. Réessayez.");
    }
    setPending(false);
  };
  return (
    <details className="group">
      <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 font-medium underline underline-offset-4"><Tag className="size-4" aria-hidden />J&apos;ai un code</summary>
      <div className="mt-1 flex items-end gap-2">
        <Field label="Code" name="promo" required error={error || undefined} value={value} autoCapitalize="characters" autoComplete="off" className="flex-1"
          onChange={(event) => { setValue(event.target.value); setError(""); }}
          onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); apply(); } }} />
        <Button type="button" variant="outline" className={cn("h-12", error && "mb-6.5")} disabled={pending} onClick={apply}>{pending ? "…" : "Appliquer"}</Button>
      </div>
    </details>
  );
}

function Summary({ quote }: { quote: Quote | null }) {
  const { items } = useCart();
  return (
    <>
      <ul className="divide-y">
        {items.map((item) => (
          <li key={item.variantId} className="flex items-center gap-3 py-3">
            <Photo name={item.photo ?? ""} alt="" sizes="64px" className="size-16 shrink-0 rounded-md" />
            <div className="min-w-0 flex-1">
              <p className="leading-snug font-semibold">{item.name}</p>
              <p className="text-sm text-muted-foreground">{item.label}</p>
              <p className="tabular-nums">{formatPrice(item.price * item.quantity)}</p>
            </div>
            <QuantityStepper value={item.quantity} label={item.name} onChange={(quantity) => setQuantity(item.variantId, quantity)} />
          </li>
        ))}
      </ul>
      <div className="border-t pt-3"><CodeField quote={quote} /></div>
      <dl className={cn("mt-3 grid gap-1.5 border-t pt-4 tabular-nums transition-opacity", !quote && "opacity-40")}>
        <div className="flex justify-between"><dt>Articles</dt><dd>{formatPrice(quote?.totals.subtotal ?? 0)}</dd></div>
        {Boolean(quote?.totals.discount) && <div className="flex justify-between text-success"><dt>Remise</dt><dd>-{formatPrice(quote!.totals.discount)}</dd></div>}
        <div className="flex justify-between"><dt>Livraison</dt><dd>{quote?.totals.shipping === 0 ? "Offerte" : formatPrice(quote?.totals.shipping ?? 0)}</dd></div>
        <div className="mt-1 flex items-baseline justify-between text-xl font-semibold"><dt>Total TTC</dt><dd>{formatPrice(quote?.totals.total ?? 0)}</dd></div>
      </dl>
    </>
  );
}

function Step({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="border-t py-7 first:border-t-0 first:pt-2">
      <h2 className="title mb-4 text-2xl">{title}</h2>
      {children}
    </section>
  );
}

export function Checkout({ methods, demo, refused }: { methods: CheckoutMethod[]; demo: boolean; refused: boolean }) {
  const { items, code } = useCart();
  const ready = useCartReady();
  const [methodId, setMethodId] = useState(methods[0]?.id ?? 0);
  const [state, action, pending] = useActionState(placeOrder, { ok: false, message: "" });
  const [fetched, setFetched] = useState<{ key: string; quote: Quote } | null>(null);
  const [failed, setFailed] = useState(false);
  const form = useRef<HTMLFormElement>(null);

  const cart = useMemo(() => JSON.stringify(items.map(({ variantId, quantity }) => ({ variantId, quantity }))), [items]);
  const key = `${cart}|${code?.code}|${methodId}`;
  const quote = fetched?.key === key ? fetched.quote : null;

  useEffect(() => {
    if (cart === "[]") return;
    let current = true;
    getQuote(JSON.parse(cart), code?.code ?? null, methodId)
      .then((next) => {
        if (!current) return;
        setFailed(false);
        setFetched({ key, quote: next });
        if (!next.codeValid) {
          setCartCode(null);
          toast.error("Ce code n'est plus actif, il a été retiré.");
        }
        if (next.adjusted) toast.warning("Le stock a changé, nous avons ajusté votre panier.");
        // Prix et quantités affichés s'alignent toujours sur ceux du serveur.
        const fresh = next.lines.map(({ variantId, quantity, slug, name, label, price, photo }) => ({ variantId, quantity, slug, name, label, price, photo }));
        const shown = items.map(({ variantId, quantity, price }) => [variantId, quantity, price]);
        if (JSON.stringify(shown) !== JSON.stringify(fresh.map(({ variantId, quantity, price }) => [variantId, quantity, price]))) replaceItems(fresh);
      })
      .catch(() => current && setFailed(true));
    return () => {
      current = false;
    };
  }, [cart, code, methodId, key, items]);

  useEffect(() => {
    if (state.message) form.current?.querySelector<HTMLElement>('[aria-invalid="true"], [role="alert"]')?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, [state]);

  if (!ready) {
    return (
      <div className="mx-auto grid min-h-svh max-w-6xl content-start gap-4 px-5 pt-6 md:pt-10" aria-busy>
        <h1 className="title mb-4 text-4xl md:text-5xl">Commande</h1>
        {["h-14", "h-12", "h-12", "h-12"].map((height, index) => <Skeleton key={index} className={height} />)}
      </div>
    );
  }
  if (items.length === 0) {
    return (
      <div className="shell py-16 text-center">
        <h1 className="title text-4xl">Votre panier est vide</h1>
        <p className="mt-3 mb-6 text-muted-foreground">Ajoutez une gousse ou deux, on s&apos;occupe du reste.</p>
        <Button asChild size="lg"><Link href="/boutique">Voir la boutique</Link></Button>
      </div>
    );
  }

  const errors = state.errors ?? {};
  // Envoi manuel : React viderait sinon les champs après une erreur.
  const submit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    startTransition(() => action(data));
  };

  return (
    <form ref={form} onSubmit={submit} noValidate className="mx-auto grid max-w-6xl px-5 pt-6 pb-16 md:grid-cols-[1.2fr_1fr] md:gap-16 md:pt-10">
      <div>
        <h1 className="title mb-4 text-4xl md:text-5xl">Commande</h1>
        {refused && <div className="mb-4"><FormMessage ok={false} message="Le paiement n'a pas abouti et rien n'a été débité. Votre panier est intact, vous pouvez réessayer." /></div>}

        <details className="group mb-2 rounded-lg bg-secondary px-4 md:hidden">
          <summary className="flex min-h-14 cursor-pointer list-none items-center gap-2 font-medium">
            Voir le panier <ChevronDown className="size-4 transition-transform group-open:rotate-180" />
            <span className="ml-auto text-lg font-semibold tabular-nums">{quote ? formatPrice(quote.totals.total) : "…"}</span>
          </summary>
          <div className="pb-4"><Summary quote={quote} /></div>
        </details>

        <Step title="Vous">
          <div className="grid gap-4">
            <Field label="E-mail" name="email" type="email" inputMode="email" autoComplete="email" enterKeyHint="next" required error={errors.email} hint="Pour la confirmation et le suivi du colis." />
            <div className="grid grid-cols-2 gap-3">
              <Field label="Prénom" name="first_name" autoComplete="given-name" enterKeyHint="next" required error={errors.first_name} />
              <Field label="Nom" name="last_name" autoComplete="family-name" enterKeyHint="next" required error={errors.last_name} />
            </div>
            <label className="flex min-h-11 items-center gap-3 text-[15px]">
              <Checkbox name="newsletter" className="size-5" /> Me prévenir des prochains arrivages de vanille
            </label>
          </div>
        </Step>

        <Step title="Adresse en France métropolitaine">
          <div className="grid gap-4">
            <AddressFields errors={errors} />
            <Field label="Téléphone" name="phone" type="tel" inputMode="tel" autoComplete="tel" error={errors.phone} hint="Sert uniquement au livreur, en cas de souci." />
          </div>
        </Step>

        <Step title="Livraison">
          <div className="grid gap-2" role="radiogroup" aria-label="Mode de livraison">
            {methods.map((method) => {
              const price = shippingPrice(method, (quote?.totals.subtotal ?? 0) - (quote?.totals.discount ?? 0));
              return (
                <label key={method.id} className={cn("flex min-h-16 cursor-pointer items-center gap-3 rounded-lg border px-4 py-3 has-focus-visible:outline-2 has-focus-visible:outline-ring", method.id === methodId ? "border-foreground bg-secondary ring-1 ring-foreground" : "border-input")}>
                  <input type="radio" name="shipping" value={method.id} checked={method.id === methodId} onChange={() => setMethodId(method.id)} className="size-5 accent-foreground" />
                  <span className="flex-1">
                    <span className="block font-semibold">{method.name}</span>
                    <span className="text-[15px] text-muted-foreground">{formatLongDate(method.from)}{method.to !== method.from && ` au ${formatLongDate(method.to)}`}</span>
                  </span>
                  <span className="font-semibold tabular-nums">{price === 0 ? "Offerte" : formatPrice(price)}</span>
                </label>
              );
            })}
          </div>
        </Step>

        <Step title="Paiement">
          <p className="mb-4 text-muted-foreground">{demo ? "Démonstration : l'écran suivant imite la page d'une banque. Aucune carte n'est demandée." : "Vous payez à l'étape suivante, sur la page sécurisée de notre prestataire."}</p>
          <Field label="Un mot pour nous" name="note" maxLength={500} error={errors.note} className="mb-5" />
          <input type="hidden" name="cart" value={cart} />
          <input type="hidden" name="code" value={code?.code ?? ""} />
          <input type="hidden" name="total" value={quote?.totals.total ?? ""} />
          {state.message && <div className="mb-4"><FormMessage {...state} /></div>}
          {failed && <div className="mb-4"><FormMessage ok={false} message="Le total n'a pas pu être calculé. Vérifiez votre connexion et rechargez la page." /></div>}
          <Button size="lg" className="h-15 w-full" disabled={pending || !quote}>
            {pending ? "Enregistrement…" : quote ? `Commander et payer ${formatPrice(quote.totals.total)}` : "Calcul du total…"}
          </Button>
          <p className="mt-3 text-sm text-muted-foreground">
            En commandant, vous acceptez les <Link href="/conditions" className="underline underline-offset-2">conditions de vente</Link>. La commande vous engage à la payer.
          </p>
        </Step>
      </div>
      <aside className="hidden md:block"><div className="sticky top-24 rounded-lg bg-secondary px-6 py-4"><Summary quote={quote} /></div></aside>
    </form>
  );
}
