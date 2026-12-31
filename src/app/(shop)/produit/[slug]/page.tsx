import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { BuyBox } from "@/components/shop/buy-box";
import { Details } from "@/components/shop/details";
import { Gallery } from "@/components/shop/gallery";
import { ProductCard } from "@/components/shop/product-card";
import { brand } from "@/lib/brand";
import { getProduct, getProducts, getShippingMethods } from "@/lib/catalog";
import { formatLongDate, formatPrice } from "@/lib/format";
import { photoUrl } from "@/lib/photo-url";
import { deliveryWindow } from "@/lib/pricing";
import { siteOrigin } from "@/lib/site";

export async function generateMetadata({ params }: PageProps<"/produit/[slug]">): Promise<Metadata> {
  const product = await getProduct((await params).slug);
  if (!product) return {};
  return {
    title: product.name,
    description: product.tagline,
    alternates: { canonical: `/produit/${product.slug}` },
    openGraph: { title: product.name, description: product.tagline, images: product.photos.slice(0, 1).map(photoUrl) },
  };
}

export default async function ProductPage({ params }: PageProps<"/produit/[slug]">) {
  const product = await getProduct((await params).slug);
  if (!product) notFound();
  const [methods, products, origin] = await Promise.all([getShippingMethods(), getProducts(), siteOrigin()]);
  const soonest = methods.map((method) => deliveryWindow(method)).sort((a, b) => a.from.localeCompare(b.from))[0];
  const related = products.filter((candidate) => candidate.id !== product.id).sort((a, b) => Number(b.category === product.category) - Number(a.category === product.category)).slice(0, 4);

  const structured = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.description,
    image: product.photos.map((photo) => origin + photoUrl(photo)),
    brand: { "@type": "Brand", name: brand.name },
    offers: product.variants.map((variant) => ({
      "@type": "Offer",
      name: variant.label,
      price: (variant.price / 100).toFixed(2),
      priceCurrency: "EUR",
      availability: `https://schema.org/${variant.stock > 0 ? "InStock" : "OutOfStock"}`,
      url: `${origin}/produit/${product.slug}`,
    })),
  };

  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(structured).replace(/</g, "\\u003c") }} />
      <div className="mx-auto grid max-w-7xl md:grid-cols-[1.15fr_1fr] md:gap-14 md:px-5 md:py-8">
        <div><Gallery photos={product.photos} name={product.name} /></div>
        <div className="px-5 pt-6 md:px-0 md:pt-4">
          <p className="mb-2 text-[15px] text-muted-foreground">{product.origin}</p>
          <h1 className="title text-4xl md:text-5xl">{product.name}</h1>
          <p className="mt-3 mb-6 text-lg leading-relaxed text-muted-foreground">{product.tagline}</p>
          <BuyBox
            product={{ slug: product.slug, name: product.name, photo: product.photos[0] ?? null }}
            variants={product.variants}
            delivery={soonest ? `Commandé aujourd'hui, livré dès le ${formatLongDate(soonest.from)}.` : ""}
          />
          <div className="mt-8">
            <Details
              open="Ce que vous recevez"
              items={[
                { title: "Ce que vous recevez", content: (
                  <>
                    <p className="mb-4">{product.description}</p>
                    <dl className="grid gap-2">
                      {product.specs.map(([label, value]) => <div key={label} className="flex justify-between gap-6 border-t pt-2"><dt>{label}</dt><dd className="text-right font-medium text-foreground">{value}</dd></div>)}
                    </dl>
                  </>
                ) },
                ...(product.usage ? [{ title: "Comment l'utiliser", content: product.usage }] : []),
                ...(product.storage ? [{ title: "Comment la garder", content: product.storage }] : []),
                { title: "Livraison et retours", content: (
                  <ul className="grid gap-2">
                    {methods.map((method) => <li key={method.id}>{method.name} : {formatPrice(method.price)}{method.free_from !== null && `, offert dès ${formatPrice(method.free_from)}`}</li>)}
                    <li>Un colis abîmé ou une erreur de notre part : nous renvoyons le produit.</li>
                  </ul>
                ) },
              ]}
            />
          </div>
        </div>
      </div>
      <section className="py-16">
        <h2 className="title shell mb-6 text-3xl md:text-4xl">À glisser dans le même colis</h2>
        <div className="rail shell gap-4 md:grid md:grid-cols-4 md:gap-6">
          {related.map((item) => <div key={item.id} className="w-[46vw] max-w-60 scroll-ml-5 md:w-auto md:max-w-none"><ProductCard product={item} sizes="(min-width: 768px) 25vw, 46vw" /></div>)}
        </div>
      </section>
    </>
  );
}
