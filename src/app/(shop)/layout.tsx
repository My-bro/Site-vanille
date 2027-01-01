import { CartDrawer } from "@/components/shop/cart-drawer";
import { Footer } from "@/components/shop/footer";
import { Header, TabBar } from "@/components/shop/header";
import { Shell } from "@/components/shop/shell";
import { VisitTracker } from "@/components/shop/visit-tracker";
import { getShippingMethods } from "@/lib/catalog";
import { isDemoPayment } from "@/lib/payments";

export const dynamic = "force-dynamic";

export default async function ShopLayout({ children }: LayoutProps<"/">) {
  const thresholds = (await getShippingMethods()).flatMap((method) => method.free_from ?? []);
  return (
    <div className="max-md:flex max-md:h-dvh max-md:flex-col max-md:overflow-clip">
      <a href="#contenu" className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-background focus:px-4 focus:py-3">Aller au contenu</a>
      <Shell>
        {isDemoPayment() && <p className="bg-secondary px-4 py-2 text-center text-sm">Boutique en démonstration, rien n’est débité ni expédié</p>}
        <Header />
        <main id="contenu">{children}</main>
        <Footer />
      </Shell>
      <div id="dock" className="md:hidden" />
      <TabBar />
      <CartDrawer freeFrom={thresholds.length ? Math.min(...thresholds) : null} />
      <VisitTracker />
    </div>
  );
}
