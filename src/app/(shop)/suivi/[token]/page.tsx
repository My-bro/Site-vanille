import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Check } from "lucide-react";
import { ClearCart } from "@/components/shop/clear-cart";
import { PushButton } from "@/components/push-button";
import { Photo } from "@/components/photo";
import { formatDateTime, formatLongDate, formatPrice, orderNumber } from "@/lib/format";
import { getOrderByToken } from "@/lib/orders";
import type { OrderStatus } from "@/lib/status";
import { cn } from "@/lib/utils";

export const metadata: Metadata = { title: "Suivi de commande", robots: { index: false }, referrer: "no-referrer" };

const path: { status: OrderStatus; label: string }[] = [
  { status: "paid", label: "Commande confirmée" },
  { status: "preparing", label: "Colis en préparation" },
  { status: "shipped", label: "Colis expédié" },
  { status: "delivered", label: "Colis livré" },
];

const headlines: Record<OrderStatus, string> = {
  pending: "Paiement attendu",
  paid: "Votre commande est confirmée",
  preparing: "Nous préparons votre colis",
  shipped: "Votre colis est en route",
  delivered: "Votre colis est livré",
  cancelled: "Commande annulée",
  refunded: "Commande remboursée",
};

export default async function Tracking({ params, searchParams }: PageProps<"/suivi/[token]">) {
  const order = await getOrderByToken((await params).token);
  if (!order) notFound();
  const thanks = Boolean((await searchParams).merci) && order.status !== "pending";
  const reached = path.findIndex((step) => step.status === order.status);
  const active = reached >= 0;

  return (
    <div className="mx-auto max-w-2xl px-5 py-10">
      {thanks && <ClearCart />}
      <p className="text-muted-foreground">Commande {orderNumber(order.id)}</p>
      <h1 className="title mt-1 text-4xl md:text-5xl">{thanks ? `Merci ${order.first_name}, c’est confirmé` : headlines[order.status]}</h1>
      {active && order.status !== "delivered" && <p className="mt-3 text-lg text-muted-foreground">Livraison prévue du {formatLongDate(order.eta_from)} au {formatLongDate(order.eta_to)}.</p>}
      {thanks && <p className="mt-2 text-muted-foreground">La confirmation part à {order.email}.</p>}
      {order.status === "pending" && <Link href={`/paiement-test/${order.token}`} className="mt-4 inline-flex min-h-11 items-center font-semibold underline underline-offset-4">Reprendre le paiement</Link>}

      {active && (
        <>
          <ol className="mt-8 rounded-lg bg-secondary p-5">
            {path.map((step, index) => {
              const done = index <= reached;
              return (
                <li key={step.status} className="relative flex min-h-13 gap-4 last:min-h-0" aria-current={index === reached ? "step" : undefined}>
                  {index < path.length - 1 && <span className={cn("absolute top-7 bottom-0 left-[13px] w-0.5", index < reached ? "bg-foreground" : "bg-border")} />}
                  <span className={cn("grid size-7 shrink-0 place-items-center rounded-full border-2", done ? "border-foreground bg-foreground text-background" : "border-input bg-white")}>{done && <Check className="size-4" strokeWidth={3} />}</span>
                  <span className={cn("pt-0.5", done ? "font-semibold" : "text-muted-foreground")}>{step.label}</span>
                </li>
              );
            })}
          </ol>
          {order.tracking_number && <p className="mt-4">Suivi {order.carrier} : <strong className="select-all">{order.tracking_number}</strong></p>}
          {order.status !== "delivered" && <div className="mt-4"><PushButton token={order.token} label="Me prévenir quand le colis avance" /></div>}
        </>
      )}

      <h2 className="title mt-12 mb-2 text-2xl">Détail</h2>
      <ul className="divide-y border-y">
        {order.items.map((item) => (
          <li key={item.id} className="flex items-center gap-4 py-3">
            <Photo name={item.photo ?? ""} alt="" sizes="64px" className="size-16 shrink-0 rounded-md" />
            <span className="flex-1"><span className="block font-semibold">{item.quantity} × {item.name}</span><span className="text-[15px] text-muted-foreground">{item.label}</span></span>
            <span className="tabular-nums">{formatPrice(item.unit_price * item.quantity)}</span>
          </li>
        ))}
      </ul>
      <dl className="mt-4 grid gap-1.5 tabular-nums">
        {order.discount > 0 && <div className="flex justify-between text-success"><dt>Code {order.code}</dt><dd>-{formatPrice(order.discount)}</dd></div>}
        <div className="flex justify-between"><dt>{order.shipping_name}</dt><dd>{order.shipping ? formatPrice(order.shipping) : "Offerte"}</dd></div>
        <div className="flex justify-between text-lg font-semibold"><dt>Total TTC</dt><dd>{formatPrice(order.total)}</dd></div>
      </dl>
      <h2 className="title mt-10 mb-2 text-2xl">Livrée à</h2>
      <address className="leading-relaxed not-italic">{order.first_name} {order.last_name}<br />{order.address}{order.address2 && <><br />{order.address2}</>}<br />{order.postcode} {order.city}</address>
      <h2 className="title mt-10 mb-2 text-2xl">Historique</h2>
      <ul className="grid gap-2 text-[15px]">
        {order.events.map((event) => <li key={event.id} className="flex justify-between gap-4"><span>{event.message}</span><time className="text-right whitespace-nowrap text-muted-foreground">{formatDateTime(event.created_at)}</time></li>)}
      </ul>
      <Link href="/retractation" className="mt-10 inline-flex min-h-11 items-center underline underline-offset-4">Renoncer au contrat ici</Link>
    </div>
  );
}
