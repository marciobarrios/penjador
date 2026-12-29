"use client";

import { ListPlusIcon } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useOptimistic, useState, useTransition } from "react";
import { createList, setListShirt } from "@/actions/lists";
import { useAction } from "@/components/app/use-action";
import { useSignedIn } from "@/components/social/signed-in";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogDescription,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toastManager } from "@/components/ui/toast";
import type { ListChoice } from "@/lib/lists";
import { loginHref } from "@/lib/login";

/** Puts a shirt, yours or anyone's, in your lists. */
export function AddToList({ shirtId, lists }: { shirtId: string; lists: ReadonlyArray<ListChoice> }) {
  const t = useTranslations("social.lists");
  const common = useTranslations("common");
  const signedIn = useSignedIn();
  const [choices, setChoice] = useOptimistic(lists, (all, change: { id: string; hasShirt: boolean }) =>
    all.map((list) => (list.id === change.id ? { ...list, hasShirt: change.hasShirt } : list)),
  );
  const [, startTransition] = useTransition();
  const [title, setTitle] = useState("");
  const { run, pending } = useAction();

  if (!signedIn) {
    return (
      <Button render={<Link href={loginHref(`/shirt/${shirtId}`)} />} variant="outline">
        <ListPlusIcon />
        {t("add")}
      </Button>
    );
  }
  return (
    <Dialog>
      <DialogTrigger render={<Button variant="outline" />}>
        <ListPlusIcon />
        {t("add")}
      </DialogTrigger>
      <DialogPopup closeProps={{ "aria-label": common("actions.close") }}>
        <DialogHeader>
          <DialogTitle>{t("addTitle")}</DialogTitle>
          <DialogDescription>{t("addBody")}</DialogDescription>
        </DialogHeader>
        <DialogPanel>
          <div className="flex flex-col gap-5">
            {choices.length > 0 && (
              <ul className="flex max-h-64 flex-col gap-1 overflow-y-auto">
                {choices.map((list) => (
                  <li key={list.id}>
                    <Label className="flex items-center gap-3 py-1.5 font-normal">
                      <Checkbox
                        checked={list.hasShirt}
                        onCheckedChange={(hasShirt) => {
                          startTransition(async () => {
                            setChoice({ id: list.id, hasShirt });
                            const result = await setListShirt(list.id, shirtId, hasShirt);
                            if (!result.ok) {
                              toastManager.add({ type: "error", title: common(`errors.${result.error}`) });
                            }
                          });
                        }}
                      />
                      <span className="min-w-0 truncate">{list.title}</span>
                      {list.visibility === "private" && (
                        <span className="text-muted-foreground text-xs">{common("visibility.private")}</span>
                      )}
                    </Label>
                  </li>
                ))}
              </ul>
            )}
            <form
              className="flex gap-2"
              onSubmit={(event) => {
                event.preventDefault();
                run(() => createList({ title, description: "", visibility: "public" }, shirtId), {
                  success: t("created"),
                  onSuccess: () => setTitle(""),
                });
              }}
            >
              <Input
                aria-label={t("newWith")}
                maxLength={80}
                name="title"
                onChange={(event) => setTitle(event.target.value)}
                placeholder={t("newWith")}
                required
                value={title}
              />
              <Button loading={pending} type="submit" variant="outline">
                {t("createAndAdd")}
              </Button>
            </form>
          </div>
        </DialogPanel>
      </DialogPopup>
    </Dialog>
  );
}
