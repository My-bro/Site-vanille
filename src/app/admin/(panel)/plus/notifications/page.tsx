import Link from "next/link";
import { markNotificationsRead } from "@/app/actions/admin";
import { Empty, Page, Panel } from "@/components/admin/ui";
import { PushButton } from "@/components/push-button";
import { SubmitButton } from "@/components/submit-button";
import { all, getEnv } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { requireAdmin } from "@/lib/security";

export default async function Notifications() {
  await requireAdmin();
  const { ADMIN_EMAIL, DISCORD_ORDERS_WEBHOOK_URL } = await getEnv();
  const rows = await all<{ id: number; title: string; body: string; url: string; read_at: string | null; created_at: string }>("SELECT * FROM notifications ORDER BY id DESC LIMIT 60");
  return (
    <Page title="Notifications" back="/admin/plus" action={rows.some((row) => !row.read_at) && <form action={markNotificationsRead}><SubmitButton variant="outline">Tout lire</SubmitButton></form>}>
      <Panel title="Être prévenu">
        <PushButton label="Activer sur cet appareil" />
        <p className="mt-3 text-[15px] text-muted-foreground">Discord : {DISCORD_ORDERS_WEBHOOK_URL ? "relié" : "non relié"}. E-mail : {ADMIN_EMAIL ?? "aucune adresse réglée"}.</p>
      </Panel>
      {rows.length === 0 ? <Empty>Nouvelles commandes, stocks bas et rétractations s&apos;afficheront ici.</Empty> : (
        <ul className="divide-y rounded-lg border">{rows.map((row) => <li key={row.id}><Link href={row.url} className="flex min-h-16 items-center gap-3 px-4 py-3"><span className={row.read_at ? "size-2.5" : "size-2.5 rounded-full bg-brown"} /><span className="flex-1"><span className={row.read_at ? "block" : "block font-semibold"}>{row.title}</span><span className="text-sm text-muted-foreground">{row.body}</span></span><span className="text-sm whitespace-nowrap text-muted-foreground">{formatDateTime(row.created_at)}</span></Link></li>)}</ul>
      )}
    </Page>
  );
}
