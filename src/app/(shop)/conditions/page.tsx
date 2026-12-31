import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, Todo } from "@/components/shop/legal";
import { brand } from "@/lib/brand";

export const metadata: Metadata = { title: "Conditions de vente", alternates: { canonical: "/conditions" } };

// Texte de départ, rédigé d'après le fonctionnement du site. À faire valider par un professionnel avant l'ouverture.
export default function Terms() {
  return (
    <LegalPage title="Conditions de vente" intro={`Elles s'appliquent à toute commande passée sur le site ${brand.name} par un particulier.`}>
      <h2>Le vendeur</h2>
      <p><Todo>raison sociale, forme juridique, adresse du siège, numéro SIREN, e-mail et téléphone</Todo></p>

      <h2>Les produits</h2>
      <p>Chaque fiche indique le poids net, l&apos;origine et le prix au kilo. La vanille et les épices sont des produits naturels : la taille, la couleur et l&apos;aspect peuvent varier légèrement d&apos;un lot à l&apos;autre.</p>

      <h2>Les prix</h2>
      <p>Les prix sont en euros, toutes taxes comprises, hors livraison. Les frais de livraison et le total sont affichés avant le paiement. Le prix appliqué est celui affiché au moment de la commande.</p>
      <p>Un code de réduction s&apos;applique aux articles, pas à la livraison. Un seul code est accepté par commande.</p>

      <h2>La commande et le paiement</h2>
      <p>La vente est conclue lorsque le paiement est accepté. Un e-mail de confirmation reprend le détail de la commande. Une commande non payée est annulée au bout de deux heures.</p>
      <p>Prestataire de paiement : <Todo>nom du prestataire</Todo>. Vos coordonnées bancaires ne passent jamais par notre site.</p>

      <h2>La livraison</h2>
      <p>Nous livrons en France métropolitaine, à l&apos;adresse indiquée à la commande. Les délais et les tarifs figurent sur la page <Link href="/livraison">Livraison et retours</Link>. Si un colis n&apos;arrive pas à la date prévue, vous pouvez nous demander de le livrer dans un délai supplémentaire raisonnable puis, à défaut, annuler la commande et être remboursé.</p>

      <h2>Le droit de rétractation</h2>
      <p>Vous disposez de 14 jours après la réception pour renoncer à votre achat, sans motif. Utilisez le formulaire <Link href="/retractation">Renoncer au contrat ici</Link> : un accusé de réception vous est envoyé aussitôt par e-mail.</p>
      <p>Renvoyez ensuite les produits dans les 14 jours. Les frais de retour sont à votre charge. Nous remboursons les articles et la livraison standard dans les 14 jours suivant votre demande ; ce remboursement peut attendre la réception du colis ou la preuve de son envoi.</p>
      <p>Ce droit ne s&apos;applique pas aux produits scellés que vous avez ouverts et qui ne peuvent être renvoyés pour des raisons d&apos;hygiène (article L221-28 du Code de la consommation).</p>

      <h2>Les garanties</h2>
      <p>Vous bénéficiez de la garantie légale de conformité (articles L217-3 et suivants du Code de la consommation) et de la garantie des vices cachés (articles 1641 et suivants du Code civil). Pour un produit non conforme, vous pouvez demander son remplacement ou, si ce n&apos;est pas possible, son remboursement.</p>

      <h2>Un désaccord</h2>
      <p>Écrivez-nous d&apos;abord : <Todo>adresse e-mail de contact</Todo>. Si nous ne trouvons pas de solution, vous pouvez saisir gratuitement le médiateur de la consommation : <Todo>nom, adresse et site du médiateur choisi</Todo>.</p>
      <p>Ces conditions sont soumises au droit français.</p>
      <p className="text-muted-foreground">Version du <Todo>date de mise en ligne</Todo></p>
    </LegalPage>
  );
}
