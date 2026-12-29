import { AppShell } from "@/components/app/app-shell";
import { SignedInProvider } from "@/components/social/signed-in";
import { getViewer } from "@/server/session";

export default async function AppLayout({ children }: LayoutProps<"/">) {
  const viewer = await getViewer();
  return (
    <SignedInProvider value={viewer !== null}>
      <AppShell viewer={viewer}>{children}</AppShell>
    </SignedInProvider>
  );
}
