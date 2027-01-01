import Link from "next/link";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="mx-auto flex min-h-svh max-w-md flex-col justify-center px-5 py-16">
      <h1 className="title text-5xl">Cette page n’existe pas</h1>
      <p className="mt-3 mb-8 text-muted-foreground">Le lien est peut-être ancien, ou le produit n’est plus en boutique.</p>
      <div className="grid gap-3">
        <Button asChild size="lg"><Link href="/boutique">Voir la boutique</Link></Button>
        <Button asChild size="lg" variant="outline"><Link href="/">Revenir à l’accueil</Link></Button>
      </div>
    </main>
  );
}
