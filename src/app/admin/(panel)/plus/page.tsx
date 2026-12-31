import Link from "next/link";
import { ChevronRight, CreditCard, LogOut, Mail, Bell, Truck, UserRound } from "lucide-react";
import { signOut } from "@/app/actions/admin";
import { Page } from "@/components/admin/ui";
import { Button } from "@/components/ui/button";
import { requireAdmin } from "@/lib/security";
import { unreadCount } from "@/lib/stats";

export default async function More() {
  await requireAdmin();
  const unread = await unreadCount();
  const items = [
    { href: "notifications", icon: Bell, label: "Notifications", note: unread ? `${unread} non lue${unread > 1 ? "s" : ""}` : "Tout est lu" },
    { href: "livraison", icon: Truck, label: "Livraison", note: "Modes, tarifs, délais" },
    { href: "paiement", icon: CreditCard, label: "Paiement", note: "Prestataire et état" },
    { href: "messages", icon: Mail, label: "E-mails", note: "Brevo, messages partis" },
    { href: "clients", icon: UserRound, label: "Clients", note: "Acheteurs et inscrits" },
  ];
  return (
    <Page title="Plus">
      <ul className="divide-y rounded-lg border">
        {items.map(({ href, icon: Icon, label, note }) => <li key={href}><Link href={`/admin/plus/${href}`} className="flex min-h-18 items-center gap-4 px-4"><Icon className="size-6 text-brown" strokeWidth={1.75} /><span className="flex-1"><span className="block font-semibold">{label}</span><span className="text-sm text-muted-foreground">{note}</span></span><ChevronRight className="size-5 text-muted-foreground" /></Link></li>)}
      </ul>
      <form action={signOut} className="mt-6"><Button variant="outline"><LogOut /> Se déconnecter</Button></form>
    </Page>
  );
}
