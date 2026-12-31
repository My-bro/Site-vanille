import { notFound } from "next/navigation";
import { closeWithdrawal, updateOrder } from "@/app/actions/admin";
import { TextField } from "@/components/admin/fields";
import { Page, Panel, StatusBadge } from "@/components/admin/ui";
import { SubmitButton } from "@/components/submit-button";
import { all } from "@/lib/db";
import { formatDateTime, formatLongDate, formatPrice, orderNumber } from "@/lib/format";
import { getOrder } from "@/lib/orders";
import { requireAdmin } from "@/lib/security";
import { transitions, type OrderStatus } from "@/lib/status";

const actions: Partial<Record<OrderStatus, string>> = {
  paid: "Marquer comme payée",
  preparing: "Commencer la préparation",
  shipped: "Marquer comme expédiée",
  delivered: "Marquer comme livrée",
  cancelled: "Annuler la commande",
  refunded: "Marquer comme remboursée",
};

export default async function OrderPage({ params }: PageProps<"/admin/commandes/[id]">) {
  await requireAdmin();
  const order = await getOrder(Number((await params).id));
  if (!order) notFound();
  const withdrawals = await all<{ id: number; name: string; detail: string; status: string; created_at: string }>("SELECT * FROM withdrawals WHERE order_id = ? ORDER BY id DESC", order.id);
  const [next, ...others] = transitions[order.status];
  const asksTracking = [next, ...others].includes("shipped");

  return (
    <Page title={`Commande ${orderNumber(order.id)}`} back="/admin/commandes" action={<StatusBadge status={order.status} />}>
      {withdrawals.filter((item) => item.status === "new").map((item) => (
        <Panel key={item.id} title="Rétractation demandée" className="border-destructive">
          <p>{item.name}, le {formatDateTime(item.created_at)}. {item.detail || "Toute la commande."}</p>
          <form action={closeWithdrawal.bind(null, item.id)} className="mt-3"><SubmitButton variant="outline">Demande traitée</SubmitButton></form>
        </Panel>
      ))}
      {next && (
        <Panel>
          <form className="grid gap-3">
            {asksTracking && <TextField label="Numéro de suivi (facultatif)" name="tracking" defaultValue={order.tracking_number ?? ""} autoComplete="off" />}
            <SubmitButton size="lg" formAction={updateOrder.bind(null, order.id, next)}>{actions[next]}</SubmitButton>
            {others.map((status) => <SubmitButton key={status} variant={status === "shipped" ? "outline" : "ghost"} className={status === "shipped" ? "" : "text-destructive"} formAction={updateOrder.bind(null, order.id, status)}>{actions[status]}</SubmitButton>)}
          </form>
          <p className="mt-3 text-sm text-muted-foreground">Le client est prévenu à chaque étape, sauf au début de la préparation. Un remboursement se fait d&apos;abord chez le prestataire de paiement.</p>
        </Panel>
      )}
      <div className="grid gap-x-4 md:grid-cols-2">
        <Panel title="À mettre dans le colis">
          <ul className="divide-y">{order.items.map((item) => <li key={item.id} className="flex justify-between gap-4 py-2.5"><span><strong className="tabular-nums">{item.quantity} ×</strong> {item.name}<span className="block text-sm text-muted-foreground">{item.label}</span></span><span className="tabular-nums">{formatPrice(item.unit_price * item.quantity)}</span></li>)}</ul>
          <dl className="grid gap-1 border-t pt-3 tabular-nums">
            {order.discount > 0 && <div className="flex justify-between"><dt>Code {order.code}</dt><dd>-{formatPrice(order.discount)}</dd></div>}
            <div className="flex justify-between"><dt>Livraison</dt><dd>{formatPrice(order.shipping)}</dd></div>
            <div className="flex justify-between font-semibold"><dt>Total TTC</dt><dd>{formatPrice(order.total)}</dd></div>
            {order.commission > 0 && <div className="flex justify-between text-sm text-muted-foreground"><dt>Commission créateur</dt><dd>{formatPrice(order.commission)}</dd></div>}
          </dl>
        </Panel>
        <Panel title="Client">
          <address className="leading-relaxed not-italic select-text">{order.first_name} {order.last_name}<br />{order.address}{order.address2 && <><br />{order.address2}</>}<br />{order.postcode} {order.city}</address>
          <p className="mt-3 flex flex-wrap gap-x-5"><a className="flex min-h-11 items-center underline underline-offset-4" href={`mailto:${order.email}`}>{order.email}</a>{order.phone && <a className="flex min-h-11 items-center underline underline-offset-4" href={`tel:${order.phone}`}>{order.phone}</a>}</p>
          <p className="mt-2">{order.shipping_name}, {order.carrier}<span className="block text-sm text-muted-foreground">Promis entre le {formatLongDate(order.eta_from)} et le {formatLongDate(order.eta_to)}</span></p>
          {order.note && <p className="mt-3 rounded-md bg-secondary p-3">« {order.note} »</p>}
        </Panel>
      </div>
      <Panel title="Historique"><ul className="grid gap-2">{order.events.map((event) => <li key={event.id} className="flex justify-between gap-4"><span>{event.message}</span><span className="text-sm whitespace-nowrap text-muted-foreground">{formatDateTime(event.created_at)}</span></li>)}</ul></Panel>
    </Page>
  );
}
