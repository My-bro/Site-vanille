"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import { afterResponse, first, nowIso, run } from "@/lib/db";
import { emails, sendEmail, syncContact } from "@/lib/email";
import { orderIdFromNumber, orderNumber } from "@/lib/format";
import { addNotification, announceDiscord, changeStatus, createOrder, getOrder, getOrderByToken, markPaid, OrderError, quoteCart, type Quote } from "@/lib/orders";
import { getPaymentProvider, isDemoPayment } from "@/lib/payments";
import { MAX_QUANTITY } from "@/lib/pricing";
import { rateLimit } from "@/lib/security";
import { siteOrigin } from "@/lib/site";

export type FormState = { ok: boolean; message: string; errors?: Record<string, string> };

const cartSchema = z
  .array(z.object({ variantId: z.number().int().positive(), quantity: z.number().int().min(1).max(MAX_QUANTITY) }))
  .max(40);
const codeSchema = z.string().trim().max(40).nullable();
const email = z.email("Vérifiez l’adresse e-mail, par exemple nom@domaine.fr").trim().toLowerCase().max(200);
const text = (max: number, message: string) => z.string().trim().min(1, message).max(max);

const tooMany: FormState = { ok: false, message: "Trop d’essais. Patientez quelques minutes puis réessayez." };

const fieldErrors = (error: z.ZodError) =>
  Object.fromEntries(error.issues.map((issue) => [String(issue.path[0]), issue.message]).reverse());

export async function getQuote(cart: unknown, code: unknown, methodId: number | null): Promise<Quote> {
  return quoteCart(cartSchema.parse(cart), codeSchema.parse(code), methodId);
}

const checkoutSchema = z.object({
  email,
  first_name: text(80, "Indiquez votre prénom"),
  last_name: text(80, "Indiquez votre nom"),
  phone: z.string().trim().max(30).regex(/^[+\d\s().-]*$/, "Vérifiez le numéro de téléphone"),
  address: text(160, "Indiquez le numéro et la rue"),
  address2: z.string().trim().max(160),
  postcode: z.string().trim().regex(/^\d{5}$/, "Le code postal compte 5 chiffres"),
  city: text(80, "Indiquez la ville"),
  note: z.string().trim().max(500),
});

export async function placeOrder(_: FormState, form: FormData): Promise<FormState> {
  const parsed = checkoutSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, message: "Il manque une information.", errors: fieldErrors(parsed.error) };
  if (!(await rateLimit("order", 15, 900))) return tooMany;

  let destination: string;
  try {
    const provider = getPaymentProvider();
    const order = await createOrder(
      cartSchema.parse(JSON.parse(String(form.get("cart")))),
      codeSchema.parse(String(form.get("code") ?? "") || null),
      Number(form.get("shipping")),
      parsed.data,
      Number(form.get("total")),
      provider.id,
    );
    if (form.get("newsletter")) await afterResponse(subscribeEmail(parsed.data.email, "commande", await siteOrigin()));
    await afterResponse(announceDiscord(order, "created", await siteOrigin()));
    destination = (await provider.start(order)).redirectTo;
  } catch (error) {
    if (error instanceof OrderError) return { ok: false, message: error.message };
    console.error("Commande impossible", error);
    return { ok: false, message: "La commande n’a pas pu être enregistrée. Rien n’a été débité, réessayez." };
  }
  redirect(destination);
}

/** Simule la réponse d’un prestataire de paiement. Sans effet dès qu’un vrai prestataire est branché. */
export async function answerDemoPayment(token: string, accepted: boolean) {
  const order = await getOrderByToken(token);
  if (!order || !isDemoPayment() || order.payment_provider !== "test") redirect("/");
  if (accepted) await markPaid(order.id, await siteOrigin());
  else await changeStatus(order.id, "cancelled", { message: "Paiement refusé, stock libéré", silent: true });
  redirect(accepted ? `/suivi/${token}?merci=1` : "/commande?refus=1");
}

async function subscribeEmail(address: string, source: string, site: string) {
  const added = await run("INSERT INTO subscribers (email, source, created_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING", address, source, nowIso());
  if (!added.meta.changes) return;
  await Promise.all([sendEmail(address, emails.welcome(site)), syncContact(address)]);
}

export async function subscribe(_: FormState, form: FormData): Promise<FormState> {
  const parsed = email.safeParse(form.get("email"));
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  if (!(await rateLimit("subscribe", 5, 3600))) return tooMany;
  await afterResponse(subscribeEmail(parsed.data, "site", await siteOrigin()));
  return { ok: true, message: "C’est noté, à très vite dans votre boîte mail." };
}

export async function requestStockAlert(_: FormState, form: FormData): Promise<FormState> {
  const parsed = z.object({ email, variantId: z.coerce.number().int().positive() }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, message: parsed.error.issues[0].message };
  if (!(await rateLimit("alert", 10, 3600))) return tooMany;
  if (!(await first("SELECT 1 FROM variants WHERE id = ?", parsed.data.variantId))) return { ok: false, message: "Ce format n’existe plus." };
  await run("INSERT INTO stock_alerts (variant_id, email, created_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING", parsed.data.variantId, parsed.data.email, nowIso());
  return { ok: true, message: "Nous vous écrirons dès son retour." };
}

const withdrawalSchema = z.object({
  number: text(20, "Indiquez le numéro de commande"),
  email,
  name: text(160, "Indiquez votre nom"),
  detail: z.string().trim().max(1000),
});

export async function withdraw(_: FormState, form: FormData): Promise<FormState> {
  const parsed = withdrawalSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, message: "Il manque une information.", errors: fieldErrors(parsed.error) };
  if (!(await rateLimit("withdraw", 5, 3600))) return tooMany;
  const { number, name, detail } = parsed.data;
  const order = await getOrder(orderIdFromNumber(number) || 0);
  if (!order || order.email !== parsed.data.email) {
    return { ok: false, message: "Aucune commande ne correspond à ce numéro et à cet e-mail. Les deux figurent dans l’e-mail de confirmation." };
  }
  const now = nowIso();
  await run("INSERT INTO withdrawals (order_id, name, email, detail, created_at) VALUES (?, ?, ?, ?, ?)", order.id, name, order.email, detail, now);
  await run("INSERT INTO order_events (order_id, message, created_at) VALUES (?, ?, ?)", order.id, "Rétractation demandée par le client", now);
  await afterResponse(
    Promise.all([
      sendEmail(order.email, emails.withdrawal(order, name, detail, now)),
      addNotification("withdrawal", `Rétractation, commande ${orderNumber(order.id)}`, name, `/admin/commandes/${order.id}`),
    ]),
  );
  return { ok: true, message: `Votre rétractation est enregistrée. L’accusé de réception part à ${order.email}.` };
}

export async function findOrder(_: FormState, form: FormData): Promise<FormState> {
  const parsed = z.object({ number: text(20, "Indiquez le numéro de commande"), email }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, message: "Il manque une information.", errors: fieldErrors(parsed.error) };
  if (!(await rateLimit("find", 10, 900))) return tooMany;
  const order = await getOrder(orderIdFromNumber(parsed.data.number) || 0);
  if (!order || order.email !== parsed.data.email) return { ok: false, message: "Aucune commande ne correspond à ce numéro et à cet e-mail." };
  redirect(`/suivi/${order.token}`);
}
