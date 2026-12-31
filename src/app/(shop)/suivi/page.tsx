import type { Metadata } from "next";
import { FindOrderForm } from "@/components/shop/lookup-forms";

export const metadata: Metadata = { title: "Suivre ma commande" };

export default function Find() {
  return (
    <div className="mx-auto max-w-md px-5 py-12">
      <h1 className="title text-4xl">Suivre ma commande</h1>
      <p className="mt-3 mb-6 text-muted-foreground">Le numéro figure dans l&apos;e-mail de confirmation.</p>
      <FindOrderForm />
    </div>
  );
}
