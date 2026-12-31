"use client";

import { useEffect } from "react";
import { BadgeCheck } from "lucide-react";
import { applyCreatorCode } from "./visit-tracker";

/** Le code s'applique tout seul : personne n'a à le recopier. */
export function CreatorCode({ code, discountPct, name }: { code: string; discountPct: number; name: string }) {
  useEffect(() => {
    applyCreatorCode(code).catch(() => {});
  }, [code]);
  return (
    <p className="flex items-center justify-center gap-2 bg-secondary px-5 py-4 text-center font-medium">
      <BadgeCheck className="size-5 shrink-0 text-success" aria-hidden />
      {discountPct ? `Code ${code} déjà appliqué : -${discountPct} % sur tout le panier` : `Vous venez de la part de ${name}`}
    </p>
  );
}
