import Link from "next/link";
import { sendTestEmail } from "@/app/actions/admin";
import { AdminForm } from "@/components/admin/admin-form";
import { TextField } from "@/components/admin/fields";
import { Empty, Page, Panel } from "@/components/admin/ui";
import { all, getEnv } from "@/lib/db";
import { formatDateTime } from "@/lib/format";
import { requireAdmin } from "@/lib/security";

const emailStatus: Record<string, string> = { preview: "Aperçu, non envoyé", sandbox: "Validé par Brevo, non envoyé", sent: "Envoyé", failed: "Échec" };

export default async function Messages() {
  await requireAdmin();
  const env = await getEnv();
  const messages = await all<{ id: number; recipient: string; subject: string; status: string; created_at: string }>("SELECT id, recipient, subject, status, created_at FROM emails ORDER BY id DESC LIMIT 60");
  const mode = !env.BREVO_API_KEY ? "Brevo n’est pas relié. Les e-mails sont écrits et gardés ici, rien ne part." : env.EMAIL_MODE === "live" ? `Envois réels depuis ${env.EMAIL_FROM}.` : "Mode test Brevo : chaque e-mail est vérifié par Brevo, aucun n’est envoyé.";
  return (
    <Page title="E-mails" back="/admin/plus">
      <Panel title="État"><p className="mb-4">{mode}</p>
        <AdminForm action={sendTestEmail} submit="Lancer un e-mail d’essai"><TextField label="Adresse" name="email" type="email" inputMode="email" required /></AdminForm>
      </Panel>
      {messages.length === 0 ? <Empty>Les e-mails de commande apparaîtront ici.</Empty> : (
        <ul className="divide-y rounded-lg border">{messages.map((message) => <li key={message.id}><Link href={`/admin/plus/messages/${message.id}`} className="block px-4 py-3"><span className="block font-semibold">{message.subject}</span><span className="block text-sm text-muted-foreground">{message.recipient}, {formatDateTime(message.created_at)}</span><span className={message.status === "failed" ? "text-sm font-medium text-destructive" : "text-sm"}>{emailStatus[message.status]}</span></Link></li>)}</ul>
      )}
    </Page>
  );
}
