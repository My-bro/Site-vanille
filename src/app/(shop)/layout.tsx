import { CartDrawer } from "@/components/shop/cart-drawer";
import { Footer } from "@/components/shop/footer";
import { Header, TabBar } from "@/components/shop/header";
import { VisitTracker } from "@/components/shop/visit-tracker";
import { getShippingMethods } from "@/lib/catalog";
import { isDemoPayment } from "@/lib/payments";

export const dynamic = "force-dynamic";

export default async function ShopLayout({ children }: LayoutProps<"/">) {
  const thresholds = (await getShippingMethods()).flatMap((method) => method.free_from ?? []);
  return (
    <>
      <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-white focus:px-4 focus:py-3">Aller au contenu</a>
      {isDemoPayment() && <p className="bg-secondary px-4 py-2 text-center text-sm">Boutique en démonstration : aucune commande n&apos;est débitée ni expédiée.</p>}
      <Header />
      <main id="contenu">{children}</main>
      <Footer />
      <TabBar />
      <CartDrawer freeFrom={thresholds.length ? Math.min(...thresholds) : null} />
      <VisitTracker />
    </>
  );
}
