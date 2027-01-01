"use client";

import { useActionState } from "react";
import { ArrowRight } from "lucide-react";
import { subscribe } from "@/app/actions/shop";

/** Une ligne, une flèche : le libellé visible dit à quoi sert l'e-mail. */
export function NewsletterForm() {
  const [state, action, pending] = useActionState(subscribe, { ok: false, message: "" });
  if (state.ok) return <p role="status" className="text-lg">{state.message}</p>;
  return (
    <form action={action} noValidate>
      <label htmlFor="newsletter-email" className="title block text-3xl md:text-4xl">Prévenus au prochain arrivage</label>
      <div className="mt-4 flex border-b border-white/40 transition-colors focus-within:border-white">
        <input id="newsletter-email" name="email" type="email" inputMode="email" autoComplete="email" required placeholder="Votre e-mail" className="h-12 min-w-0 flex-1 bg-transparent text-base text-white outline-none placeholder:text-white/65" />
        <button disabled={pending} aria-label="S’inscrire" className="grid size-12 place-items-center transition-transform hover:translate-x-1 disabled:opacity-50"><ArrowRight className="size-5" strokeWidth={1.5} /></button>
      </div>
      {state.message && <p role="alert" className="mt-2 text-sm font-medium">{state.message}</p>}
    </form>
  );
}
