export type OrderStatus = "pending" | "paid" | "preparing" | "shipped" | "delivered" | "cancelled" | "refunded";

export const statusLabels: Record<OrderStatus, string> = {
  pending: "Paiement attendu",
  paid: "Payée",
  preparing: "En préparation",
  shipped: "Expédiée",
  delivered: "Livrée",
  cancelled: "Annulée",
  refunded: "Remboursée",
};

/** Passages permis depuis chaque état. Le premier est l’étape suivante normale. */
export const transitions: Record<OrderStatus, OrderStatus[]> = {
  pending: ["paid", "cancelled"],
  paid: ["preparing", "shipped", "refunded"],
  preparing: ["shipped", "refunded"],
  shipped: ["delivered", "refunded"],
  delivered: ["refunded"],
  cancelled: [],
  refunded: [],
};

/** États qui comptent dans le chiffre d’affaires. */
export const SOLD = "('paid', 'preparing', 'shipped', 'delivered')";
