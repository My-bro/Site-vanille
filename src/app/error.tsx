"use client";

import { useEffect } from "react";
import { Button } from "@/components/ui/button";

export default function ErrorPage({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => console.error(error), [error]);
  return (
    <main className="mx-auto flex min-h-[70svh] max-w-md flex-col justify-center px-5 py-16">
      <h1 className="title text-4xl">La page n&apos;a pas pu s&apos;afficher</h1>
      <p className="mt-3 mb-8 text-muted-foreground">Le problème vient de chez nous. Votre panier est intact, réessayez dans un instant.</p>
      <div className="grid gap-3">
        <Button size="lg" onClick={retry}>Réessayer</Button>
        {/* Un lien simple recharge tout, même si l'application est bloquée. */}
        {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
        <Button asChild size="lg" variant="outline"><a href="/">Revenir à l&apos;accueil</a></Button>
      </div>
      {error.digest && <p className="mt-6 text-sm text-muted-foreground">Référence : {error.digest}</p>}
    </main>
  );
}
