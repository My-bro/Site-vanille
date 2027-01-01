"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ChartNoAxesColumn, Ellipsis, Package, ReceiptText, Users } from "lucide-react";
import { brand } from "@/lib/brand";
import { cn } from "@/lib/utils";

const items = [
  { href: "/admin", label: "Accueil", icon: ChartNoAxesColumn },
  { href: "/admin/commandes", label: "Commandes", icon: ReceiptText },
  { href: "/admin/produits", label: "Produits", icon: Package },
  { href: "/admin/createurs", label: "Créateurs", icon: Users },
  { href: "/admin/plus", label: "Plus", icon: Ellipsis },
];

/** En bas sous le pouce sur téléphone, en colonne sur grand écran. */
export function AdminNav({ todo, unread }: { todo: number; unread: number }) {
  const pathname = usePathname();
  return (
    <nav aria-label="Administration" className="fixed inset-x-0 bottom-0 z-40 flex border-t bg-background pb-[env(safe-area-inset-bottom)] md:inset-x-auto md:inset-y-0 md:left-0 md:w-56 md:flex-col md:gap-1 md:border-t-0 md:border-r md:p-3">
      <p className="title hidden px-3 py-4 text-xl md:block">{brand.name}</p>
      {items.map(({ href, label, icon: Icon }) => {
        const active = href === "/admin" ? pathname === href : pathname.startsWith(href);
        const badge = label === "Commandes" ? todo : label === "Plus" ? unread : 0;
        return (
          <Link key={href} href={href} aria-current={active ? "page" : undefined}
            className={cn("flex flex-1 flex-col items-center gap-1 pt-2.5 pb-1.5 text-xs font-medium md:h-11 md:flex-none md:flex-row md:gap-3 md:rounded-md md:px-3 md:py-0 md:text-[15px]", active ? "text-foreground md:bg-secondary" : "text-muted-foreground")}>
            <span className="relative">
              <Icon className="size-5.5" strokeWidth={active ? 2.25 : 1.75} />
              {badge > 0 && <span className="absolute -top-1.5 -right-3 grid h-4.5 min-w-4.5 place-items-center rounded-full bg-brown px-1 text-[11px] font-bold text-brown-foreground tabular-nums">{badge}</span>}
            </span>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
