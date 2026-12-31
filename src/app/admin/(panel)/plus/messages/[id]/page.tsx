import { notFound } from "next/navigation";
import { Page } from "@/components/admin/ui";
import { first } from "@/lib/db";
import { requireAdmin } from "@/lib/security";

export default async function Message({ params }: PageProps<"/admin/plus/messages/[id]">) {
  await requireAdmin();
  const message = await first<{ subject: string; recipient: string; html: string; error: string | null }>("SELECT * FROM emails WHERE id = ?", Number((await params).id));
  if (!message) notFound();
  return (
    <Page title={message.subject} back="/admin/plus/messages">
      <p className="mb-4 text-muted-foreground">À {message.recipient}</p>
      {message.error && <p className="mb-4 rounded-md bg-destructive/8 p-3 text-destructive">{message.error}</p>}
      <iframe title="Aperçu de l’e-mail" sandbox="" srcDoc={message.html} className="h-[70svh] w-full rounded-lg border" />
    </Page>
  );
}
