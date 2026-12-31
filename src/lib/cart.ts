"use client";

import { useSyncExternalStore } from "react";
import { MAX_QUANTITY } from "./pricing";

export type CartItem = { variantId: number; quantity: number; slug: string; name: string; label: string; price: number; photo: string | null };
export type CartCode = { code: string; discountPct: number };
type Cart = { items: CartItem[]; code: CartCode | null };

const KEY = "panier";
const EMPTY: Cart = { items: [], code: null };
const listeners = new Set<() => void>();
let cart: Cart | null = null;
let open = false;

function read(): Cart {
  if (cart) return cart;
  try {
    cart = { ...EMPTY, ...JSON.parse(localStorage.getItem(KEY) ?? "{}") };
  } catch {
    cart = EMPTY;
  }
  return cart!;
}

const emit = () => listeners.forEach((listener) => listener());

function write(next: Cart) {
  cart = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Navigation privée : le panier vit le temps de la page.
  }
  emit();
}

function listen(listener: () => void) {
  listeners.add(listener);
  // Garde plusieurs onglets d'accord entre eux.
  const onStorage = (event: StorageEvent) => {
    if (event.key !== KEY) return;
    cart = null;
    listener();
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener("storage", onStorage);
  };
}

export const useCart = () => useSyncExternalStore(listen, read, () => EMPTY);
/** Faux tant que la page vient du serveur, qui ne connaît pas le panier. */
export const useCartReady = () => useSyncExternalStore(listen, () => true, () => false);
export const useCartOpen = () => useSyncExternalStore(listen, () => open, () => false);

export const setCartOpen = (value: boolean) => {
  open = value;
  emit();
};

export function addToCart(item: Omit<CartItem, "quantity">, quantity = 1) {
  const { items, code } = read();
  const existing = items.find((line) => line.variantId === item.variantId);
  write({
    code,
    items: existing
      ? items.map((line) => (line === existing ? { ...line, ...item, quantity: Math.min(line.quantity + quantity, MAX_QUANTITY) } : line))
      : [...items, { ...item, quantity }],
  });
  navigator.vibrate?.(12);
  setCartOpen(true);
}

export function setQuantity(variantId: number, quantity: number) {
  const { items, code } = read();
  write({
    code,
    items: quantity < 1
      ? items.filter((line) => line.variantId !== variantId)
      : items.map((line) => (line.variantId === variantId ? { ...line, quantity: Math.min(quantity, MAX_QUANTITY) } : line)),
  });
}

export const replaceItems = (items: CartItem[]) => write({ ...read(), items });
export const setCartCode = (code: CartCode | null) => write({ ...read(), code });
export const clearCart = () => write(EMPTY);
