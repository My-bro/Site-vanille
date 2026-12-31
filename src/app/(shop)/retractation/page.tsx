import type { Metadata } from "next";
import { WithdrawForm } from "@/components/shop/lookup-forms";

export const metadata: Metadata = { title: "Renoncer au contrat" };

export default function Withdrawal() {
  return (
    <div className="mx-auto max-w-md px-5 py-12">
      <h1 className="title text-4xl">Renoncer au contrat</h1>
      <p className="mt-3 mb-6 text-muted-foreground">Vous avez 14 jours après la réception pour changer d&apos;avis, sans motif, tant que les produits scellés n&apos;ont pas été ouverts. Un accusé de réception vous est envoyé aussitôt.</p>
      <WithdrawForm />
    </div>
  );
}
