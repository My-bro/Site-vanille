"use client";

import { Copy } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";

export function CopyLink({ path, label }: { path: string; label: string }) {
  return (
    <Button type="button" variant="outline" onClick={() => navigator.clipboard.writeText(window.location.origin + path).then(() => toast.success("Lien copié"), () => toast.error("Copie impossible dans ce navigateur"))}>
      <Copy /> {label}
    </Button>
  );
}
