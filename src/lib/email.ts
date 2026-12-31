import "server-only";
import { brand } from "./brand";
import { getEnv, nowIso, run } from "./db";
import { formatLongDate, formatPrice, orderNumber } from "./format";
import type { OrderFull } from "./orders";

const escape = (text: string) =>
  text.replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]!);

type Email = { subject: string; html: string };
type Layout = { title: string; paragraphs: string[]; block?: string; button?: { label: string; url: string } };

/** Mise en page en tableaux et styles en ligne : ce que toutes les messageries savent afficher. */
function layout({ title, paragraphs, block = "", button }: Layout) {
  const text = paragraphs
    .map((paragraph) => `<p style="margin:0 0 16px;font-size:16px;line-height:1.6;color:#4a3529">${escape(paragraph)}</p>`)
    .join("");
  const action = button
    ? `<a href="${escape(button.url)}" style="display:inline-block;margin:8px 0 24px;padding:16px 28px;background:#2b1810;color:#ffffff;font-size:16px;font-weight:600;text-decoration:none;border-radius:6px">${escape(button.label)}</a>`
    : "";
  return `<!doctype html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escape(title)}</title></head>
<body style="margin:0;background:#f7f3ef;font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr><td align="center" style="padding:24px 12px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#ffffff;border-radius:8px">
<tr><td style="padding:28px 28px 0;font-size:18px;font-weight:700;color:#2b1810">${escape(brand.name)}</td></tr>
<tr><td style="padding:28px"><h1 style="margin:0 0 20px;font-size:26px;line-height:1.2;color:#2b1810">${escape(title)}</h1>${text}${block}${action}</td></tr>
</table></td></tr></table></body></html>`;
}

function orderBlock(order: OrderFull) {
  const row = (label: string, value: string, strong = false) =>
    `<tr><td style="padding:8px 0;font-size:15px;color:#4a3529;${strong ? "font-weight:700" : ""}">${escape(label)}</td><td align="right" style="padding:8px 0;font-size:15px;color:#2b1810;white-space:nowrap;${strong ? "font-weight:700" : ""}">${escape(value)}</td></tr>`;
  const items = order.items.map((item) => row(`${item.quantity} × ${item.name}, ${item.label}`, formatPrice(item.unit_price * item.quantity)));
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 16px;border-top:1px solid #e7ddd4;border-bottom:1px solid #e7ddd4">${[
    ...items,
    order.discount ? row(`Remise ${order.code}`, `-${formatPrice(order.discount)}`) : "",
    row(order.shipping_name, order.shipping ? formatPrice(order.shipping) : "Offerte"),
    row("Total TTC", formatPrice(order.total), true),
  ].join("")}</table>`;
}

const trackingButton = (order: OrderFull, site: string) => ({ label: "Suivre ma commande", url: `${site}/suivi/${order.token}` });

export const emails = {
  confirmed: (order: OrderFull, site: string): Email => ({
    subject: `Commande ${orderNumber(order.id)} confirmée`,
    html: layout({
      title: `Merci ${order.first_name}, votre commande est confirmée`,
      paragraphs: [
        `Nous préparons la commande ${orderNumber(order.id)}. Livraison prévue entre le ${formatLongDate(order.eta_from)} et le ${formatLongDate(order.eta_to)}, à ${order.city}.`,
      ],
      block: orderBlock(order),
      button: trackingButton(order, site),
    }),
  }),
  shipped: (order: OrderFull, site: string): Email => ({
    subject: `Commande ${orderNumber(order.id)} expédiée`,
    html: layout({
      title: "Votre colis est en route",
      paragraphs: [
        `La commande ${orderNumber(order.id)} vient d'être remise à ${order.carrier}.`,
        ...(order.tracking_number ? [`Numéro de suivi : ${order.tracking_number}`] : []),
      ],
      button: trackingButton(order, site),
    }),
  }),
  delivered: (order: OrderFull, site: string): Email => ({
    subject: `Commande ${orderNumber(order.id)} livrée`,
    html: layout({
      title: "Votre commande est arrivée",
      paragraphs: [
        "Rangez vos gousses dans leur tube fermé, à l'abri de la lumière et à température ambiante. Évitez le réfrigérateur, qui les dessèche.",
        "Quelque chose ne va pas ? Répondez simplement à cet e-mail.",
      ],
      button: trackingButton(order, site),
    }),
  }),
  cancelled: (order: OrderFull, site: string): Email => ({
    subject: `Commande ${orderNumber(order.id)} annulée`,
    html: layout({
      title: "Votre commande est annulée",
      paragraphs: [`La commande ${orderNumber(order.id)} de ${formatPrice(order.total)} est annulée.`],
      button: trackingButton(order, site),
    }),
  }),
  refunded: (order: OrderFull, site: string): Email => ({
    subject: `Commande ${orderNumber(order.id)} remboursée`,
    html: layout({
      title: "Votre remboursement est lancé",
      paragraphs: [`Nous remboursons ${formatPrice(order.total)} pour la commande ${orderNumber(order.id)}, sur le moyen de paiement utilisé à l'achat.`],
      button: trackingButton(order, site),
    }),
  }),
  withdrawal: (order: OrderFull, name: string, detail: string, date: string): Email => ({
    subject: `Accusé de réception de votre rétractation, commande ${orderNumber(order.id)}`,
    html: layout({
      title: "Nous avons bien reçu votre rétractation",
      paragraphs: [
        `Déclaration de ${name}, reçue le ${formatLongDate(date)}, pour la commande ${orderNumber(order.id)}.`,
        ...(detail ? [`Votre message : ${detail}`] : []),
        "Conservez cet e-mail, il vaut accusé de réception. Nous revenons vers vous avec les modalités de retour et de remboursement.",
      ],
    }),
  }),
  welcome: (site: string): Email => ({
    subject: `Bienvenue chez ${brand.name}`,
    html: layout({
      title: "Vous êtes inscrit",
      paragraphs: ["Vous recevrez nos nouveautés, les arrivages de vanille et quelques idées de cuisine. Vous pouvez vous désinscrire à tout moment en répondant à cet e-mail."],
      button: { label: "Voir la boutique", url: `${site}/boutique` },
    }),
  }),
  backInStock: (product: string, url: string): Email => ({
    subject: `${product} est de retour`,
    html: layout({
      title: "De retour en stock",
      paragraphs: [`${product} est à nouveau disponible. Vous nous aviez demandé de vous prévenir, c'est le seul message que vous recevrez à ce sujet.`],
      button: { label: "Voir le produit", url },
    }),
  }),
  adminOrder: (order: OrderFull, site: string): Email => ({
    subject: `Nouvelle commande ${orderNumber(order.id)}, ${formatPrice(order.total)}`,
    html: layout({
      title: `Commande ${orderNumber(order.id)} à préparer`,
      paragraphs: [`${order.first_name} ${order.last_name}, ${order.postcode} ${order.city}. Livraison : ${order.shipping_name}.`],
      block: orderBlock(order),
      button: { label: "Ouvrir la commande", url: `${site}/admin/commandes/${order.id}` },
    }),
  }),
};

/**
 * Sans clé Brevo, l'e-mail est seulement gardé en aperçu dans l'admin.
 * En mode "sandbox", Brevo vérifie la requête sans rien envoyer.
 */
export async function sendEmail(recipient: string, { subject, html }: Email) {
  const { BREVO_API_KEY, EMAIL_MODE, EMAIL_FROM } = await getEnv();
  let status: "preview" | "sandbox" | "sent" | "failed" = "preview";
  let error: string | null = null;

  if (BREVO_API_KEY) {
    const live = EMAIL_MODE === "live";
    try {
      const response = await fetch("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: { "api-key": BREVO_API_KEY, "content-type": "application/json", accept: "application/json" },
        body: JSON.stringify({
          sender: { name: brand.name, email: EMAIL_FROM },
          to: [{ email: recipient }],
          subject,
          htmlContent: html,
          ...(live ? {} : { headers: { "X-Sib-Sandbox": "drop" } }),
        }),
        signal: AbortSignal.timeout(8000),
      });
      status = response.ok ? (live ? "sent" : "sandbox") : "failed";
      if (!response.ok) error = `${response.status} ${(await response.text()).slice(0, 300)}`;
    } catch (cause) {
      status = "failed";
      error = cause instanceof Error ? cause.message : "Brevo injoignable";
    }
  }
  await run(
    "INSERT INTO emails (recipient, subject, html, status, error, created_at) VALUES (?, ?, ?, ?, ?, ?)",
    recipient, subject, html, status, error, nowIso(),
  );
}

/** Range l'inscrit dans la liste Brevo, uniquement en mode réel. */
export async function syncContact(email: string) {
  const { BREVO_API_KEY, BREVO_LIST_ID, EMAIL_MODE } = await getEnv();
  if (!BREVO_API_KEY || EMAIL_MODE !== "live") return;
  const response = await fetch("https://api.brevo.com/v3/contacts", {
    method: "POST",
    headers: { "api-key": BREVO_API_KEY, "content-type": "application/json" },
    body: JSON.stringify({ email, updateEnabled: true, ...(BREVO_LIST_ID && { listIds: [Number(BREVO_LIST_ID)] }) }),
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) console.error(`Brevo contacts : statut ${response.status}`);
}
