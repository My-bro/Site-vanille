import type { Metadata } from "next";
import { LegalPage, Todo } from "@/components/shop/legal";

export const metadata: Metadata = { title: "Confidentialité", alternates: { canonical: "/confidentialite" } };

// Décrit ce que fait réellement le code. À mettre à jour avec lui, et à faire valider par un professionnel.
export default function Privacy() {
  return (
    <LegalPage title="Confidentialité" intro="Nous gardons ce qu'il faut pour livrer vos commandes. Pas de publicité, pas de mesure d'audience, pas de revente de données.">
      <h2>Responsable</h2>
      <p><Todo>raison sociale, adresse et e-mail de contact</Todo></p>

      <h2>Ce que nous enregistrons</h2>
      <ul>
        <li><strong>Votre commande</strong> : nom, e-mail, adresse, téléphone si vous le donnez, message éventuel, articles et montants. Nécessaire pour exécuter la vente.</li>
        <li><strong>Les e-mails de commande</strong> que nous vous adressons, pour pouvoir vous répondre en cas de question.</li>
        <li><strong>Votre e-mail</strong>, si vous vous inscrivez aux nouvelles ou demandez à être prévenu d&apos;un retour en stock. Avec votre accord, retirable à tout moment. L&apos;alerte de stock est effacée une fois envoyée.</li>
        <li><strong>Un identifiant de notification</strong>, si vous activez le suivi du colis sur votre appareil. Vous pouvez le couper dans les réglages de votre navigateur.</li>
        <li><strong>Une empreinte de votre adresse IP</strong>, sur certains formulaires, pour bloquer les envois en masse. Elle sert de quelques minutes à une heure.</li>
      </ul>
      <p>Quand vous arrivez par le lien d&apos;un créateur, nous ajoutons un au nombre de visites du jour, sans rien noter sur vous. Si vous commandez avec son code, il est associé à la commande pour calculer sa commission. Le créateur ne reçoit pas vos coordonnées.</p>

      <h2>Sur votre appareil</h2>
      <p>Votre panier et le code d&apos;un créateur sont gardés dans la mémoire de votre navigateur. C&apos;est nécessaire au fonctionnement du panier. Le site ne dépose aucun cookie publicitaire ni de mesure d&apos;audience.</p>

      <h2>Qui d&apos;autre y a accès</h2>
      <ul>
        <li><strong>Cloudflare</strong> héberge le site et sa base de données.</li>
        <li><strong>Brevo</strong> envoie les e-mails.</li>
        <li><strong>Le transporteur</strong> reçoit le nom, l&apos;adresse et le téléphone pour livrer.</li>
        <li><strong>Le prestataire de paiement</strong> : <Todo>nom du prestataire</Todo>. Nous ne voyons jamais votre carte.</li>
        <li><strong>La Géoplateforme de l&apos;IGN</strong>, service public, reçoit l&apos;adresse que vous tapez afin de proposer des suggestions. L&apos;envoi se fait directement depuis votre navigateur.</li>
        <li><strong>Le service de notifications de votre navigateur</strong> (Apple, Google, Mozilla ou Microsoft) achemine les notifications, dont le contenu est chiffré.</li>
      </ul>

      <h2>Combien de temps</h2>
      <p>Les pièces comptables liées aux commandes sont conservées dix ans, comme la loi l&apos;exige. Votre inscription aux nouvelles est gardée jusqu&apos;à votre désinscription. Autres durées : <Todo>durées retenues pour les e-mails et les coordonnées clients</Todo>.</p>

      <h2>Vos droits</h2>
      <p>Vous pouvez demander à consulter, corriger, effacer ou récupérer vos données, ou vous opposer à leur usage : <Todo>e-mail de contact</Todo>. Vous pouvez aussi adresser une réclamation à la <a href="https://www.cnil.fr">CNIL</a>.</p>
    </LegalPage>
  );
}
