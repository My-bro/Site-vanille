// Annonce les commandes de la boutique dans Discord. Aucune dépendance, compatible Workers.
// Ne jamais ajouter ici le nom, l'e-mail, le téléphone ou l'adresse du client :
// le détail se consulte dans l'admin, derrière une connexion.

const AVATAR =
  "https://raw.githubusercontent.com/My-bro/Site-vanille/main/.github/discord/avatars/commandes.png";

const EVENTS = {
  created: { label: "🛍️ Nouvelle commande", color: 0xc8925a },
  paid: { label: "💰 Commande payée", color: 0x2e9e5b },
  cancelled: { label: "🚫 Commande annulée", color: 0x8a8a8a },
  refunded: { label: "↩️ Commande remboursée", color: 0xd64545 },
} as const;

export type OrderEvent = keyof typeof EVENTS;

export type OrderSummary = {
  /** Numéro public de la commande, par exemple « 1042 ». */
  number: string;
  /** Total en centimes. */
  totalCents: number;
  /** Code ISO, EUR par défaut. */
  currency?: string;
  items: { name: string; quantity: number }[];
  /** Lien vers la commande dans l'admin. */
  adminUrl?: string;
};

const MAX_ITEMS = 10;

const cut = (text: string, max: number) =>
  text.length > max ? `${text.slice(0, max - 1)}…` : text;

export function buildOrderMessage(event: OrderEvent, order: OrderSummary) {
  const { label, color } = EVENTS[event];
  const total = new Intl.NumberFormat("fr-FR", {
    style: "currency",
    currency: order.currency ?? "EUR",
  }).format(order.totalCents / 100);
  const lines = order.items
    .slice(0, MAX_ITEMS)
    .map((item) => `${item.quantity} × ${cut(item.name, 80)}`);
  const hidden = order.items.length - lines.length;
  if (hidden > 0) lines.push(`et ${hidden} de plus`);

  return {
    username: "Vanille Commandes",
    avatar_url: AVATAR,
    embeds: [
      {
        title: cut(`${label} : #${order.number}`, 256),
        ...(order.adminUrl && { url: order.adminUrl }),
        color,
        description: lines.join("\n"),
        fields: [{ name: "Total", value: total, inline: true }],
        timestamp: new Date().toISOString(),
      },
    ],
    allowed_mentions: { parse: [] as string[] },
  };
}

/**
 * Renvoie true si Discord a accepté le message. Ne lève jamais d'erreur :
 * une panne de Discord ne doit pas faire échouer une commande.
 */
export async function notifyOrder(
  webhookUrl: string | undefined,
  event: OrderEvent,
  order: OrderSummary,
): Promise<boolean> {
  if (!webhookUrl) return false;
  try {
    const response = await fetch(webhookUrl, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(buildOrderMessage(event, order)),
      signal: AbortSignal.timeout(5000),
    });
    // Le statut suffit : ne pas journaliser l'URL, elle contient le secret.
    if (!response.ok) console.error(`Discord commandes : statut ${response.status}`);
    return response.ok;
  } catch {
    console.error("Discord commandes : envoi impossible");
    return false;
  }
}
