import Link from "next/link";
import { Dots } from "@/components/dots";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-svh max-w-md flex-col justify-center px-5 py-16">
      <Dots text="404" className="h-20 self-start text-brown" />
      <h1 className="title mt-8 text-4xl">Cette page n&apos;existe pas</h1>
      <p className="mt-3 mb-8 text-muted-foreground">Le lien est peut-être ancien, ou le produit n&apos;est plus en boutique.</p>
      <div className="grid gap-3">
        <Button asChild size="lg"><Link href="/boutique">Voir la boutique</Link></Button>
        <Button asChild size="lg" variant="outline"><Link href="/">Revenir à l&apos;accueil</Link></Button>
      </div>
    </main>
  );
}
