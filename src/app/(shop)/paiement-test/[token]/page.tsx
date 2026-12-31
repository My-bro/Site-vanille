import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { answerDemoPayment } from "@/app/actions/shop";
import { SubmitButton } from "@/components/submit-button";
import { formatPrice, orderNumber } from "@/lib/format";
import { getOrderByToken } from "@/lib/orders";
import { isDemoPayment } from "@/lib/payments";

export const metadata: Metadata = { title: "Paiement de démonstration", robots: { index: false } };

export default async function DemoPayment({ params }: PageProps<"/paiement-test/[token]">) {
  const { token } = await params;
  const order = await getOrderByToken(token);
  if (!order || !isDemoPayment()) notFound();
  if (order.status !== "pending") redirect(`/suivi/${token}`);
  return (
    <div className="mx-auto max-w-md px-5 py-14">
      <h1 className="title text-4xl">Payer {formatPrice(order.total)}</h1>
      <p className="mt-3 mb-8 text-muted-foreground">Commande {orderNumber(order.id)}. Cet écran remplace la page de la banque pendant la démonstration. Choisissez la réponse à simuler.</p>
      <div className="grid gap-3">
        <form action={answerDemoPayment.bind(null, token, true)}><SubmitButton size="lg" className="w-full">Paiement accepté</SubmitButton></form>
        <form action={answerDemoPayment.bind(null, token, false)}><SubmitButton size="lg" variant="outline" className="w-full">Paiement refusé</SubmitButton></form>
      </div>
    </div>
  );
}
