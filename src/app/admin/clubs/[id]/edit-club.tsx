"use client";

import { useTranslations } from "next-intl";
import { updateClub } from "@/actions/admin/clubs";
import { ClubFields, useClubForm } from "@/components/admin/club-form";
import { useAction } from "@/components/app/use-action";
import { Button } from "@/components/ui/button";
import { Form } from "@/components/ui/form";
import type { ClubDetail } from "@/server/admin/clubs";

export function EditClub({ club }: { club: ClubDetail }) {
  const t = useTranslations("admin.clubs");
  const actions = useTranslations("common.actions");
  const form = useClubForm(club);
  const { run, pending } = useAction();
  return (
    <div className="rounded-xl border bg-card p-4">
      <Form
        className="flex w-full flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          run(() => updateClub(club.id, form.values), { success: t("saved") });
        }}
      >
        <ClubFields form={form} />
        <Button className="self-start" loading={pending} type="submit">
          {actions("save")}
        </Button>
      </Form>
    </div>
  );
}
