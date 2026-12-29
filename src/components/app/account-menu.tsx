"use client";

import Link from "next/link";
import { useLocale, useTranslations } from "next-intl";
import { useTransition } from "react";
import { setLocale, signOut } from "@/actions/account";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Menu,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuLinkItem,
  MenuPopup,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuTrigger,
} from "@/components/ui/menu";
import { locales } from "@/i18n/config";

export function initials(name: string): string {
  return name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0] ?? "")
    .join("")
    .toUpperCase();
}

export function AccountMenu({
  account,
}: {
  account: { username: string; displayName: string; email: string; isAdmin: boolean };
}) {
  const t = useTranslations("common.nav");
  const languages = useTranslations("common.locale");
  const locale = useLocale();
  const [, startTransition] = useTransition();
  return (
    <Menu>
      <MenuTrigger render={<Button aria-label={t("menu")} size="icon" variant="ghost" />}>
        <Avatar>
          <AvatarFallback>{initials(account.displayName)}</AvatarFallback>
        </Avatar>
      </MenuTrigger>
      <MenuPopup align="end">
        <MenuGroup>
          <MenuGroupLabel>
            @{account.username} · {account.email}
          </MenuGroupLabel>
          <MenuLinkItem render={<Link href={`/@${account.username}`} />}>{t("profile")}</MenuLinkItem>
          <MenuLinkItem render={<Link href="/settings" />}>{t("settings")}</MenuLinkItem>
          {account.isAdmin && <MenuLinkItem render={<Link href="/admin" />}>{t("admin")}</MenuLinkItem>}
        </MenuGroup>
        <MenuSeparator />
        <MenuGroup>
          <MenuGroupLabel>{languages("label")}</MenuGroupLabel>
          <MenuRadioGroup
            onValueChange={(value: string) => {
              startTransition(async () => {
                await setLocale(value);
              });
            }}
            value={locale}
          >
            {locales.map((option) => (
              <MenuRadioItem key={option} lang={option} value={option}>
                {languages(option)}
              </MenuRadioItem>
            ))}
          </MenuRadioGroup>
        </MenuGroup>
        <MenuSeparator />
        <MenuItem
          onClick={() => {
            startTransition(async () => {
              await signOut();
            });
          }}
        >
          {t("signOut")}
        </MenuItem>
      </MenuPopup>
    </Menu>
  );
}
