import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Photo } from "@/components/photo";
import { CreatorCode } from "@/components/shop/creator-code";
import { ProductCard } from "@/components/shop/product-card";
import { StickyCta } from "@/components/shop/sticky-cta";
import { Story } from "@/components/shop/story";
import { Button } from "@/components/ui/button";
import { brand } from "@/lib/brand";
import { getCreatorBySlug, getProducts } from "@/lib/catalog";
import { photoUrl } from "@/lib/photo-url";

export async function generateMetadata({ params }: PageProps<"/c/[slug]">): Promise<Metadata> {
  const creator = await getCreatorBySlug((await params).slug);
  if (!creator) return {};
  return {
    title: `La sélection de ${creator.name}`,
    description: creator.headline,
    robots: { index: false },
    openGraph: { title: `La sélection de ${creator.name} chez ${brand.name}`, description: creator.headline, images: [photoUrl(creator.photo ?? "gousses-hero")] },
  };
}

export default async function CreatorPage({ params }: PageProps<"/c/[slug]">) {
  const creator = await getCreatorBySlug((await params).slug);
  if (!creator) notFound();
  const products = await getProducts();
  const picked = creator.picks.flatMap((slug) => products.find((product) => product.slug === slug) ?? []);
  const picks = picked.length ? picked : products.filter((product) => product.category === "vanille");
  const offer = creator.discount_pct ? `-${creator.discount_pct} % avec ${creator.code}` : `Code ${creator.code}`;

  return (
    <>
      <section className="relative isolate flex min-h-[calc(92svh-6.5rem)] flex-col justify-end overflow-hidden bg-primary text-white md:min-h-[40rem]">
        <Photo name={creator.photo ?? "gousses-hero"} priority sizes="100vw" className="absolute inset-0 -z-20 size-full" />
        <div className="absolute inset-0 -z-10 bg-linear-to-t from-[#1c0f09]/95 via-[#1c0f09]/35 to-transparent" />
        <div className="shell pt-40 pb-8 md:pb-16">
          {/* Mention exigée par la loi du 9 juin 2023 sur l'influence commerciale. */}
          <p className="mb-4 inline-block rounded-sm bg-white px-2.5 py-1 text-sm font-semibold text-foreground">Collaboration commerciale</p>
          <h1 className="title max-w-[14ch] text-[clamp(2.5rem,11vw,5.5rem)]">La sélection de {creator.name}</h1>
          {creator.headline && <p className="mt-4 max-w-lg text-lg text-white/85">{creator.headline}</p>}
          <Button asChild size="lg" variant="secondary" className="mt-6 bg-white max-md:w-full hover:bg-white/90"><a href="#selection">Voir la sélection</a></Button>
        </div>
      </section>
      <CreatorCode code={creator.code} discountPct={creator.discount_pct} name={creator.name} />
      <section id="selection" className="shell scroll-mt-16 py-12 md:py-20">
        {creator.message && (
          <figure className="mb-12 max-w-2xl">
            <blockquote className="title text-3xl leading-tight md:text-4xl">« {creator.message} »</blockquote>
            <figcaption className="mt-3 text-muted-foreground">{creator.name}</figcaption>
          </figure>
        )}
        <div className="grid grid-cols-2 gap-x-3 gap-y-9 md:grid-cols-4 md:gap-6">
          {picks.map((product) => <ProductCard key={product.id} product={product} sizes="(min-width: 768px) 25vw, 50vw" />)}
        </div>
        <Link href="/boutique" className="mt-10 inline-flex min-h-11 items-center font-semibold underline underline-offset-4">Voir toute la boutique, le code reste actif</Link>
      </section>
      <Story />
      <StickyCta href="#selection" label="Voir la sélection" note={offer} />
    </>
  );
}
