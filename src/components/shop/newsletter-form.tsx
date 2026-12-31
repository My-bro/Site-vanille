"use client";

import { useActionState } from "react";
import { subscribe } from "@/app/actions/shop";

export function NewsletterForm() {
  const [state, action, pending] = useActionState(subscribe, { ok: false, message: "" });
  if (state.ok) return <p role="status" className="font-semibold">{state.message}</p>;
  return (
    <form action={action} className="max-w-md" noValidate>
      <div className="flex rounded-lg bg-white p-1.5">
        <label htmlFor="newsletter-email" className="sr-only">Votre e-mail</label>
        <input id="newsletter-email" name="email" type="email" inputMode="email" autoComplete="email" required placeholder="Votre e-mail" className="min-w-0 flex-1 bg-transparent px-3 text-base text-foreground outline-none placeholder:text-muted-foreground" />
        <button disabled={pending} className="h-11 rounded-md bg-brown px-5 font-semibold text-white disabled:opacity-60">{pending ? "Envoi…" : "S'inscrire"}</button>
      </div>
      {state.message && <p role="alert" className="mt-2 text-sm font-medium">{state.message}</p>}
    </form>
  );
}
