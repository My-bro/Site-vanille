import "server-only";
import { notifyOrder, type OrderEvent } from "../../integrations/discord/orders";
import { getCreatorByCode, getProducts, getShippingMethods } from "./catalog";
import { afterResponse, all, first, getDb, getEnv, nowIso, run } from "./db";
import { emails, sendEmail } from "./email";
import { formatPrice, orderNumber } from "./format";
import { computeTotals, deliveryWindow, MAX_QUANTITY, type Totals } from "./pricing";
import { sendPush } from "./push";
import { randomToken } from "./security";
import { statusLabels, transitions, type OrderStatus } from "./status";

export type CartLine = { variantId: number; quantity: number };

export type Order = {
  id: number;
  token: string;
  status: OrderStatus;
  email: string;
  first_name: string;
  last_name: string;
  phone: string;
  address: string;
  address2: string;
  postcode: string;
  city: string;
  note: string;
  shipping_name: string;
  carrier: string;
  eta_from: string;
  eta_to: string;
  subtotal: number;
  discount: number;
  shipping: number;
  total: number;
  code: string | null;
  creator_id: number | null;
  commission: number;
  payment_provider: string;
  tracking_number: string | null;
  created_at: string;
  paid_at: string | null;
};

export type OrderItem = { id: number; variant_id: number | null; name: string; label: string; photo: string | null; quantity: number; unit_price: number };
export type OrderFull = Order & { items: OrderItem[]; events: { id: number; message: string; created_at: string }[] };

export type Customer = Pick<Order, "email" | "first_name" | "last_name" | "phone" | "address" | "address2" | "postcode" | "city" | "note">;

export type QuoteLine = CartLine & { slug: string; name: string; label: string; photo: string | null; price: number; stock: number };
export type Quote = {
  lines: QuoteLine[];
  /** Vrai si un article a disparu ou si une quantité a été réduite au stock. */
  adjusted: boolean;
  code: string | null;
  codeValid: boolean;
  discountPct: number;
  totals: Totals;
};

/** Seule source des prix : le navigateur n'envoie que des identifiants et des quantités. */
export async function quoteCart(cart: CartLine[], code: string | null, methodId: number | null): Promise<Quote> {
  const [products, methods, creator] = await Promise.all([
    getProducts(),
    getShippingMethods(),
    code ? getCreatorByCode(code) : null,
  ]);
  const offers = new Map(products.flatMap((product) => product.variants.map((variant) => [variant.id, { product, variant }] as const)));
  let adjusted = false;
  const wanted = new Map<number, number>();
  for (const { variantId, quantity } of cart) wanted.set(variantId, (wanted.get(variantId) ?? 0) + quantity);

  const lines: QuoteLine[] = [];
  for (const [variantId, asked] of wanted) {
    const offer = offers.get(variantId);
    const quantity = Math.min(asked, offer?.variant.stock ?? 0, MAX_QUANTITY);
    if (quantity !== asked) adjusted = true;
    if (!offer || quantity < 1) continue;
    const { product, variant } = offer;
    lines.push({
      variantId, quantity, slug: product.slug, name: product.name, label: variant.label,
      photo: product.photos[0] ?? null, price: variant.price, stock: variant.stock,
    });
  }
  const method = methods.find((candidate) => candidate.id === methodId) ?? null;
  const discountPct = creator?.discount_pct ?? 0;
  return {
    lines, adjusted, code: creator?.code ?? null, codeValid: !code || Boolean(creator), discountPct,
    totals: computeTotals(lines, discountPct, method),
  };
}

export class OrderError extends Error {}

export async function createOrder(cart: CartLine[], code: string | null, methodId: number, customer: Customer, expectedTotal: number, provider: string) {
  await releaseExpiredOrders();
  const [quote, methods] = await Promise.all([quoteCart(cart, code, methodId), getShippingMethods()]);
  const method = methods.find((candidate) => candidate.id === methodId);
  if (!method) throw new OrderError("Choisissez un mode de livraison.");
  if (!quote.lines.length) throw new OrderError("Votre panier est vide.");
  if (quote.adjusted) throw new OrderError("Le stock vient de changer. Vérifiez votre panier avant de payer.");
  if (quote.totals.total !== expectedTotal) throw new OrderError("Le total vient de changer. Vérifiez-le avant de payer.");

  const creator = quote.code ? await getCreatorByCode(quote.code) : null;
  const { subtotal, discount, shipping, total } = quote.totals;
  const commission = creator ? Math.round(((subtotal - discount) * creator.commission_pct) / 100) : 0;
  const token = randomToken();
  const eta = deliveryWindow(method);
  const now = nowIso();
  const db = await getDb();
  const orderId = "(SELECT id FROM orders WHERE token = ?)";

  try {
    // Un batch D1 est une transaction : si un stock passait sous zéro, rien n'est écrit.
    await db.batch([
      db
        .prepare(
          `INSERT INTO orders (token, email, first_name, last_name, phone, address, address2, postcode, city, note,
             shipping_name, carrier, eta_from, eta_to, subtotal, discount, shipping, total, code, creator_id, commission,
             payment_provider, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          token, customer.email, customer.first_name, customer.last_name, customer.phone, customer.address, customer.address2,
          customer.postcode, customer.city, customer.note, method.name, method.carrier, eta.from, eta.to,
          subtotal, discount, shipping, total, quote.code, creator?.id ?? null, commission, provider, now,
        ),
      ...quote.lines.flatMap((line) => [
        db.prepare("UPDATE variants SET stock = stock - ? WHERE id = ?").bind(line.quantity, line.variantId),
        db
          .prepare(`INSERT INTO order_items (order_id, variant_id, name, label, photo, quantity, unit_price) VALUES (${orderId}, ?, ?, ?, ?, ?, ?)`)
          .bind(token, line.variantId, line.name, line.label, line.photo, line.quantity, line.price),
      ]),
      db.prepare(`INSERT INTO order_events (order_id, message, created_at) VALUES (${orderId}, ?, ?)`).bind(token, "Commande créée, paiement attendu", now),
    ]);
  } catch (error) {
    if (String(error).includes("CHECK constraint failed")) throw new OrderError("Le stock vient de changer. Vérifiez votre panier avant de payer.");
    throw error;
  }
  return (await getOrderByToken(token))!;
}

async function complete(order: Order | null): Promise<OrderFull | null> {
  if (!order) return null;
  const [items, events] = await Promise.all([
    all<OrderItem>("SELECT * FROM order_items WHERE order_id = ? ORDER BY id", order.id),
    all<OrderFull["events"][number]>("SELECT id, message, created_at FROM order_events WHERE order_id = ? ORDER BY id DESC", order.id),
  ]);
  return { ...order, items, events };
}

export const getOrder = async (id: number) => complete(await first<Order>("SELECT * FROM orders WHERE id = ?", id));
export const getOrderByToken = async (token: string) => complete(await first<Order>("SELECT * FROM orders WHERE token = ?", token));

const PENDING_HOURS = 2;

/** Une commande jamais payée rend son stock au bout de deux heures. */
export async function releaseExpiredOrders() {
  const limit = new Date(Date.now() - PENDING_HOURS * 3_600_000).toISOString();
  const expired = await all<{ id: number }>("SELECT id FROM orders WHERE status = 'pending' AND created_at < ? LIMIT 20", limit);
  for (const { id } of expired) await changeStatus(id, "cancelled", { message: "Paiement jamais reçu, stock libéré", silent: true });
}

export const markPaid = (orderId: number, site: string) => changeStatus(orderId, "paid", { site });

type Change = { site?: string; message?: string; tracking?: string; silent?: boolean };

/** Point de passage unique de tous les changements d'état. Renvoie false si le passage n'est pas permis. */
export async function changeStatus(orderId: number, to: OrderStatus, { site = "", message, tracking, silent }: Change = {}) {
  const order = await getOrder(orderId);
  if (!order || !transitions[order.status].includes(to)) return false;
  const db = await getDb();
  const now = nowIso();
  // La condition sur l'ancien état empêche deux appels simultanés d'agir deux fois.
  const updated = await run(
    `UPDATE orders SET status = ?1, paid_at = CASE WHEN ?1 = 'paid' THEN ?2 ELSE paid_at END,
       tracking_number = COALESCE(?3, tracking_number) WHERE id = ?4 AND status = ?5`,
    to, now, tracking || null, orderId, order.status,
  );
  if (!updated.meta.changes) return false;

  // Le stock revient tant que le colis n'est pas parti.
  const restock = (to === "cancelled" || to === "refunded") && ["pending", "paid", "preparing"].includes(order.status);
  await db.batch([
    db.prepare("INSERT INTO order_events (order_id, message, created_at) VALUES (?, ?, ?)").bind(orderId, message ?? statusLabels[to], now),
    ...(restock
      ? order.items.filter((item) => item.variant_id).map((item) =>
          db.prepare("UPDATE variants SET stock = stock + ? WHERE id = ?").bind(item.quantity, item.variant_id))
      : []),
  ]);
  if (!silent) {
    await afterResponse(announce((await getOrder(orderId))!, to, site));
  }
  return true;
}

export async function addNotification(kind: string, title: string, body: string, url: string) {
  await run("INSERT INTO notifications (kind, title, body, url, created_at) VALUES (?, ?, ?, ?, ?)", kind, title, body, url, nowIso());
  await sendPush(null, { title, body, url });
}

export async function announceDiscord(order: OrderFull, event: OrderEvent, site: string) {
  const { DISCORD_ORDERS_WEBHOOK_URL } = await getEnv();
  await notifyOrder(DISCORD_ORDERS_WEBHOOK_URL, event, {
    number: orderNumber(order.id),
    totalCents: order.total,
    items: order.items.map((item) => ({ name: `${item.name}, ${item.label}`, quantity: item.quantity })),
    ...(site && { adminUrl: `${site}/admin/commandes/${order.id}` }),
  });
}

/** Prévient le client (e-mail et push), la boutique (centre de notifications, push, e-mail) et Discord. */
async function announce(order: OrderFull, status: OrderStatus, site: string) {
  const number = orderNumber(order.id);
  const work: Promise<unknown>[] = [];
  const tellCustomer = (email: { subject: string; html: string }, body: string) =>
    work.push(
      sendEmail(order.email, email),
      sendPush(order.id, { title: `Commande ${number}`, body, url: `/suivi/${order.token}` }),
    );

  if (status === "paid") {
    const { ADMIN_EMAIL } = await getEnv();
    tellCustomer(emails.confirmed(order, site), "Votre paiement est confirmé, nous préparons le colis.");
    work.push(
      addNotification("order", `Nouvelle commande ${number}`, `${formatPrice(order.total)}, ${order.city}`, `/admin/commandes/${order.id}`),
      announceLowStock(order),
    );
    if (ADMIN_EMAIL) work.push(sendEmail(ADMIN_EMAIL, emails.adminOrder(order, site)));
  }
  if (status === "shipped") tellCustomer(emails.shipped(order, site), `Votre colis est parti avec ${order.carrier}.`);
  if (status === "delivered") tellCustomer(emails.delivered(order, site), "Votre colis est livré.");
  if (status === "cancelled") tellCustomer(emails.cancelled(order, site), "Votre commande est annulée.");
  if (status === "refunded") tellCustomer(emails.refunded(order, site), "Votre remboursement est lancé.");
  if (status === "paid" || status === "cancelled" || status === "refunded") work.push(announceDiscord(order, status, site));
  await Promise.allSettled(work);
}

export const LOW_STOCK = 5;

async function announceLowStock(order: OrderFull) {
  for (const item of order.items) {
    const variant = await first<{ stock: number; product_id: number }>("SELECT stock, product_id FROM variants WHERE id = ?", item.variant_id);
    // Une seule alerte : au moment où cette commande fait passer sous le seuil.
    if (variant && variant.stock <= LOW_STOCK && variant.stock + item.quantity > LOW_STOCK) {
      await addNotification("stock", "Stock bas", `${item.name}, ${item.label} : ${variant.stock} restant${variant.stock > 1 ? "s" : ""}`, `/admin/produits/${variant.product_id}`);
    }
  }
}
