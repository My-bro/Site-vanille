import { notFound } from "next/navigation";
import { saveProduct } from "@/app/actions/admin";
import { AdminForm } from "@/components/admin/admin-form";
import { LongField, SwitchField, TextField } from "@/components/admin/fields";
import { PhotoPicker } from "@/components/admin/photo-picker";
import { Page, Panel } from "@/components/admin/ui";
import { VariantsEditor } from "@/components/admin/variants-editor";
import { getAllProducts } from "@/lib/catalog";
import { requireAdmin } from "@/lib/security";

export default async function ProductEditor({ params }: PageProps<"/admin/produits/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const products = await getAllProducts();
  const product = products.find((candidate) => candidate.id === Number(id));
  if (!product && id !== "nouveau") notFound();
  return (
    <Page title={product?.name ?? "Nouveau produit"} back="/admin/produits">
      {/* La clé recharge les formats après enregistrement, avec leurs identifiants et leur stock à jour. */}
      <AdminForm action={saveProduct.bind(null, product?.id ?? 0)} submit="Enregistrer" sticky>
        <Panel title="Formats, prix et stock"><VariantsEditor key={JSON.stringify(product?.variants)} variants={product?.variants ?? []} /></Panel>
        <Panel title="Photos"><PhotoPicker initial={product?.photos ?? []} max={8} /></Panel>
        <Panel title="Fiche">
          <div className="grid gap-4">
            <TextField label="Nom" name="name" required defaultValue={product?.name} />
            <TextField label="Accroche" name="tagline" defaultValue={product?.tagline} />
            <LongField label="Description" name="description" defaultValue={product?.description} />
            <fieldset><legend className="mb-2 text-sm font-medium">Rayon</legend>
              <div className="flex gap-6">{[["vanille", "Vanille"], ["epices", "Épices"]].map(([value, label]) => <label key={value} className="flex min-h-11 items-center gap-2"><input type="radio" name="category" value={value} defaultChecked={(product?.category ?? "vanille") === value} className="size-5 accent-foreground" />{label}</label>)}</div>
            </fieldset>
            <TextField label="Origine" name="origin" defaultValue={product?.origin} placeholder="Sava, Madagascar" />
            <LongField label="Caractéristiques" name="specs" hint="Une par ligne, sous la forme « Longueur : 16 à 18 cm »" defaultValue={product?.specs.map((spec) => spec.join(" : ")).join("\n")} />
            <LongField label="Comment l'utiliser" name="usage" defaultValue={product?.usage} />
            <LongField label="Comment la garder" name="storage" defaultValue={product?.storage} />
            <TextField label="Ordre d'affichage" name="position" inputMode="numeric" hint="Le plus petit nombre passe en premier." defaultValue={product?.position ?? products.length + 1} />
            <SwitchField label="Visible en boutique" name="active" defaultChecked={product?.active ?? true} />
          </div>
        </Panel>
      </AdminForm>
    </Page>
  );
}
