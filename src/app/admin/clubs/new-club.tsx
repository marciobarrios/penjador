"use client";

import { PlusIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { createClub } from "@/actions/admin/clubs";
import { ClubFields, useClubForm } from "@/components/admin/club-form";
import { useAction } from "@/components/app/use-action";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Form } from "@/components/ui/form";

export function NewClub() {
  const t = useTranslations("admin.clubs");
  const actions = useTranslations("common.actions");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const form = useClubForm();
  const { run, pending } = useAction();
  return (
    <Dialog onOpenChange={setOpen} open={open}>
      <DialogTrigger render={<Button />}>
        <PlusIcon />
        {t("new")}
      </DialogTrigger>
      <DialogPopup closeProps={{ "aria-label": actions("close") }}>
        <Form
          className="contents"
          onSubmit={(event) => {
            event.preventDefault();
            run(() => createClub(form.values), {
              success: t("created"),
              onSuccess: ({ id }) => {
                setOpen(false);
                form.reset();
                router.push(`/admin/clubs/${id}`);
              },
            });
          }}
        >
          <DialogHeader>
            <DialogTitle>{t("new")}</DialogTitle>
          </DialogHeader>
          <DialogPanel className="flex flex-col gap-4">
            <ClubFields form={form} />
          </DialogPanel>
          <DialogFooter>
            <DialogClose render={<Button variant="ghost" />}>{actions("cancel")}</DialogClose>
            <Button loading={pending} type="submit">
              {t("create")}
            </Button>
          </DialogFooter>
        </Form>
      </DialogPopup>
    </Dialog>
  );
}
