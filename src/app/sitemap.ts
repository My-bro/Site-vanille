import type { MetadataRoute } from "next";
import { getProducts } from "@/lib/catalog";
import { siteOrigin } from "@/lib/site";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [origin, products] = await Promise.all([siteOrigin(), getProducts()]);
  const paths = ["/", "/boutique", "/vanille-de-madagascar", ...products.map((product) => `/produit/${product.slug}`), "/livraison", "/conditions", "/mentions-legales", "/confidentialite"];
  return paths.map((path) => ({ url: origin + path }));
}
