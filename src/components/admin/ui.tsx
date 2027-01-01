import Link from "next/link";
import { ChevronLeft } from "lucide-react";
import { statusLabels, type OrderStatus } from "@/lib/status";
import { cn } from "@/lib/utils";

export function Page({ title, back, action, children }: { title: string; back?: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-5xl px-4 pt-5 md:px-8 md:pt-8">
      {back && <Link href={back} className="-ml-2 inline-flex min-h-11 items-center gap-1 text-[15px] text-muted-foreground"><ChevronLeft className="size-4" /> Retour</Link>}
      <div className="mb-5 flex min-h-11 items-center justify-between gap-4"><h1 className="title text-3xl md:text-4xl">{title}</h1>{action}</div>
      {children}
    </div>
  );
}

export function Panel({ title, children, className }: { title?: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("mb-4 rounded-lg border p-4 md:p-5", className)}>
      {title && <h2 className="mb-3 text-lg font-semibold">{title}</h2>}
      {children}
    </section>
  );
}

const tones: Record<OrderStatus, string> = {
  pending: "bg-secondary text-muted-foreground",
  paid: "bg-brown text-brown-foreground",
  preparing: "bg-stage-2 text-foreground",
  shipped: "bg-success/15 text-success",
  delivered: "bg-secondary text-foreground",
  cancelled: "bg-secondary text-muted-foreground line-through",
  refunded: "bg-destructive/10 text-destructive",
};

export const StatusBadge = ({ status }: { status: OrderStatus }) => (
  <span className={cn("rounded-sm px-2 py-0.5 text-sm font-semibold whitespace-nowrap", tones[status])}>{statusLabels[status]}</span>
);

export const Empty = ({ children }: { children: React.ReactNode }) => <p className="rounded-lg bg-secondary px-5 py-8 text-center text-muted-foreground">{children}</p>;
