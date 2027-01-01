import Link from "next/link";
import { Search } from "lucide-react";
import { Empty, Page, StatusBadge } from "@/components/admin/ui";
import { all } from "@/lib/db";
import { formatDateTime, formatPrice, orderIdFromNumber, orderNumber } from "@/lib/format";
import type { Order } from "@/lib/orders";
import { requireAdmin } from "@/lib/security";
import { cn } from "@/lib/utils";

const filters = [
  { id: "a-traiter", label: "À traiter", where: "status IN ('paid', 'preparing')" },
  { id: "en-route", label: "En route", where: "status = 'shipped'" },
  { id: "attente", label: "Paiement attendu", where: "status = 'pending'" },
  { id: "toutes", label: "Toutes", where: "1 = 1" },
];

const PAGE = 30;

export default async function Orders({ searchParams }: PageProps<"/admin/commandes">) {
  await requireAdmin();
  const params = await searchParams;
  const query = String(params.q ?? "").trim();
  const page = Math.max(1, Number(params.page) || 1);
  const filter = filters.find((option) => option.id === params.etat) ?? filters[query ? 3 : 0];
  const like = `%${query.replace(/[%_\\]/g, "\\$&")}%`;
  const orders = await all<Order>(
    `SELECT * FROM orders WHERE ${filter.where}
     AND (?1 = '' OR id = ?2 OR email LIKE ?3 ESCAPE '\\' OR first_name || ' ' || last_name LIKE ?3 ESCAPE '\\')
     ORDER BY id DESC LIMIT ${PAGE + 1} OFFSET ?4`,
    query, orderIdFromNumber(query) || 0, like, (page - 1) * PAGE,
  );
  const link = (values: Record<string, string>) => `/admin/commandes?${new URLSearchParams({ etat: filter.id, ...(query && { q: query }), ...values })}`;
  return (
    <Page title="Commandes">
      <form className="relative mb-3">
        <Search className="absolute top-3.5 left-3.5 size-5 text-muted-foreground" aria-hidden />
        <input type="search" name="q" defaultValue={query} aria-label="Chercher une commande" placeholder="Numéro, nom ou e-mail" className="h-12 w-full rounded-md border border-input pr-3 pl-11 text-base" />
      </form>
      <nav className="rail -mx-4 mb-4 [scroll-padding-inline:1rem] gap-2 px-4" aria-label="États">
        {filters.map((option) => <Link key={option.id} href={link({ etat: option.id })} aria-current={option === filter ? "page" : undefined} className={cn("flex h-11 items-center rounded-md border px-4 font-medium", option === filter ? "border-foreground bg-foreground text-background" : "border-input")}>{option.label}</Link>)}
      </nav>
      {orders.length === 0 ? <Empty>{query ? `Aucune commande pour « ${query} ».` : filter.id === "a-traiter" ? "Rien à préparer pour l’instant." : "Aucune commande ici."}</Empty> : (
        <ul className="divide-y rounded-lg border">
          {orders.slice(0, PAGE).map((order) => (
            <li key={order.id}>
              <Link href={`/admin/commandes/${order.id}`} className="flex min-h-18 items-center gap-3 px-4 py-3">
                <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{orderNumber(order.id)} · {order.first_name} {order.last_name}</span><span className="text-sm text-muted-foreground">{formatDateTime(order.created_at)}, {order.city}</span></span>
                <span className="text-right"><span className="block font-semibold tabular-nums">{formatPrice(order.total)}</span><StatusBadge status={order.status} /></span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <div className="mt-4 flex justify-between">
        {page > 1 ? <Link className="flex min-h-11 items-center font-medium" href={link({ page: String(page - 1) })}>← Plus récentes</Link> : <span />}
        {orders.length > PAGE && <Link className="flex min-h-11 items-center font-medium" href={link({ page: String(page + 1) })}>Plus anciennes →</Link>}
      </div>
    </Page>
  );
}
