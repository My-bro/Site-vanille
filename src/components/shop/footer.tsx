import Link from "next/link";
import { brand } from "@/lib/brand";
import { NewsletterForm } from "./newsletter-form";

const columns = [
  { title: "Boutique", links: [["Vanille", "/boutique?rayon=vanille"], ["Épices", "/boutique?rayon=epices"], ["La vanille de Madagascar", "/vanille-de-madagascar"]] },
  { title: "Commande", links: [["Suivre ma commande", "/suivi"], ["Livraison et retours", "/livraison"], ["Renoncer au contrat ici", "/retractation"]] },
  { title: "Informations", links: [["Conditions de vente", "/conditions"], ["Mentions légales", "/mentions-legales"], ["Confidentialité", "/confidentialite"], ["Crédits photos", "/credits"]] },
];

export function Footer() {
  return (
    <footer className="bg-panel text-white max-md:pb-24 max-md:[body:has([data-buy-bar])_&]:pb-40">
      <div className="shell grid grid-cols-1 gap-12 py-16 md:grid-cols-[1.2fr_2fr]">
        <div>
          <p className="title mb-3 text-3xl">Prévenus au prochain arrivage</p>
          <p className="mb-5 max-w-sm text-white/75">Un e-mail quand un lot de vanille arrive, quelques idées de cuisine, rien d’autre.</p>
          <NewsletterForm />
        </div>
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 md:grid-cols-3">
          {columns.map((column) => (
            <div key={column.title}>
              <p className="mb-2 font-semibold">{column.title}</p>
              {column.links.map(([label, href]) => (
                <Link key={href} href={href} className="flex min-h-11 items-center text-white/75 underline-offset-4 hover:text-white hover:underline">{label}</Link>
              ))}
            </div>
          ))}
        </div>
      </div>
      <p className="shell border-t border-white/15 py-6 text-sm text-white/75">© {new Date().getFullYear()} {brand.name}</p>
    </footer>
  );
}
