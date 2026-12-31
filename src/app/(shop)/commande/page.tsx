import type { Metadata } from "next";
import { Checkout } from "@/components/shop/checkout";
import { getShippingMethods } from "@/lib/catalog";
import { isDemoPayment } from "@/lib/payments";
import { deliveryWindow } from "@/lib/pricing";

export const metadata: Metadata = { title: "Commande", robots: { index: false } };

export default async function CheckoutPage({ searchParams }: PageProps<"/commande">) {
  const methods = (await getShippingMethods()).map((method) => ({ ...method, ...deliveryWindow(method) }));
  return <Checkout methods={methods} demo={isDemoPayment()} refused={Boolean((await searchParams).refus)} />;
}
