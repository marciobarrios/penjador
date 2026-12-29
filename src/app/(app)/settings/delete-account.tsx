"use client";

import { Trash2Icon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { deleteAccount } from "@/actions/settings";
import { useAction } from "@/components/app/use-action";
import {
  AlertDialog,
  AlertDialogClose,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogPopup,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

/** Deleting everything asks for the username, typed. */
export function DeleteAccount({ username }: { username: string }) {
  const t = useTranslations("settings");
  const common = useTranslations("common.actions");
  const [typed, setTyped] = useState("");
  const { run, pending } = useAction();
  const matches = typed.trim().toLowerCase().replace(/^@/, "") === username;
  return (
    <AlertDialog onOpenChange={() => setTyped("")}>
      <AlertDialogTrigger render={<Button variant="destructive-outline" />}>
        <Trash2Icon />
        {t("delete")}
      </AlertDialogTrigger>
      <AlertDialogPopup>
        <form
          className="contents"
          onSubmit={(event) => {
            event.preventDefault();
            if (matches) {
              run(() => deleteAccount(typed));
            }
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>{t("deleteTitle")}</AlertDialogTitle>
            <AlertDialogDescription>{t("deleteBody")}</AlertDialogDescription>
          </AlertDialogHeader>
          <div className="flex flex-col gap-2 px-6 pb-4">
            <Label htmlFor="confirm-delete">{t("deleteConfirm", { username })}</Label>
            <Input
              autoCapitalize="off"
              autoComplete="off"
              id="confirm-delete"
              name="confirm"
              onChange={(event) => setTyped(event.target.value)}
              spellCheck={false}
              value={typed}
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogClose render={<Button variant="ghost" />}>{common("cancel")}</AlertDialogClose>
            <Button disabled={!matches} loading={pending} type="submit" variant="destructive">
              {t("deleteButton")}
            </Button>
          </AlertDialogFooter>
        </form>
      </AlertDialogPopup>
    </AlertDialog>
  );
}
