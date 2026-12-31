import "server-only";
import { all, first } from "./db";
import { LOW_STOCK } from "./orders";
import { SOLD } from "./status";

const parisDay = new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Paris" });

/** Chiffre d'affaires par jour, à l'heure de Paris, jours sans vente compris. */
export async function dailySales(days: number) {
  const since = new Date(Date.now() - days * 86_400_000).toISOString();
  const orders = await all<{ total: number; paid_at: string }>(`SELECT total, paid_at FROM orders WHERE status IN ${SOLD} AND paid_at >= ?`, since);
  const buckets = new Map(
    Array.from({ length: days }, (_, index) => [parisDay.format(new Date(Date.now() - (days - 1 - index) * 86_400_000)), { total: 0, orders: 0 }]),
  );
  for (const order of orders) {
    const bucket = buckets.get(parisDay.format(new Date(order.paid_at)));
    if (bucket) {
      bucket.total += order.total;
      bucket.orders++;
    }
  }
  return [...buckets].map(([day, value]) => ({ day, ...value }));
}

export const lowStock = () =>
  all<{ id: number; product_id: number; name: string; label: string; stock: number }>(
    `SELECT v.id, v.product_id, p.name, v.label, v.stock FROM variants v JOIN products p ON p.id = v.product_id
     WHERE p.active = 1 AND v.stock <= ? ORDER BY v.stock, p.position LIMIT 8`, LOW_STOCK);

export const bestSellers = () =>
  all<{ name: string; label: string; quantity: number; total: number }>(
    `SELECT i.name, i.label, SUM(i.quantity) AS quantity, SUM(i.quantity * i.unit_price) AS total
     FROM order_items i JOIN orders o ON o.id = i.order_id WHERE o.status IN ${SOLD}
     GROUP BY i.name, i.label ORDER BY total DESC LIMIT 5`);

export const toPrepare = async () =>
  (await first<{ count: number }>("SELECT COUNT(*) AS count FROM orders WHERE status IN ('paid', 'preparing')"))!.count;

export const unreadCount = async () =>
  (await first<{ count: number }>("SELECT COUNT(*) AS count FROM notifications WHERE read_at IS NULL"))!.count;

export const creatorStats = () =>
  all<{ id: number; slug: string; name: string; code: string; photo: string | null; active: number; visits: number; orders: number; sales: number; commission: number }>(
    `SELECT c.id, c.slug, c.name, c.code, c.photo, c.active,
       COALESCE((SELECT SUM(count) FROM creator_visits WHERE creator_id = c.id), 0) AS visits,
       COUNT(o.id) AS orders, COALESCE(SUM(o.subtotal - o.discount), 0) AS sales, COALESCE(SUM(o.commission), 0) AS commission
     FROM creators c LEFT JOIN orders o ON o.creator_id = c.id AND o.status IN ${SOLD}
     GROUP BY c.id ORDER BY sales DESC, c.name`);
