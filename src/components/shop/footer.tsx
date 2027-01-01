import Link from "next/link";
import { brand } from "@/lib/brand";
import { NewsletterForm } from "./newsletter-form";

/** Les rayons sont déjà dans la barre du bas et le menu : ici, seulement ce qu'on vient chercher en bas de page. */
const help = [["Suivre ma commande", "/suivi"], ["Livraison et retours", "/livraison"], ["Renoncer au contrat ici", "/retractation"]];
const legal = [["Conditions de vente", "/conditions"], ["Mentions légales", "/mentions-legales"], ["Confidentialité", "/confidentialite"], ["Crédits", "/credits"]];

export function Footer() {
  return (
    <footer className="bg-panel text-white">
      <div className="shell grid gap-6 pt-10 md:grid-cols-[minmax(0,24rem)_auto] md:items-end md:justify-between md:gap-12 md:pt-12">
        <NewsletterForm />
        <nav aria-label="Aide" className="flex flex-wrap gap-x-7">
          {help.map(([label, href]) => <Link key={href} href={href} className="flex min-h-11 items-center underline-offset-4 hover:underline">{label}</Link>)}
        </nav>
      </div>
      <div className="shell pt-5 pb-4 md:pt-8 md:pb-6">
        <div className="flex flex-wrap items-center gap-x-5 border-t border-white/15 pt-3 text-sm text-white/75 md:gap-x-7">
          <p className="title text-2xl text-white max-md:w-full md:mr-auto">{brand.name}</p>
          <nav aria-label="Informations légales" className="flex flex-wrap gap-x-5 md:gap-x-7">
            {legal.map(([label, href]) => <Link key={href} href={href} className="flex min-h-11 items-center underline-offset-4 hover:text-white hover:underline">{label}</Link>)}
          </nav>
        </div>
      </div>
    </footer>
  );
}
