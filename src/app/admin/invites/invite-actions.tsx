"use client";

import { CheckIcon, CopyIcon, PlusIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { createInvite, revokeInvite } from "@/actions/admin/invites";
import { ConfirmButton } from "@/components/app/confirm-button";
import { OptionSelect } from "@/components/app/option-select";
import { useAction } from "@/components/app/use-action";
import { Button } from "@/components/ui/button";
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
import { Field, FieldLabel } from "@/components/ui/field";
import { Form } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { toastManager } from "@/components/ui/toast";

/** Where an invite leads. Someone signed out signs in first and comes back with the code. */
const inviteUrl = (code: string) => `${window.location.origin}/welcome?invite=${encodeURIComponent(code)}`;

export function CopyInvite({ code }: { code: string }) {
  const t = useTranslations("admin.invites");
  const [isCopied, setIsCopied] = useState(false);
  return (
    <Button
      onClick={() => {
        navigator.clipboard.writeText(inviteUrl(code)).then(
          () => setIsCopied(true),
          () => toastManager.add({ type: "error", title: t("copyFailed", { url: inviteUrl(code) }) }),
        );
      }}
      size="sm"
      variant="outline"
    >
      {isCopied ? <CheckIcon /> : <CopyIcon />}
      {isCopied ? t("copied") : t("copy")}
    </Button>
  );
}

export function RevokeInvite({ code }: { code: string }) {
  const t = useTranslations("admin.invites");
  return (
    <ConfirmButton
      action={() => revokeInvite(code)}
      confirm={t("revoke")}
      description={t("revokeDescription")}
      size="sm"
      success={t("revoked")}
      title={t("revokeTitle", { code })}
      variant="ghost"
    >
      {t("revoke")}
    </ConfirmButton>
  );
}

const EXPIRY = ["7", "1", "30", "never"] as const;
type Expiry = (typeof EXPIRY)[number];

export function NewInvite() {
  const t = useTranslations("admin.invites");
  const actions = useTranslations("common.actions");
  const [open, setOpen] = useState(false);
  const [note, setNote] = useState("");
  const [maxUses, setMaxUses] = useState("1");
  const [expiry, setExpiry] = useState<Expiry>("7");
  const [role, setRole] = useState<"member" | "admin">("member");
  const [code, setCode] = useState<string | null>(null);
  const { run, pending } = useAction();
  return (
    <Dialog
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setNote("");
          setMaxUses("1");
          setExpiry("7");
          setRole("member");
          setCode(null);
        }
      }}
      open={open}
    >
      <DialogTrigger render={<Button />}>
        <PlusIcon />
        {t("new")}
      </DialogTrigger>
      <DialogPopup closeProps={{ "aria-label": actions("close") }}>
        <Form
          className="contents"
          onSubmit={(event) => {
            event.preventDefault();
            run(
              () =>
                createInvite({
                  note,
                  role,
                  maxUses: Number(maxUses),
                  days: expiry === "never" ? null : Number(expiry),
                }),
              { onSuccess: (data) => setCode(data.code) },
            );
          }}
        >
          <DialogHeader>
            <DialogTitle>{code === null ? t("new") : t("ready")}</DialogTitle>
            <DialogDescription>{code === null ? t("newDescription") : t("readyDescription")}</DialogDescription>
          </DialogHeader>
          <DialogPanel className="flex flex-col gap-4">
            {code === null ? (
              <>
                <Field>
                  <FieldLabel>{t("note")}</FieldLabel>
                  <Input maxLength={120} name="note" onChange={(event) => setNote(event.target.value)} value={note} />
                </Field>
                <div className="grid w-full grid-cols-2 gap-4">
                  <Field>
                    <FieldLabel>{t("maxUses")}</FieldLabel>
                    <Input
                      max={500}
                      min={1}
                      name="maxUses"
                      onChange={(event) => setMaxUses(event.target.value)}
                      required
                      type="number"
                      value={maxUses}
                    />
                  </Field>
                  <Field>
                    <FieldLabel>{t("expiry")}</FieldLabel>
                    <OptionSelect<Expiry>
                      label={t("expiry")}
                      onChange={setExpiry}
                      options={EXPIRY.map((value) => ({ value, label: t(`expiryOptions.${value}`) }))}
                      value={expiry}
                    />
                  </Field>
                </div>
                <Field>
                  <FieldLabel>{t("role")}</FieldLabel>
                  <OptionSelect<"member" | "admin">
                    label={t("role")}
                    onChange={setRole}
                    options={[
                      { value: "member", label: t("roles.member") },
                      { value: "admin", label: t("roles.admin") },
                    ]}
                    value={role}
                  />
                </Field>
              </>
            ) : (
              <>
                <p className="text-center font-extrabold font-heading text-4xl" data-testid="invite-code">
                  {code}
                </p>
                <Input
                  aria-label={t("link")}
                  onFocus={(event) => event.target.select()}
                  readOnly
                  value={inviteUrl(code)}
                />
                <div className="self-center">
                  <CopyInvite code={code} />
                </div>
              </>
            )}
          </DialogPanel>
          <DialogFooter>
            <DialogClose render={<Button variant="ghost" />}>
              {code === null ? actions("cancel") : actions("close")}
            </DialogClose>
            {code === null && (
              <Button loading={pending} type="submit">
                {t("create")}
              </Button>
            )}
          </DialogFooter>
        </Form>
      </DialogPopup>
    </Dialog>
  );
}
