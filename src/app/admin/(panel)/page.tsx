import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { SalesChart } from "@/components/admin/sales-chart";
import { Empty, Page, Panel } from "@/components/admin/ui";
import { formatPrice } from "@/lib/format";
import { releaseExpiredOrders } from "@/lib/orders";
import { requireAdmin } from "@/lib/security";
import { bestSellers, dailySales, lowStock, toPrepare } from "@/lib/stats";

export default async function Dashboard() {
  await requireAdmin();
  await releaseExpiredOrders();
  const [days, stock, best, todo] = await Promise.all([dailySales(30), lowStock(), bestSellers(), toPrepare()]);
  const total = days.reduce((sum, day) => sum + day.total, 0);
  const orders = days.reduce((sum, day) => sum + day.orders, 0);
  const figures = [["30 jours", formatPrice(total)], ["Commandes", String(orders)], ["Panier moyen", orders ? formatPrice(Math.round(total / orders)) : "–"]];
  return (
    <Page title="Accueil" action={<Link href="/" target="_blank" className="flex min-h-11 items-center gap-1.5 font-medium">Boutique <ExternalLink className="size-4" /></Link>}>
      {todo > 0 && <Link href="/admin/commandes?etat=a-traiter" className="mb-4 flex min-h-14 items-center justify-between rounded-lg bg-brown px-4 font-semibold text-brown-foreground"><span>{todo} commande{todo > 1 ? "s" : ""} à préparer</span><span aria-hidden>→</span></Link>}
      <dl className="mb-4 grid grid-cols-3 gap-px overflow-hidden rounded-lg border bg-border">
        {figures.map(([label, value]) => <div key={label} className="bg-background p-3 md:p-4"><dt className="text-sm text-muted-foreground">{label}</dt><dd className="mt-0.5 text-lg font-semibold tabular-nums md:text-2xl">{value}</dd></div>)}
      </dl>
      <Panel title="Ventes par jour"><SalesChart days={days} /></Panel>
      <div className="grid gap-x-4 md:grid-cols-2">
        <Panel title="Stock bas">
          {stock.length === 0 ? <Empty>Tous les formats ont plus de 5 unités.</Empty> : (
            <ul className="divide-y">{stock.map((row) => (
              <li key={row.id}><Link href={`/admin/produits/${row.product_id}`} className="flex min-h-13 items-center justify-between gap-3"><span>{row.name}<span className="block text-sm text-muted-foreground">{row.label}</span></span><strong className={row.stock ? "tabular-nums" : "text-destructive"}>{row.stock || "Épuisé"}</strong></Link></li>
            ))}</ul>
          )}
        </Panel>
        <Panel title="Meilleures ventes">
          {best.length === 0 ? <Empty>Les premières ventes apparaîtront ici.</Empty> : (
            <table className="w-full text-left"><thead className="text-sm text-muted-foreground"><tr><th className="font-normal">Produit</th><th className="text-right font-normal">Vendus</th><th className="text-right font-normal">Total</th></tr></thead>
              <tbody>{best.map((row) => <tr key={row.name + row.label} className="border-t"><td className="py-2.5">{row.name}<span className="block text-sm text-muted-foreground">{row.label}</span></td><td className="text-right tabular-nums">{row.quantity}</td><td className="pl-3 text-right tabular-nums">{formatPrice(row.total)}</td></tr>)}</tbody></table>
          )}
        </Panel>
      </div>
    </Page>
  );
}
