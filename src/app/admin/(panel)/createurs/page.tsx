import Link from "next/link";
import { Plus } from "lucide-react";
import { Empty, Page } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { formatPrice } from "@/lib/format";
import { requireAdmin } from "@/lib/security";
import { creatorStats } from "@/lib/stats";

export default async function Creators() {
  await requireAdmin();
  const creators = await creatorStats();
  return (
    <Page title="Créateurs" action={<Button asChild><Link href="/admin/createurs/nouveau"><Plus /> Ajouter</Link></Button>}>
      <p className="mb-5 max-w-2xl text-muted-foreground">Chaque créateur a sa page, son code appliqué tout seul, et ses ventes suivies ici.</p>
      {creators.length === 0 ? <Empty>Ajoutez un premier créateur : sa page est en ligne aussitôt.</Empty> : (
        <ul className="grid gap-3 md:grid-cols-2">
          {creators.map((creator) => (
            <li key={creator.id}>
              <Link href={`/admin/createurs/${creator.id}`} className="block rounded-lg border p-4">
                <span className="flex items-baseline justify-between"><strong className="text-lg">{creator.name}</strong><span className="text-sm text-muted-foreground">{creator.active ? creator.code : "En pause"}</span></span>
                <span className="mt-3 grid grid-cols-4 gap-2">
                  {[["Visites", creator.visits], ["Ventes", creator.orders], ["CA", formatPrice(creator.sales)], ["À verser", formatPrice(creator.commission)]].map(([label, value]) => <span key={label}><span className="block text-sm text-muted-foreground">{label}</span><span className="font-semibold tabular-nums">{value}</span></span>)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Page>
  );
}
