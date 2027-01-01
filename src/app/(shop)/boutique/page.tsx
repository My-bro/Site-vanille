import type { Metadata } from "next";
import Link from "next/link";
import { ProductCard } from "@/components/shop/product-card";
import { getProducts } from "@/lib/catalog";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Boutique", description: "Gousses et extrait de vanille de Madagascar, et une sélection d’épices.", alternates: { canonical: "/boutique" } };

const shelves = [
  { id: undefined, label: "Tout", title: "La boutique" },
  { id: "vanille", label: "Vanille", title: "Vanille" },
  { id: "epices", label: "Épices", title: "Épices" },
];

export default async function Shop({ searchParams }: PageProps<"/boutique">) {
  const { rayon } = await searchParams;
  const shelf = shelves.find((candidate) => candidate.id === rayon) ?? shelves[0];
  const products = (await getProducts()).filter((product) => !shelf.id || product.category === shelf.id);
  return (
    <div className="shell pt-8 pb-20">
      <h1 className="title text-5xl md:text-7xl">{shelf.title}</h1>
      <nav aria-label="Rayons" className="under-header sticky top-16 z-20 -mx-5 mt-5 mb-6 flex gap-2 bg-background px-5 py-3">
        {shelves.map((option) => (
          <Link key={option.label} href={option.id ? `/boutique?rayon=${option.id}` : "/boutique"} scroll={false} aria-current={option === shelf ? "page" : undefined}
            className={cn("flex h-11 items-center rounded-md border px-5 font-medium", option === shelf ? "border-foreground bg-foreground text-background" : "border-input")}>{option.label}</Link>
        ))}
      </nav>
      <div className="grid grid-cols-2 gap-x-3 gap-y-9 md:grid-cols-4 md:gap-x-6 md:gap-y-12">
        {products.map((product, index) => <ProductCard key={product.id} product={product} priority={index < 4} sizes="(min-width: 768px) 25vw, 50vw" />)}
      </div>
    </div>
  );
}
