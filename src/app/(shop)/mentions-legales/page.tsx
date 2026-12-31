import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage, Todo } from "@/components/shop/legal";

export const metadata: Metadata = { title: "Mentions légales", alternates: { canonical: "/mentions-legales" } };

// À compléter avec les données de l'entreprise, puis à faire valider par un professionnel.
export default function LegalNotice() {
  return (
    <LegalPage title="Mentions légales">
      <h2>Éditeur</h2>
      <ul>
        <li><Todo>raison sociale et forme juridique</Todo></li>
        <li><Todo>montant du capital social, pour une société</Todo></li>
        <li><Todo>adresse du siège</Todo></li>
        <li><Todo>numéro SIREN et ville d&apos;immatriculation</Todo></li>
        <li><Todo>numéro de TVA intracommunautaire</Todo></li>
        <li><Todo>e-mail et téléphone</Todo></li>
        <li><Todo>nom du directeur de la publication</Todo></li>
      </ul>

      <h2>Hébergeur</h2>
      <p>Cloudflare, Inc., 101 Townsend Street, San Francisco, CA 94107, États-Unis. <a href="https://www.cloudflare.com">cloudflare.com</a></p>

      <h2>Photos</h2>
      <p>Les auteurs et les licences des photographies sont listés sur la page <Link href="/credits">Crédits photos</Link>.</p>
    </LegalPage>
  );
}
