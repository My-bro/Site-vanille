"use client";

import { Plus } from "lucide-react";
import { addToCart, type CartItem } from "@/lib/cart";

export function QuickAdd({ item }: { item: Omit<CartItem, "quantity"> }) {
  return (
    <button type="button" onClick={() => addToCart(item)} aria-label={`Ajouter ${item.name}, ${item.label}, au panier`} className="grid size-11 place-items-center rounded-md bg-white text-ink shadow-[0_0_0_1px_rgb(43_24_16/0.12)] transition-transform active:scale-90">
      <Plus className="size-5" strokeWidth={1.5} />
    </button>
  );
}
