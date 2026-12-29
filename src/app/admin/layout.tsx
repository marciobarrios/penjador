import { AdminNav } from "@/components/admin/admin-nav";
import { Logo } from "@/components/app/logo";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { navCounts } from "@/server/admin/overview";
import { requireAdmin } from "@/server/session";

/** Pages call `requireAdmin` too: they render at the same time as this, not after it. */
export default async function AdminLayout({ children }: LayoutProps<"/admin">) {
  const viewer = await requireAdmin();
  const counts = await navCounts();
  return (
    <SidebarProvider>
      <AdminNav account={viewer} {...counts} />
      <SidebarInset className="min-w-0">
        <div className="flex items-center gap-2 border-b bg-card px-3 py-2 md:hidden">
          <SidebarTrigger />
          <Logo />
        </div>
        <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 sm:px-8 sm:py-8">{children}</div>
      </SidebarInset>
    </SidebarProvider>
  );
}
