export type ShippingMethod = {
  id: number;
  name: string;
  carrier: string;
  price: number;
  free_from: number | null;
  min_days: number;
  max_days: number;
};

export type Totals = { subtotal: number; discount: number; shipping: number; total: number };

export const MAX_QUANTITY = 20;

export const shippingPrice = (method: Pick<ShippingMethod, "price" | "free_from">, amount: number) =>
  method.free_from !== null && amount >= method.free_from ? 0 : method.price;

/** Le seuil de livraison offerte se compare au montant après remise. */
export function computeTotals(
  lines: { price: number; quantity: number }[],
  discountPct: number,
  method: Pick<ShippingMethod, "price" | "free_from"> | null,
): Totals {
  const subtotal = lines.reduce((sum, line) => sum + line.price * line.quantity, 0);
  const discount = Math.round((subtotal * discountPct) / 100);
  const shipping = method ? shippingPrice(method, subtotal - discount) : 0;
  return { subtotal, discount, shipping, total: subtotal - discount + shipping };
}

/** Pâques (algorithme de Meeus), pour en déduire les jours fériés mobiles. */
function easter(year: number) {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100;
  const d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
  return Date.UTC(year, month - 1, day);
}

const DAY = 86_400_000;
const FIXED_HOLIDAYS = ["01-01", "05-01", "05-08", "07-14", "08-15", "11-01", "11-11", "12-25"];

function isWorkingDay(date: Date) {
  const weekday = date.getUTCDay();
  if (weekday === 0 || weekday === 6) return false;
  if (FIXED_HOLIDAYS.includes(date.toISOString().slice(5, 10))) return false;
  const offset = (date.getTime() - easter(date.getUTCFullYear())) / DAY;
  return ![1, 39, 50].includes(offset);
}

export function addWorkingDays(from: Date, days: number) {
  // Midi UTC : même jour calendaire à Paris, été comme hiver.
  let date = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate(), 12));
  while (days > 0) {
    date = new Date(date.getTime() + DAY);
    if (isWorkingDay(new Date(date.getTime() - DAY / 2))) days--;
  }
  return date;
}

export const deliveryWindow = (method: Pick<ShippingMethod, "min_days" | "max_days">, now = new Date()) => ({
  from: addWorkingDays(now, method.min_days).toISOString(),
  to: addWorkingDays(now, method.max_days).toISOString(),
});
