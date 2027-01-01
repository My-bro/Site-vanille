import Link from "next/link";
import { brand } from "@/lib/brand";
import { NewsletterForm } from "./newsletter-form";

/** Les rayons sont déjà dans la barre du bas et le menu : ici, seulement ce qu'on vient chercher en bas de page. */
const help = [["Suivre ma commande", "/suivi"], ["Livraison et retours", "/livraison"], ["Renoncer au contrat ici", "/retractation"]];
const legal = [["Conditions de vente", "/conditions"], ["Mentions légales", "/mentions-legales"], ["Confidentialité", "/confidentialite"], ["Crédits", "/credits"]];

export function Footer() {
  return (
    <footer className="overflow-hidden bg-panel text-white">
      <div className="shell grid gap-10 pt-16 md:grid-cols-2 md:gap-16 md:pt-28">
        <div className="max-w-md"><NewsletterForm /></div>
        <nav aria-label="Aide" className="md:justify-self-end">
          {help.map(([label, href]) => <Link key={href} href={href} className="flex min-h-11 items-center text-lg underline-offset-4 hover:underline">{label}</Link>)}
        </nav>
      </div>
      <p aria-hidden className="title mt-12 text-center text-[17.4vw] leading-[0.9] whitespace-nowrap text-white/95 md:mt-24">{brand.name}</p>
      <nav aria-label="Informations légales" className="shell flex flex-wrap justify-between gap-x-5 pt-4 pb-4 text-sm text-white/75 md:justify-start md:gap-x-8 md:pb-8">
        {legal.map(([label, href]) => <Link key={href} href={href} className="flex min-h-11 items-center underline-offset-4 hover:text-white hover:underline">{label}</Link>)}
      </nav>
    </footer>
  );
}
