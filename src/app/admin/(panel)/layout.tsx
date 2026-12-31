import { AdminNav } from "@/components/admin/nav";
import { requireAdmin } from "@/lib/security";
import { toPrepare, unreadCount } from "@/lib/stats";

export default async function PanelLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  const [todo, unread] = await Promise.all([toPrepare(), unreadCount()]);
  return (
    <>
      <AdminNav todo={todo} unread={unread} />
      <main className="pb-28 md:ml-56 md:pb-12">{children}</main>
    </>
  );
}
