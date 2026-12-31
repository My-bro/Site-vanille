import "server-only";
import { cache } from "react";
import { all, first } from "./db";
import type { ShippingMethod } from "./pricing";

export type Variant = { id: number; product_id: number; label: string; weight_g: number; price: number; stock: number; position: number };

export type Product = {
  id: number;
  slug: string;
  name: string;
  tagline: string;
  description: string;
  category: "vanille" | "epices";
  origin: string;
  usage: string;
  storage: string;
  photos: string[];
  specs: [string, string][];
  position: number;
  active: boolean;
  variants: Variant[];
};

type ProductRow = Omit<Product, "photos" | "specs" | "active" | "variants"> & { photos: string; specs: string; active: number };

export const getAllProducts = cache(async (): Promise<Product[]> => {
  const [rows, variants] = await Promise.all([
    all<ProductRow>("SELECT * FROM products ORDER BY position, id"),
    all<Variant>("SELECT * FROM variants ORDER BY position, id"),
  ]);
  return rows.map((row) => ({
    ...row,
    photos: JSON.parse(row.photos),
    specs: JSON.parse(row.specs),
    active: row.active === 1,
    variants: variants.filter((variant) => variant.product_id === row.id),
  }));
});

/** Produits visibles en boutique : actifs, avec au moins un format. */
export const getProducts = async () =>
  (await getAllProducts()).filter((product) => product.active && product.variants.length > 0);

export const getProduct = async (slug: string) =>
  (await getProducts()).find((product) => product.slug === slug) ?? null;

export const fromPrice = (product: Product) => Math.min(...product.variants.map((variant) => variant.price));

export const inStock = (product: Product) => product.variants.some((variant) => variant.stock > 0);

/** Format proposé par défaut : le premier encore disponible. */
export const defaultVariant = (product: Product) =>
  product.variants.find((variant) => variant.stock > 0) ?? product.variants[0];

export const getShippingMethods = cache(() =>
  all<ShippingMethod>("SELECT * FROM shipping_methods WHERE active = 1 ORDER BY position, id"),
);

export type Creator = {
  id: number;
  slug: string;
  code: string;
  name: string;
  headline: string;
  message: string;
  photo: string | null;
  picks: string[];
  discount_pct: number;
  commission_pct: number;
  active: number;
};

type CreatorRow = Omit<Creator, "picks"> & { picks: string };

export const parseCreator = (row: CreatorRow): Creator => ({ ...row, picks: JSON.parse(row.picks) });

export async function getCreatorBySlug(slug: string) {
  const row = await first<CreatorRow>("SELECT * FROM creators WHERE slug = ? AND active = 1", slug.toLowerCase());
  return row && parseCreator(row);
}

export async function getCreatorByCode(code: string) {
  const row = await first<CreatorRow>("SELECT * FROM creators WHERE code = ? AND active = 1", code.trim().toUpperCase());
  return row && parseCreator(row);
}
