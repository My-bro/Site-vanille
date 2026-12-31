import Link from "next/link";
import { notFound } from "next/navigation";
import { saveCreator } from "@/app/actions/admin";
import { AdminForm } from "@/components/admin/admin-form";
import { CopyLink } from "@/components/admin/copy-button";
import { LongField, SwitchField, TextField } from "@/components/admin/fields";
import { PhotoPicker } from "@/components/admin/photo-picker";
import { Page, Panel } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { getProducts, parseCreator } from "@/lib/catalog";
import { first } from "@/lib/db";
import { requireAdmin } from "@/lib/security";

export default async function CreatorEditor({ params }: PageProps<"/admin/createurs/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const row = await first<Parameters<typeof parseCreator>[0]>("SELECT * FROM creators WHERE id = ?", Number(id) || 0);
  if (!row && id !== "nouveau") notFound();
  const creator = row && parseCreator(row);
  const products = await getProducts();
  return (
    <Page title={creator?.name ?? "Nouveau créateur"} back="/admin/createurs">
      {creator && <div className="mb-4 flex flex-wrap gap-2"><CopyLink path={`/c/${creator.slug}`} label="Copier son lien" /><Button asChild variant="outline"><Link href={`/c/${creator.slug}`} target="_blank">Voir sa page</Link></Button></div>}
      <AdminForm action={saveCreator.bind(null, creator?.id ?? 0)} submit="Enregistrer" sticky>
        <Panel title="Offre">
          <div className="grid grid-cols-2 gap-4">
            <TextField label="Nom affiché" name="name" required defaultValue={creator?.name} className="col-span-2 md:col-span-1" />
            <TextField label="Code" name="code" required defaultValue={creator?.code} autoCapitalize="characters" className="col-span-2 md:col-span-1" />
            <TextField label="Remise client (%)" name="discount_pct" inputMode="numeric" defaultValue={creator?.discount_pct ?? 10} />
            <TextField label="Commission (%)" name="commission_pct" inputMode="numeric" defaultValue={creator?.commission_pct ?? 10} />
          </div>
          <div className="mt-3"><SwitchField label="Page et code actifs" name="active" defaultChecked={creator ? creator.active === 1 : true} /></div>
        </Panel>
        <Panel title="Sa page">
          <div className="grid gap-4">
            <TextField label="Phrase d'accueil" name="headline" defaultValue={creator?.headline} />
            <LongField label="Son mot, avec ses propres mots" name="message" defaultValue={creator?.message} hint="Affiché entre guillemets et signé. À faire valider par le créateur." />
            <div className="max-w-40"><p className="mb-2 text-sm font-medium">Sa photo</p><PhotoPicker initial={creator?.photo ? [creator.photo] : []} max={1} /></div>
          </div>
        </Panel>
        <Panel title="Sa sélection">
          <div className="grid md:grid-cols-2">{products.map((product) => <label key={product.id} className="flex min-h-11 items-center gap-3"><input type="checkbox" name="picks" value={product.slug} defaultChecked={creator?.picks.includes(product.slug)} className="size-5 accent-foreground" />{product.name}</label>)}</div>
        </Panel>
      </AdminForm>
    </Page>
  );
}
