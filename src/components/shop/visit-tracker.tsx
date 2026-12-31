"use client";

import { useEffect } from "react";
import { toast } from "sonner";
import { Toaster } from "@/components/ui/sonner";
import { setCartCode } from "@/lib/cart";

const SEEN = "createur-vu";

/** Applique le code d’un créateur et compte la visite, une fois par session. */
export async function applyCreatorCode(code: string) {
  if (sessionStorage.getItem(SEEN) === code) return;
  sessionStorage.setItem(SEEN, code);
  const response = await fetch("/api/visite", { method: "POST", body: code });
  if (!response.ok) return sessionStorage.removeItem(SEEN);
  const creator: { code: string; discountPct: number } = await response.json();
  setCartCode(creator);
  if (creator.discountPct) toast.success(`Code ${creator.code} appliqué : -${creator.discountPct} % au panier`);
}

/** Tout lien du site suivi de ?code=NOM fonctionne, pas seulement la page du créateur. */
export function VisitTracker() {
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get("code");
    if (code) applyCreatorCode(code.toUpperCase()).catch(() => {});
  }, []);
  return <Toaster position="top-center" />;
}
