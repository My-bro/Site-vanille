import { Page, Panel } from "@/components/admin/ui";
import { first } from "@/lib/db";
import { getPaymentProvider, isDemoPayment } from "@/lib/payments";
import { requireAdmin } from "@/lib/security";

const options = [
  { name: "Stripe", text: "Carte, Apple Pay, Google Pay. Le plus simple à brancher." },
  { name: "PayPal", text: "Compte PayPal et paiement en plusieurs fois. Souvent proposé en plus de la carte." },
  { name: "Mollie", text: "Carte, Apple Pay et moyens de paiement européens." },
];

export default async function Payment() {
  await requireAdmin();
  const pending = (await first<{ count: number }>("SELECT COUNT(*) AS count FROM orders WHERE status = 'pending'"))!.count;
  return (
    <Page title="Paiement" back="/admin/plus">
      <Panel title="Prestataire actif">
        <p className="text-xl font-semibold">{getPaymentProvider().name}</p>
        <p className="mt-1 text-muted-foreground">{isDemoPayment() ? "Aucun argent ne circule. Le parcours complet se teste : paiement accepté, refusé, stock rendu." : "Les paiements sont réels."}</p>
        <p className="mt-3">{pending} commande{pending > 1 ? "s" : ""} en attente de paiement. Sans réponse, le stock est rendu au bout de deux heures.</p>
      </Panel>
      <Panel title="Prêts à recevoir">
        <ul className="divide-y">{options.map((option) => <li key={option.name} className="flex items-center justify-between gap-4 py-3"><span><strong>{option.name}</strong><span className="block text-[15px] text-muted-foreground">{option.text}</span></span><span className="rounded-sm bg-secondary px-2 py-1 text-sm font-medium whitespace-nowrap">Non relié</span></li>)}</ul>
      </Panel>
    </Page>
  );
}
