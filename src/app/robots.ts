import type { MetadataRoute } from "next";
import { isDemoPayment } from "@/lib/payments";
import { siteOrigin } from "@/lib/site";

export const dynamic = "force-dynamic";

/** Tant que le paiement est une démonstration, la boutique reste hors des moteurs de recherche. */
export default async function robots(): Promise<MetadataRoute.Robots> {
  if (isDemoPayment()) return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: { userAgent: "*", allow: "/", disallow: ["/admin", "/api/", "/commande", "/paiement-test/", "/suivi/"] },
    sitemap: `${await siteOrigin()}/sitemap.xml`,
  };
}
