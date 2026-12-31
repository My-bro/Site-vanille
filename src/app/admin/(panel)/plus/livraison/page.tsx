import { saveShipping } from "@/app/actions/admin";
import { AdminForm } from "@/components/admin/admin-form";
import { SwitchField, TextField } from "@/components/admin/fields";
import { Page, Panel } from "@/components/admin/ui";
import { all } from "@/lib/db";
import type { ShippingMethod } from "@/lib/pricing";
import { requireAdmin } from "@/lib/security";

const euros = (cents: number | null | undefined) => (cents === null || cents === undefined ? "" : (cents / 100).toFixed(2).replace(".", ","));

function MethodForm({ method }: { method?: ShippingMethod & { active: number } }) {
  return (
    <AdminForm action={saveShipping.bind(null, method?.id ?? 0)} submit={method ? "Enregistrer" : "Ajouter ce mode"}>
      <div className="grid grid-cols-2 gap-4">
        <TextField label="Nom affiché" name="name" required defaultValue={method?.name} className="col-span-2 md:col-span-1" />
        <TextField label="Transporteur" name="carrier" required defaultValue={method?.carrier} className="col-span-2 md:col-span-1" />
        <TextField label="Prix (€)" name="price" inputMode="decimal" required defaultValue={euros(method?.price)} />
        <TextField label="Offerte dès (€)" name="free_from" inputMode="decimal" defaultValue={euros(method?.free_from)} />
        <TextField label="Délai min. (jours ouvrés)" name="min_days" inputMode="numeric" required defaultValue={method?.min_days} />
        <TextField label="Délai max. (jours ouvrés)" name="max_days" inputMode="numeric" required defaultValue={method?.max_days} />
      </div>
      <div className="mt-3"><SwitchField label="Proposé aux clients" name="active" defaultChecked={method ? method.active === 1 : true} /></div>
    </AdminForm>
  );
}

export default async function Shipping() {
  await requireAdmin();
  const methods = await all<ShippingMethod & { active: number }>("SELECT * FROM shipping_methods ORDER BY position, id");
  return (
    <Page title="Livraison" back="/admin/plus">
      <p className="mb-5 max-w-2xl text-muted-foreground">Le client voit une date d&apos;arrivée calculée sur ces délais, week-ends et jours fériés exclus. Les étiquettes se feront ici une fois le transporteur choisi.</p>
      {methods.map((method) => <Panel key={method.id} title={method.name}><MethodForm method={method} /></Panel>)}
      <Panel title="Nouveau mode"><MethodForm key={methods.length} /></Panel>
    </Page>
  );
}
