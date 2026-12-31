import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, Todo } from "@/components/shop/legal";
import { getShippingMethods } from "@/lib/catalog";
import { formatLongDate, formatPrice } from "@/lib/format";
import { deliveryWindow } from "@/lib/pricing";

export const metadata: Metadata = { title: "Livraison et retours", alternates: { canonical: "/livraison" } };

export default async function Delivery() {
  const methods = await getShippingMethods();
  return (
    <LegalPage title="Livraison et retours" intro="Nous livrons en France métropolitaine.">
      <h2>Modes et tarifs</h2>
      <div className="divide-y border-y">
        {methods.map((method) => {
          const { from, to } = deliveryWindow(method);
          return (
            <div key={method.id} className="flex items-baseline justify-between gap-6 py-4">
              <div>
                <strong className="block">{method.name}</strong>
                <span className="text-muted-foreground">Commandé aujourd&apos;hui, reçu entre le {formatLongDate(from)} et le {formatLongDate(to)}</span>
              </div>
              <div className="text-right whitespace-nowrap">
                <span className="block font-semibold tabular-nums">{formatPrice(method.price)}</span>
                {method.free_from !== null && <span className="text-[15px] text-muted-foreground">Offerte dès {formatPrice(method.free_from)}</span>}
              </div>
            </div>
          );
        })}
      </div>
      <p className="mt-3 text-muted-foreground">Dates calculées en jours ouvrés, hors week-ends et jours fériés.</p>

      <h2>Suivre un colis</h2>
      <p>Le lien de suivi se trouve dans l&apos;e-mail de confirmation. Vous pouvez aussi retrouver votre commande avec son numéro et votre e-mail, sur la page <Link href="/suivi">Suivre ma commande</Link>.</p>

      <h2>Colis abîmé, perdu ou incomplet</h2>
      <p>Écrivez-nous avec le numéro de commande et une photo si possible : <Todo>adresse e-mail de contact</Todo>. Nous renvoyons le produit ou vous remboursons.</p>

      <h2>Changer d&apos;avis</h2>
      <p>Vous avez 14 jours après la réception pour renoncer à votre achat, sans donner de raison. Les produits scellés doivent ne pas avoir été ouverts, pour des raisons d&apos;hygiène.</p>
      <p><Link href="/retractation">Renoncer au contrat ici</Link></p>
    </LegalPage>
  );
}
