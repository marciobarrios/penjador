import { CompassIcon, ListIcon, PlusIcon, ShirtIcon } from "lucide-react";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import type { Viewer } from "@/server/session";
import { cn } from "@/lib/utils";
import { AccountMenu } from "./account-menu";
import { ActivityLink } from "./activity-link";
import { LocaleSwitch } from "./locale-switch";
import { Logo } from "./logo";
import { NavLink } from "./nav-link";

export async function AppShell({ viewer, children }: { viewer: Viewer | null; children: ReactNode }) {
  const t = await getTranslations("common.nav");
  const sections = [
    { href: "/", label: t("rail"), icon: ShirtIcon },
    { href: "/explore", label: t("explore"), icon: CompassIcon },
    { href: "/lists", label: t("lists"), icon: ListIcon },
  ];
  return (
    <div className="flex min-h-dvh flex-col">
      <a
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:m-2 focus:rounded-md focus:bg-card focus:p-3"
        href="#content"
      >
        {t("skip")}
      </a>
      <header className="mx-auto flex w-full max-w-7xl items-center gap-6 px-4 py-3 sm:px-6">
        <Link className="rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring" href="/">
          <Logo />
        </Link>
        {viewer !== null && (
          <nav className="hidden items-center gap-5 sm:flex">
            {sections.map(({ href, label }) => (
              <NavLink href={href} key={href}>
                {label}
              </NavLink>
            ))}
          </nav>
        )}
        <div className="ms-auto flex items-center gap-3">
          {viewer === null ? (
            <Button render={<Link href="/login" />} variant="outline">
              {t("signIn")}
            </Button>
          ) : (
            <>
              <Button className="hidden sm:inline-flex" render={<Link href="/add" />}>
                <PlusIcon />
                {t("add")}
              </Button>
              <ActivityLink />
              <AccountMenu account={viewer} />
            </>
          )}
        </div>
      </header>
      <main className="flex flex-1 flex-col pb-24 sm:pb-12" id="content">
        {children}
      </main>
      <footer
        className={cn(
          "mx-auto w-full max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-6 text-muted-foreground text-sm sm:flex sm:px-6",
          // Members have the bar below on phones, and find these pages in their settings.
          viewer === null ? "flex" : "hidden",
        )}
      >
        <nav className="flex gap-4">
          <NavLink href="/about">{t("about")}</NavLink>
          <NavLink href="/privacy">{t("privacy")}</NavLink>
        </nav>
        {viewer === null && <LocaleSwitch />}
      </footer>
      {viewer !== null && (
        <nav className="fixed inset-x-0 bottom-0 z-40 border-t bg-card above-home-bar sm:hidden">
          <ul className="grid grid-cols-4">
            {sections.map(({ href, label, icon: Icon }) => (
              <li key={href}>
                <NavLink className="flex flex-col items-center gap-0.5 py-2 text-xs" href={href}>
                  <Icon aria-hidden="true" className="size-6" />
                  {label}
                </NavLink>
              </li>
            ))}
            <li>
              <NavLink className="flex flex-col items-center gap-0.5 py-2 text-foreground text-xs" href="/add">
                <span className="rounded-md bg-flag px-3">
                  <PlusIcon aria-hidden="true" className="size-6" />
                </span>
                {t("addShort")}
              </NavLink>
            </li>
          </ul>
        </nav>
      )}
    </div>
  );
}
