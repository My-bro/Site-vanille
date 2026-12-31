import { Button } from "@/components/ui/button";

/** Bouton d’achat toujours sous le pouce. Il reste collé au bas de l’écran, sans JavaScript. */
export function StickyCta({ href, label, note }: { href: string; label: string; note: string }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 flex items-center gap-4 border-t bg-background px-4 pt-3 pb-safe md:hidden">
      <p className="text-[15px] font-semibold whitespace-nowrap">{note}</p>
      <Button asChild size="lg" className="flex-1"><a href={href}>{label}</a></Button>
    </div>
  );
}
