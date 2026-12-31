import "server-only";
import type { OrderFull } from "./orders";

/**
 * Un prestataire reçoit la commande et renvoie l’adresse où payer. Quand il
 * confirme (webhook), il appelle markPaid : tout le reste (e-mails, push,
 * Discord, stock) suit sans rien changer d’autre.
 */
export type PaymentProvider = {
  id: string;
  name: string;
  start(order: OrderFull): Promise<{ redirectTo: string }>;
};

const test: PaymentProvider = {
  id: "test",
  name: "Paiement de démonstration",
  start: async (order) => ({ redirectTo: `/paiement-test/${order.token}` }),
};

/** À la mise en place du vrai prestataire : l’ajouter ici et le renvoyer. */
export const getPaymentProvider = (): PaymentProvider => test;

export const isDemoPayment = () => getPaymentProvider().id === "test";
