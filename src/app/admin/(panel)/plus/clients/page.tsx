import { Empty, Page, Panel } from "@/components/admin/ui";
import { all } from "@/lib/db";
import { formatPrice, formatShortDate } from "@/lib/format";
import { requireAdmin } from "@/lib/security";
import { SOLD } from "@/lib/status";

export default async function Customers() {
  await requireAdmin();
  const [customers, subscribers] = await Promise.all([
    all<{ email: string; name: string; orders: number; total: number; last: string }>(
      `SELECT email, first_name || ' ' || last_name AS name, COUNT(*) AS orders, SUM(total) AS total, MAX(created_at) AS last
       FROM orders WHERE status IN ${SOLD} GROUP BY email ORDER BY total DESC LIMIT 100`),
    all<{ email: string; created_at: string }>("SELECT email, created_at FROM subscribers ORDER BY created_at DESC LIMIT 100"),
  ]);
  return (
    <Page title="Clients" back="/admin/plus">
      <Panel title="Acheteurs">{customers.length === 0 ? <Empty>Vos acheteurs apparaîtront ici.</Empty> : <ul className="divide-y">{customers.map((customer) => <li key={customer.email} className="flex justify-between gap-4 py-3"><span className="min-w-0"><span className="block font-semibold">{customer.name}</span><a href={`mailto:${customer.email}`} className="block truncate text-sm text-muted-foreground">{customer.email}</a></span><span className="text-right"><span className="block font-semibold tabular-nums">{formatPrice(customer.total)}</span><span className="text-sm whitespace-nowrap text-muted-foreground">{customer.orders} commande{customer.orders > 1 ? "s" : ""}, {formatShortDate(customer.last)}</span></span></li>)}</ul>}</Panel>
      <Panel title="Inscrits aux nouvelles">{subscribers.length === 0 ? <Empty>Personne pour l&apos;instant.</Empty> : <ul className="divide-y">{subscribers.map((subscriber) => <li key={subscriber.email} className="flex min-h-11 items-center justify-between gap-4"><span className="truncate">{subscriber.email}</span><span className="text-sm whitespace-nowrap text-muted-foreground">{formatShortDate(subscriber.created_at)}</span></li>)}</ul>}</Panel>
    </Page>
  );
}
