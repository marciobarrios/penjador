"use client";

import { FlagIcon, PencilLineIcon } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { sendReport } from "@/actions/reports";
import { useAction } from "@/components/app/use-action";
import { Button } from "@/components/ui/button";
import type { ButtonProps } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Label } from "@/components/ui/label";
import { Radio, RadioGroup } from "@/components/ui/radio-group";
import { Textarea } from "@/components/ui/textarea";
import type { ReportTarget } from "@/lib/domain";
import { REASONS_FOR } from "@/lib/report";
import type { ReportReason } from "@/lib/report";
import { loginHref } from "@/lib/login";
import { useSignedIn } from "./signed-in";

/** Tells the team something is wrong. For a kit it is a suggested correction. */
export function ReportDialog({
  type,
  id,
  path,
  variant = "ghost",
}: {
  type: ReportTarget;
  id: string;
  /** Where to come back after signing in. */
  path: string;
} & Pick<ButtonProps, "variant">) {
  const t = useTranslations("social.report");
  const common = useTranslations("common.actions");
  const signedIn = useSignedIn();
  const reasons = REASONS_FOR[type];
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<ReportReason>(reasons[0] ?? "other");
  const [note, setNote] = useState("");
  const { run, pending } = useAction();
  const isCorrection = type === "kit";
  const trigger = (
    <>
      {isCorrection ? <PencilLineIcon /> : <FlagIcon />}
      {isCorrection ? t("correct") : t("open")}
    </>
  );

  if (!signedIn) {
    return (
      <Button render={<Link href={loginHref(path)} />} variant={variant}>
        {trigger}
      </Button>
    );
  }
  return (
    <Dialog onOpenChange={setOpen} open={open}>
      <DialogTrigger render={<Button variant={variant} />}>{trigger}</DialogTrigger>
      <DialogPopup closeProps={{ "aria-label": common("close") }}>
        <form
          className="contents"
          onSubmit={(event) => {
            event.preventDefault();
            run(() => sendReport({ type, id, reason, note }), {
              success: t("sent"),
              onSuccess: () => {
                setOpen(false);
                setNote("");
              },
            });
          }}
        >
          <DialogHeader>
            <DialogTitle>{t(`title.${type}`)}</DialogTitle>
            <DialogDescription>{isCorrection ? t("kitBody") : t("body")}</DialogDescription>
          </DialogHeader>
          <DialogPanel>
            <div className="flex flex-col gap-5">
              {reasons.length > 1 && (
                <fieldset className="flex flex-col gap-3">
                  <legend className="mb-3 font-medium text-sm">{t("reason")}</legend>
                  <RadioGroup onValueChange={(next: ReportReason) => setReason(next)} value={reason}>
                    {reasons.map((value) => (
                      <Label className="font-normal" key={value}>
                        <Radio value={value} />
                        {t(`reasons.${value}`)}
                      </Label>
                    ))}
                  </RadioGroup>
                </fieldset>
              )}
              <Field>
                <FieldLabel>{t("note")}</FieldLabel>
                <Textarea
                  maxLength={500}
                  name="note"
                  onChange={(event) => setNote(event.target.value)}
                  required={isCorrection}
                  value={note}
                />
                {!isCorrection && <FieldDescription>{t("noteOptional")}</FieldDescription>}
              </Field>
            </div>
          </DialogPanel>
          <DialogFooter>
            <DialogClose render={<Button variant="ghost" />}>{common("cancel")}</DialogClose>
            <Button loading={pending} type="submit">
              {t("send")}
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}
