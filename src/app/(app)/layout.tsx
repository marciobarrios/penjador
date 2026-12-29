import { AppShell } from "@/components/app/app-shell";
import { getViewer } from "@/server/session";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  return <AppShell viewer={await getViewer()}>{children}</AppShell>;
}
