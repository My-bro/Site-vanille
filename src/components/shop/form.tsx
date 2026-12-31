"use client";

import { useId } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

type FieldProps = React.ComponentProps<"input"> & { label: string; name: string; hint?: string; error?: string };

/** Libellé toujours visible, erreur écrite sous le champ et lue par les lecteurs d'écran. */
export function Field({ label, hint, error, className, required, ...props }: FieldProps) {
  const id = useId();
  return (
    <div className={cn("grid gap-1.5", className)}>
      <Label htmlFor={id} className="text-[15px] font-medium">
        {label}
        {!required && <span className="font-normal text-muted-foreground"> (facultatif)</span>}
      </Label>
      <Input id={id} required={required} aria-invalid={error ? true : undefined} aria-describedby={error || hint ? `${id}-note` : undefined} {...props} />
      {(error || hint) && <p id={`${id}-note`} className={cn("text-sm", error ? "font-medium text-destructive" : "text-muted-foreground")}>{error ?? hint}</p>}
    </div>
  );
}

export function FormMessage({ ok, message }: { ok: boolean; message: string }) {
  if (!message) return null;
  return <p role={ok ? "status" : "alert"} className={cn("rounded-md px-4 py-3 text-[15px] font-medium", ok ? "bg-secondary text-success" : "bg-destructive/8 text-destructive")}>{message}</p>;
}
