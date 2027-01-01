"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { House, Menu, ShoppingBag, Store, X } from "lucide-react";
import { ThemeToggle } from "@/components/theme-toggle";
import { Sheet, SheetClose, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { brand } from "@/lib/brand";
import { setCartOpen, useCart } from "@/lib/cart";
import { cn } from "@/lib/utils";

const links = [
  { href: "/boutique?rayon=vanille", label: "Vanille" },
  { href: "/boutique?rayon=epices", label: "Épices" },
  { href: "/vanille-de-madagascar", label: "Madagascar" },
];

const useCount = () => useCart().items.reduce((sum, item) => sum + item.quantity, 0);

function CartButton({ className }: { className?: string }) {
  const count = useCount();
  return (
    <button type="button" className={cn("relative grid size-11 place-items-center", className)} aria-label={count ? `Panier, ${count} article${count > 1 ? "s" : ""}` : "Panier"} onClick={() => setCartOpen(true)}>
      <ShoppingBag className="size-5.5" strokeWidth={1.75} />
      {count > 0 && <span key={count} className="pop absolute top-1 right-0.5 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-brown px-1 text-[11px] font-bold text-brown-foreground tabular-nums">{count}</span>}
    </button>
  );
}

export function Wordmark() {
  return (
    <Link href="/" className="flex min-h-11 items-center" aria-label={`${brand.name}, accueil`}>
      <span className="title pt-1 text-[1.75rem] font-normal whitespace-nowrap">{brand.name}</span>
    </Link>
  );
}

function MobileMenu() {
  const [open, setOpen] = useState(false);
  const row = "title flex min-h-16 items-center border-b text-3xl";
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger className="grid size-11 place-items-center md:hidden" aria-label="Ouvrir le menu"><Menu className="size-6" strokeWidth={1.75} /></SheetTrigger>
      <SheetContent side="left" showCloseButton={false} className="w-full gap-0 border-0 p-0 sm:max-w-md">
        <div className="flex h-16 items-center justify-between px-3">
          <SheetTitle className="sr-only">Menu</SheetTitle>
          <SheetDescription className="sr-only">Rayons et informations</SheetDescription>
          <SheetClose className="grid size-11 place-items-center" aria-label="Fermer le menu"><X className="size-6" strokeWidth={1.75} /></SheetClose>
        </div>
        <nav className="flex flex-1 flex-col px-5" onClick={(event) => (event.target as HTMLElement).closest("a") && setOpen(false)}>
          <Link href="/" className={row}>Accueil</Link>
          <Link href="/boutique" className={row}>Toute la boutique</Link>
          {links.map((link) => <Link key={link.href} href={link.href} className={row}>{link.label}</Link>)}
          <div className="mt-auto grid gap-1 pt-8 pb-safe text-muted-foreground">
            <ThemeToggle label className="justify-start" />
            <Link href="/suivi" className="flex min-h-11 items-center">Suivre ma commande</Link>
            <Link href="/livraison" className="flex min-h-11 items-center">Livraison et retours</Link>
          </div>
        </nav>
      </SheetContent>
    </Sheet>
  );
}

export function Header() {
  return (
    <header className="shop-header sticky top-0 z-40 border-b bg-background">
      <div className="shell grid h-16 grid-cols-[1fr_auto_1fr] items-center max-md:px-2">
        <MobileMenu />
        <nav className="hidden gap-8 md:flex">
          {links.map((link) => <Link key={link.href} href={link.href} className="py-3 font-medium underline-offset-8 hover:underline">{link.label}</Link>)}
        </nav>
        <Wordmark />
        <div className="flex justify-self-end">
          <ThemeToggle className="max-[359px]:hidden" />
          <CartButton />
        </div>
      </div>
    </header>
  );
}

/** Madagascar au trait, dans la même grille de 24 que les autres icônes. Contour : Natural Earth, domaine public. */
function Island({ className, strokeWidth }: { className?: string; strokeWidth?: number }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={Number(strokeWidth) > 2 ? 1.7 : 1.35} strokeLinejoin="round" aria-hidden className={cn(className, "-my-0.5 size-6.5")}>
      <path d="M8.4 14.3 8.7 13 7.9 10.2 8.6 8.2 11.5 7.9 13.6 6.1 13.4 4.4 14.7 4.1 15.3 2 17 7.1 16.6 7.9 15.8 7.3 16.1 9.2 12.4 21 9.6 22 8.1 21.1 7 17.1Z" />
    </svg>
  );
}

/** Barre du pouce : les quatre gestes les plus fréquents, en bas de l’écran, dans le flux (voir shell.tsx). Masquée seulement pendant la commande. */
export function TabBar() {
  const pathname = usePathname();
  const count = useCount();
  if (/^\/(commande|paiement-test)/.test(pathname)) return null;
  const tab = (active: boolean) => cn("flex flex-1 flex-col items-center gap-1 pt-2.5 pb-1.5 text-xs font-medium", active ? "text-foreground" : "text-muted-foreground");
  const items = [
    { href: "/", label: "Accueil", icon: House, active: pathname === "/" },
    { href: "/boutique", label: "Boutique", icon: Store, active: /^\/(boutique|produit)/.test(pathname) },
    { href: "/vanille-de-madagascar", label: "Madagascar", icon: Island, active: pathname === "/vanille-de-madagascar" },
  ];
  return (
    <nav aria-label="Navigation principale" className="relative z-40 flex h-(--tab-bar) shrink-0 border-t bg-background pb-[env(safe-area-inset-bottom)] md:hidden">
      {items.map(({ href, label, icon: Icon, active }) => (
        <Link key={href} href={href} className={tab(active)} aria-current={active ? "page" : undefined}>
          <Icon className="size-5.5" strokeWidth={active ? 2.25 : 1.75} />
          {label}
        </Link>
      ))}
      <button type="button" className={tab(false)} onClick={() => setCartOpen(true)}>
        <span className="relative">
          <ShoppingBag className="size-5.5" strokeWidth={1.75} />
          {count > 0 && <span key={count} className="pop absolute -top-1.5 -right-2.5 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-brown px-1 text-[11px] font-bold text-brown-foreground tabular-nums">{count}</span>}
        </span>
        Panier
      </button>
    </nav>
  );
}
