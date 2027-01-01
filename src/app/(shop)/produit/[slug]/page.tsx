import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Photo } from "@/components/photo";
import { BuyBox } from "@/components/shop/buy-box";
import { Details } from "@/components/shop/details";
import { Gallery } from "@/components/shop/gallery";
import { PodScale } from "@/components/shop/pod-scale";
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
      <div className="mx-auto grid max-w-[90rem] md:grid-cols-[1.35fr_1fr] md:gap-12 md:px-5 md:pt-5 lg:gap-20">
        <Gallery photos={product.photos} name={product.name} />
        <div className="px-5 pt-7 md:sticky md:top-16 md:self-start md:px-0 md:py-8">
          <p className="mb-3 text-[15px] text-muted-foreground">{product.origin}</p>
          <h1 className="title text-5xl lg:text-6xl">{product.name}</h1>
          <p className="mt-4 mb-7 text-lg leading-relaxed text-muted-foreground">{product.tagline}</p>
          <BuyBox
            product={{ slug: product.slug, name: product.name, photo: product.photos[0] ?? null }}
            variants={product.variants}
            delivery={soonest ? `Commandé aujourd’hui, livré dès le ${formatLongDate(soonest.from)}.` : ""}
          />
          <div className="mt-8">
            <Details
              items={[
                { title: "Livraison et retours", content: (
                  <ul className="grid gap-2">
                    {methods.map((method) => <li key={method.id}>{method.name} : {formatPrice(method.price)}{method.free_from !== null && `, offert dès ${formatPrice(method.free_from)}`}</li>)}
                    <li>Un colis abîmé ou une erreur de notre part : nous renvoyons le produit.</li>
                    <li><Link href="/livraison" className="underline underline-offset-4">Tout sur la livraison et les retours</Link></li>
                  </ul>
                ) },
                ...(product.storage ? [{ title: "Comment la garder", content: product.storage }] : []),
              ]}
            />
          </div>
        </div>
      </div>

      <section className="shell grid gap-10 py-16 md:grid-cols-2 md:gap-20 md:py-32">
        <div>
          <h2 className="title text-4xl md:text-6xl">Ce que vous recevez</h2>
          <p className="mt-5 max-w-lg text-lg leading-relaxed text-muted-foreground">{product.description}</p>
        </div>
        <div>
          <dl>
            {product.specs.map(([label, value]) => <div key={label} className="flex justify-between gap-6 border-t py-3.5"><dt className="text-muted-foreground">{label}</dt><dd className="text-right">{value}</dd></div>)}
          </dl>
          <PodScale specs={product.specs} />
        </div>
      </section>

      {product.usage && (
        <section className="grid bg-stage-2 md:grid-cols-2">
          <Photo name={product.category === "vanille" ? "creme-brulee" : (product.photos[0] ?? "")} sizes="(min-width: 768px) 50vw, 100vw" className="aspect-[4/5] w-full md:aspect-auto md:h-full md:max-h-[46rem]" />
          <div className="flex flex-col justify-center px-5 py-12 md:p-16">
            <h2 className="title text-4xl md:text-6xl">En cuisine</h2>
            <p className="mt-5 max-w-lg text-lg leading-relaxed">{product.usage}</p>
          </div>
        </section>
      )}

      <section className="py-16 md:py-32">
        <h2 className="title shell mb-8 text-4xl md:mb-12 md:text-6xl">À glisser dans le même colis</h2>
        <div className="rail shell gap-4 md:grid md:grid-cols-4 md:gap-6">
          {related.map((item) => <div key={item.id} className="w-[46vw] max-w-60 md:w-auto md:max-w-none"><ProductCard product={item} sizes="(min-width: 768px) 25vw, 46vw" /></div>)}
        </div>
      </section>
    </>
  );
}
