"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getAllProducts } from "@/lib/catalog";
import { afterResponse, all, getDb, getEnv, nowIso, run } from "@/lib/db";
import { emails, sendEmail } from "@/lib/email";
import { changeStatus } from "@/lib/orders";
import { closeSession, openSession, rateLimit, requireAdmin } from "@/lib/security";
import { siteOrigin } from "@/lib/site";
import type { OrderStatus } from "@/lib/status";

export type AdminState = { ok: boolean; message: string };

const invalid = (error: z.ZodError): AdminState => ({ ok: false, message: error.issues[0].message });
const saved: AdminState = { ok: true, message: "Enregistré" };

/** « 12,90 » devient 1290 centimes. */
const euros = z
  .string()
  .trim()
  .transform((value) => Number(value.replace(/\s|€/g, "").replace(",", ".")))
  .refine((value) => Number.isFinite(value) && value >= 0 && value < 100_000, "Vérifiez les prix, par exemple 12,90")
  .transform((value) => Math.round(value * 100));
const whole = (max: number, message: string) => z.coerce.number(message).int(message).min(0, message).max(max, message);
const words = (max: number) => z.string().trim().max(max, `Texte trop long, ${max} caractères au plus`);
const slugify = (value: string) =>
  value.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

export async function signIn(_: AdminState, form: FormData): Promise<AdminState> {
  if (!(await rateLimit("login", 8, 900))) return { ok: false, message: "Trop d'essais. Réessayez dans 15 minutes." };
  if (!(await openSession(String(form.get("password") ?? "")))) return { ok: false, message: "Mot de passe incorrect." };
  redirect("/admin");
}

export async function signOut() {
  await closeSession();
  redirect("/admin/connexion");
}

export async function updateOrder(id: number, to: OrderStatus, form: FormData) {
  await requireAdmin();
  await changeStatus(id, to, { site: await siteOrigin(), tracking: String(form.get("tracking") ?? "").trim().slice(0, 80) });
  revalidatePath("/admin", "layout");
}

export async function closeWithdrawal(id: number) {
  await requireAdmin();
  await run("UPDATE withdrawals SET status = 'done' WHERE id = ?", id);
  revalidatePath("/admin", "layout");
}

const productSchema = z.object({
  name: words(80).min(1, "Le produit a besoin d'un nom"),
  tagline: words(200),
  description: words(3000),
  category: z.enum(["vanille", "epices"]),
  origin: words(120),
  usage: words(1500),
  storage: words(1500),
  position: whole(999, "Vérifiez l'ordre d'affichage"),
  active: z.string().optional(),
  specs: words(2000),
});

const variantSchema = z.object({
  id: whole(1e9, "Format inconnu"),
  label: words(60).min(1, "Chaque format a besoin d'un nom"),
  weight: z.string().transform((value) => Number(value.replace(",", "."))).refine((value) => value > 0, "Indiquez le poids de chaque format, en grammes"),
  price: euros,
  stock: whole(100_000, "Vérifiez les stocks"),
});

export async function saveProduct(id: number, _: AdminState, form: FormData): Promise<AdminState> {
  await requireAdmin();
  const parsed = productSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return invalid(parsed.error);
  const columns = ["id", "label", "weight", "price", "stock"] as const;
  const rows = form.getAll("variant_id").map((_, index) =>
    Object.fromEntries(columns.map((column) => [column, form.getAll(`variant_${column}`)[index]])),
  );
  const variants = z.array(variantSchema).min(1, "Ajoutez au moins un format").max(12).safeParse(rows);
  if (!variants.success) return invalid(variants.error);
  const photos = z.array(z.string().max(120)).max(8).parse(form.getAll("photos"));

  const products = await getAllProducts();
  const before = products.find((product) => product.id === id);
  const data = parsed.data;
  const specs = data.specs.split("\n").map((line) => line.split(":")).filter((parts) => parts.length > 1).map(([label, ...value]) => [label.trim(), value.join(":").trim()]);
  const db = await getDb();
  let productId = id;
  const values = [data.name, data.tagline, data.description, data.category, data.origin, data.usage, data.storage, JSON.stringify(photos), JSON.stringify(specs), data.position, data.active ? 1 : 0];

  if (before) {
    await run(
      "UPDATE products SET name = ?, tagline = ?, description = ?, category = ?, origin = ?, usage = ?, storage = ?, photos = ?, specs = ?, position = ?, active = ? WHERE id = ?",
      ...values, id,
    );
  } else {
    const base = slugify(data.name) || "produit";
    let slug = base;
    for (let n = 2; products.some((product) => product.slug === slug); n++) slug = `${base}-${n}`;
    const created = await run(
      "INSERT INTO products (name, tagline, description, category, origin, usage, storage, photos, specs, position, active, slug) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
      ...values, slug,
    );
    productId = created.meta.last_row_id;
  }

  const known = new Map(before?.variants.map((variant) => [variant.id, variant]));
  const kept = variants.data.filter((variant) => known.has(variant.id)).map((variant) => variant.id);
  await db.batch([
    ...[...known.keys()].filter((key) => !kept.includes(key)).map((key) => db.prepare("DELETE FROM variants WHERE id = ?").bind(key)),
    ...variants.data.map((variant, index) => {
      const shown = Number(form.getAll("variant_seen")[index]);
      return known.has(variant.id)
        ? // On applique l'écart saisi, pas la valeur : une vente faite pendant l'édition n'est pas perdue.
          db.prepare("UPDATE variants SET label = ?, weight_g = ?, price = ?, stock = MAX(0, stock + ?), position = ? WHERE id = ?").bind(variant.label, variant.weight, variant.price, variant.stock - shown, index, variant.id)
        : db.prepare("INSERT INTO variants (product_id, label, weight_g, price, stock, position) VALUES (?, ?, ?, ?, ?, ?)").bind(productId, variant.label, variant.weight, variant.price, variant.stock, index);
    }),
  ]);

  if (before) await afterResponse(announceReturns(before.slug, data.name, kept.filter((key) => known.get(key)!.stock === 0), await siteOrigin()));
  revalidatePath("/admin", "layout");
  if (!before) redirect(`/admin/produits/${productId}`);
  return saved;
}

/** Écrit à ceux qui attendaient un format, puis oublie leur demande. */
async function announceReturns(slug: string, name: string, candidates: number[], site: string) {
  for (const variantId of candidates) {
    const waiting = await all<{ email: string }>(
      "DELETE FROM stock_alerts WHERE variant_id = ?1 AND (SELECT stock FROM variants WHERE id = ?1) > 0 RETURNING email", variantId);
    for (const { email } of waiting) await sendEmail(email, emails.backInStock(name, `${site}/produit/${slug}`));
  }
}

const PHOTO_WIDTHS = [640, 1280, 2560];

/** Reçoit les trois tailles déjà préparées par le navigateur et renvoie le nom à enregistrer. */
export async function uploadPhoto(form: FormData): Promise<{ name: string } | { error: string }> {
  await requireAdmin();
  const { MEDIA } = await getEnv();
  if (!MEDIA) return { error: "Le stockage des photos (R2) n'est pas activé sur ce déploiement." };
  const size = z.string().regex(/^\d{2,5}x\d{2,5}$/).safeParse(form.get("size"));
  const files = PHOTO_WIDTHS.map((width) => form.get(String(width)));
  if (!size.success || !files.every((file): file is File => file instanceof File && file.type === "image/webp" && file.size < 8_000_000)) {
    return { error: "Cette image n'a pas pu être préparée. Essayez un JPEG ou un PNG." };
  }
  const id = crypto.randomUUID();
  await Promise.all(files.map(async (file, index) => MEDIA.put(`${id}-${PHOTO_WIDTHS[index]}.webp`, await file.arrayBuffer())));
  return { name: `media:${id}:${size.data}` };
}

const creatorSchema = z.object({
  name: words(80).min(1, "Indiquez le nom du créateur"),
  code: z.string().trim().toUpperCase().regex(/^[A-Z0-9]{3,20}$/, "Le code compte 3 à 20 lettres ou chiffres, sans espace"),
  headline: words(160),
  message: words(400),
  discount_pct: whole(90, "La remise va de 0 à 90 %"),
  commission_pct: whole(90, "La commission va de 0 à 90 %"),
  active: z.string().optional(),
});

export async function saveCreator(id: number, _: AdminState, form: FormData): Promise<AdminState> {
  await requireAdmin();
  const parsed = creatorSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return invalid(parsed.error);
  const { name, code, headline, message, discount_pct, commission_pct, active } = parsed.data;
  const picks = JSON.stringify(z.array(z.string().max(120)).max(15).parse(form.getAll("picks")));
  const photo = z.string().max(120).parse(form.get("photos") ?? "") || null;
  const slug = slugify(name) || code.toLowerCase();
  let created: number | null = null;
  try {
    if (id) {
      await run(
        "UPDATE creators SET name = ?, code = ?, headline = ?, message = ?, photo = ?, picks = ?, discount_pct = ?, commission_pct = ?, active = ? WHERE id = ?",
        name, code, headline, message, photo, picks, discount_pct, commission_pct, active ? 1 : 0, id,
      );
    } else {
      const result = await run(
        "INSERT INTO creators (slug, name, code, headline, message, photo, picks, discount_pct, commission_pct, active, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
        slug, name, code, headline, message, photo, picks, discount_pct, commission_pct, active ? 1 : 0, nowIso(),
      );
      created = result.meta.last_row_id;
    }
  } catch (error) {
    if (String(error).includes("UNIQUE")) return { ok: false, message: "Ce nom ou ce code est déjà pris par un autre créateur." };
    throw error;
  }
  revalidatePath("/admin", "layout");
  if (created) redirect(`/admin/createurs/${created}`);
  return saved;
}

const shippingSchema = z.object({
  name: words(80).min(1, "Indiquez le nom affiché au client"),
  carrier: words(60).min(1, "Indiquez le transporteur"),
  price: euros,
  free_from: z.string().trim(),
  min_days: whole(60, "Vérifiez les délais"),
  max_days: whole(60, "Vérifiez les délais"),
  active: z.string().optional(),
}).refine((value) => value.max_days >= value.min_days, "Le délai le plus long doit dépasser le plus court");

export async function saveShipping(id: number, _: AdminState, form: FormData): Promise<AdminState> {
  await requireAdmin();
  const parsed = shippingSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return invalid(parsed.error);
  const data = parsed.data;
  const threshold = data.free_from ? euros.safeParse(data.free_from) : null;
  if (threshold && !threshold.success) return invalid(threshold.error);
  const values = [data.name, data.carrier, data.price, threshold?.data ?? null, data.min_days, data.max_days, data.active ? 1 : 0];
  if (id) await run("UPDATE shipping_methods SET name = ?, carrier = ?, price = ?, free_from = ?, min_days = ?, max_days = ?, active = ? WHERE id = ?", ...values, id);
  else await run("INSERT INTO shipping_methods (name, carrier, price, free_from, min_days, max_days, active, position) VALUES (?, ?, ?, ?, ?, ?, ?, 99)", ...values);
  revalidatePath("/admin/plus/livraison");
  return saved;
}

export async function markNotificationsRead() {
  await requireAdmin();
  await run("UPDATE notifications SET read_at = ? WHERE read_at IS NULL", nowIso());
  revalidatePath("/admin", "layout");
}

export async function sendTestEmail(_: AdminState, form: FormData): Promise<AdminState> {
  await requireAdmin();
  const recipient = z.email("Vérifiez l'adresse e-mail").safeParse(String(form.get("email") ?? "").trim());
  if (!recipient.success) return invalid(recipient.error);
  await sendEmail(recipient.data, emails.welcome(await siteOrigin()));
  revalidatePath("/admin/plus/messages");
  return { ok: true, message: "Message traité, son état s'affiche en tête de liste." };
}
