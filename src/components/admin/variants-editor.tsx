"use client";

import { useState } from "react";
import { Plus, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Variant } from "@/lib/catalog";
import { TextField } from "./fields";

type Row = Partial<Variant> & { key: string };

export function VariantsEditor({ variants }: { variants: Variant[] }) {
  const [rows, setRows] = useState<Row[]>(variants.length ? variants.map((variant) => ({ ...variant, key: String(variant.id) })) : [{ key: "new-0" }]);
  return (
    <div className="grid gap-3">
      {rows.map((row) => (
        <div key={row.key} className="grid grid-cols-3 gap-3 rounded-lg bg-secondary p-3 md:grid-cols-[2fr_1fr_1fr_1fr_auto] md:items-end [&_input]:bg-background">
          <input type="hidden" name="variant_id" value={row.id ?? 0} />
          <input type="hidden" name="variant_seen" value={row.stock ?? 0} />
          <TextField label="Format" name="variant_label" defaultValue={row.label} required placeholder="Tube de 5 gousses" className="col-span-3 md:col-span-1" />
          <TextField label="Prix (€)" name="variant_price" inputMode="decimal" defaultValue={row.price !== undefined ? (row.price / 100).toFixed(2).replace(".", ",") : ""} required />
          <TextField label="Poids (g)" name="variant_weight" inputMode="decimal" defaultValue={row.weight_g?.toString().replace(".", ",")} required />
          <TextField label="Stock" name="variant_stock" inputMode="numeric" defaultValue={row.stock ?? 0} required />
          <Button type="button" variant="ghost" className="col-span-3 md:col-span-1" disabled={rows.length === 1} onClick={() => setRows(rows.filter((other) => other !== row))}><Trash2 /> Retirer</Button>
        </div>
      ))}
      <Button type="button" variant="outline" onClick={() => setRows([...rows, { key: `new-${Date.now()}` }])}><Plus /> Ajouter un format</Button>
    </div>
  );
}
