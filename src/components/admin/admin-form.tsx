"use client";

import { startTransition, useActionState, useEffect } from "react";
import { toast } from "sonner";
import type { AdminState } from "@/app/actions/admin";
import { Button } from "@/components/ui/button";

type Props = { action: (state: AdminState, form: FormData) => Promise<AdminState>; submit: string; children: React.ReactNode; className?: string; sticky?: boolean };

/** Garde la saisie en cas d'erreur et confirme l'enregistrement par une notification. */
export function AdminForm({ action, submit, children, className, sticky }: Props) {
  const [state, dispatch, pending] = useActionState(action, { ok: false, message: "" });
  useEffect(() => {
    if (state.message) (state.ok ? toast.success : toast.error)(state.message);
  }, [state]);
  return (
    <form
      className={className}
      onSubmit={(event) => {
        event.preventDefault();
        const data = new FormData(event.currentTarget);
        startTransition(() => dispatch(data));
      }}
    >
      {children}
      <div className={sticky ? "sticky bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-10 bg-background py-3 md:bottom-0" : "mt-4"}>
        <Button size="lg" className="w-full md:w-auto" disabled={pending}>{pending ? "Enregistrement…" : submit}</Button>
      </div>
    </form>
  );
}
