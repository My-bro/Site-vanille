"use client";

import { startTransition, useActionState } from "react";
import { findOrder, withdraw, type FormState } from "@/app/actions/shop";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Field, FormMessage } from "./form";

const initial: FormState = { ok: false, message: "" };

const keepValues = (action: (data: FormData) => void) => (event: React.FormEvent<HTMLFormElement>) => {
  event.preventDefault();
  const data = new FormData(event.currentTarget);
  startTransition(() => action(data));
};

export function FindOrderForm() {
  const [state, action, pending] = useActionState(findOrder, initial);
  return (
    <form onSubmit={keepValues(action)} noValidate className="grid gap-4">
      <Field label="Numéro de commande" name="number" inputMode="numeric" required error={state.errors?.number} />
      <Field label="E-mail de la commande" name="email" type="email" inputMode="email" autoComplete="email" required error={state.errors?.email} />
      <FormMessage {...state} />
      <Button size="lg" disabled={pending}>{pending ? "Recherche…" : "Voir ma commande"}</Button>
    </form>
  );
}

export function WithdrawForm() {
  const [state, action, pending] = useActionState(withdraw, initial);
  if (state.ok) return <FormMessage {...state} />;
  return (
    <form onSubmit={keepValues(action)} noValidate className="grid gap-4">
      <Field label="Numéro de commande" name="number" inputMode="numeric" required error={state.errors?.number} />
      <Field label="E-mail de la commande" name="email" type="email" inputMode="email" autoComplete="email" required error={state.errors?.email} />
      <Field label="Nom et prénom" name="name" autoComplete="name" required error={state.errors?.name} />
      <div className="grid gap-1.5">
        <Label htmlFor="detail" className="text-[15px]">Articles concernés <span className="font-normal text-muted-foreground">(facultatif, sinon toute la commande)</span></Label>
        <Textarea id="detail" name="detail" rows={3} maxLength={1000} />
      </div>
      <FormMessage {...state} />
      <Button size="lg" disabled={pending}>{pending ? "Envoi…" : "Confirmer la rétractation"}</Button>
    </form>
  );
}
