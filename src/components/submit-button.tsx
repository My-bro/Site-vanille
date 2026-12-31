"use client";

import { useFormStatus } from "react-dom";
import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";

export function SubmitButton({ children, disabled, ...props }: React.ComponentProps<typeof Button>) {
  const { pending } = useFormStatus();
  return (
    <Button {...props} disabled={disabled || pending} aria-busy={pending}>
      {pending && <LoaderCircle className="animate-spin" />}
      {children}
    </Button>
  );
}
