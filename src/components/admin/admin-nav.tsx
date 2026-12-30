"use client";

import {
  ArrowLeftIcon,
  FlagIcon,
  LayoutGridIcon,
  MailPlusIcon,
  ScanLineIcon,
  ScrollTextIcon,
  ScaleIcon,
  ShieldIcon,
  ShirtIcon,
  UsersIcon,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTranslations } from "next-intl";
import { AccountMenu } from "@/components/app/account-menu";
import { Logo } from "@/components/app/logo";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  useSidebar,
} from "@/components/ui/sidebar";

const items = [
  { key: "overview", path: "/admin", icon: LayoutGridIcon, group: "today" },
  { key: "reports", path: "/admin/reports", icon: FlagIcon, group: "today" },
  { key: "catalogue", path: "/admin/catalogue", icon: ShirtIcon, group: "catalogue" },
  { key: "drawings", path: "/admin/drawings", icon: ScaleIcon, group: "catalogue" },
  { key: "clubs", path: "/admin/clubs", icon: ShieldIcon, group: "catalogue" },
  { key: "people", path: "/admin/people", icon: UsersIcon, group: "community" },
  { key: "invites", path: "/admin/invites", icon: MailPlusIcon, group: "community" },
  { key: "scans", path: "/admin/scans", icon: ScanLineIcon, group: "system" },
  { key: "log", path: "/admin/log", icon: ScrollTextIcon, group: "system" },
] as const satisfies ReadonlyArray<{ key: string; path: string; icon: LucideIcon; group: string }>;

const groups = ["today", "catalogue", "community", "system"] as const;

export function AdminNav({
  account,
  pendingKits,
  openReports,
  pendingDrawings,
}: {
  account: { username: string; displayName: string; email: string; isAdmin: boolean; isSuperadmin: boolean };
  pendingKits: number;
  openReports: number;
  pendingDrawings: number;
}) {
  const t = useTranslations("admin.nav");
  const pathname = usePathname();
  const { setOpenMobile } = useSidebar();
  const counts: Partial<Record<(typeof items)[number]["key"], number>> = {
    catalogue: pendingKits,
    reports: openReports,
    drawings: pendingDrawings,
  };
  return (
    <Sidebar>
      <SidebarHeader className="gap-1 px-4 pt-4">
        <Logo />
        <p className="truncate font-medium text-foreground">{t("title")}</p>
      </SidebarHeader>
      <SidebarContent>
        {groups.map((group) => (
          <SidebarGroup key={group}>
            <SidebarGroupLabel>{t(`groups.${group}`)}</SidebarGroupLabel>
            <SidebarMenu>
              {items
                .filter((item) => item.group === group && (item.key !== "drawings" || account.isSuperadmin))
                .map(({ key, path, icon: Icon }) => {
                  const isActive =
                    path === "/admin" ? pathname === path : pathname === path || pathname.startsWith(`${path}/`);
                  const count = counts[key] ?? 0;
                  return (
                    <SidebarMenuItem key={key}>
                      <SidebarMenuButton
                        aria-current={isActive ? "page" : undefined}
                        isActive={isActive}
                        onClick={() => setOpenMobile(false)}
                        render={<Link href={path} />}
                      >
                        <Icon />
                        <span>{t(key)}</span>
                      </SidebarMenuButton>
                      {count > 0 && <SidebarMenuBadge>{count}</SidebarMenuBadge>}
                    </SidebarMenuItem>
                  );
                })}
            </SidebarMenu>
          </SidebarGroup>
        ))}
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton render={<Link href="/" />}>
              <ArrowLeftIcon />
              <span>{t("back")}</span>
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
        <div className="flex items-center gap-2 px-1">
          <AccountMenu account={account} />
          <span className="truncate text-sm">{account.displayName}</span>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
