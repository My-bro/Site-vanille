const euros = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const longDate = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "Europe/Paris" });
const shortDate = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", timeZone: "Europe/Paris" });
const dateTime = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Europe/Paris" });

export const formatPrice = (cents: number) => euros.format(cents / 100);

/** Prix d’une gousse, lu dans le nom du format : « Tube de 3 gousses ». Vide pour les autres formats. */
export function formatPricePerPod(price: number, label: string) {
  const count = Number(label.match(/(\d+) gousses/)?.[1]);
  return count ? `${formatPrice(Math.round(price / count))} la gousse` : "";
}

/** Prix au kilo, obligatoire pour les denrées vendues au poids. Au litre pour un format en ml ou en cl, dont le « poids » est le volume en ml. */
export const formatPricePerKg = (cents: number, amount: number, label = "") =>
  `${euros.format(Math.round((cents / amount) * 1000) / 100)}/${/\d\s?[mc]l\b/i.test(label) ? "l" : "kg"}`;

export const formatWeight = (grams: number) =>
  `${grams.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} g`;

export const formatLongDate = (iso: string) => longDate.format(new Date(iso));
export const formatShortDate = (iso: string) => shortDate.format(new Date(iso));
export const formatDateTime = (iso: string) => dateTime.format(new Date(iso));

export const orderNumber = (id: number) => String(1000 + id);
export const orderIdFromNumber = (number: string) => Number(number.replace(/\D/g, "")) - 1000;
