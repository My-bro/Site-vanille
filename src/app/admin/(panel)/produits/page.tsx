import Link from "next/link";
import { Plus } from "lucide-react";
import { Page } from "@/components/admin/ui";
import { Photo } from "@/components/photo";
import { Button } from "@/components/ui/button";
import { fromPrice, getAllProducts } from "@/lib/catalog";
import { formatPrice } from "@/lib/format";
import { requireAdmin } from "@/lib/security";

export default async function Products() {
  await requireAdmin();
  const products = await getAllProducts();
  return (
    <Page title="Produits" action={<Button asChild><Link href="/admin/produits/nouveau"><Plus /> Ajouter</Link></Button>}>
      <ul className="divide-y rounded-lg border">
        {products.map((product) => (
          <li key={product.id}>
            <Link href={`/admin/produits/${product.id}`} className="flex items-center gap-4 p-3">
              <Photo name={product.photos[0] ?? ""} alt="" sizes="56px" className="size-14 shrink-0 rounded-md" />
              <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{product.name}</span><span className="text-sm text-muted-foreground">{product.active ? `${product.variants.length} format${product.variants.length > 1 ? "s" : ""}, dès ${product.variants.length ? formatPrice(fromPrice(product)) : "–"}` : "Masqué"}</span></span>
              <span className="text-right text-sm text-muted-foreground"><strong className="block text-base text-foreground tabular-nums">{product.variants.reduce((sum, variant) => sum + variant.stock, 0)}</strong>en stock</span>
            </Link>
          </li>
        ))}
      </ul>
    </Page>
  );
}
