"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { saveSettings } from "@/actions/settings";
import type { SettingsInput } from "@/actions/settings";
import { OptionSelect } from "@/components/app/option-select";
import { useAction } from "@/components/app/use-action";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Form } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { toastManager } from "@/components/ui/toast";
import { locales } from "@/i18n/config";
import { VISIBILITIES } from "@/lib/domain";

export function SettingsForm({ initial }: { initial: SettingsInput }) {
  const t = useTranslations("settings");
  const common = useTranslations("common");
  const [values, setValues] = useState(initial);
  const { run, pending } = useAction();
  return (
    <Form
      className="flex w-full flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        run(() => saveSettings(values), {
          // The language may just have changed, so the message is read after the page has.
          onSuccess: () => toastManager.add({ type: "success", title: t("saved") }),
        });
      }}
    >
      <Field>
        <FieldLabel>{t("displayName")}</FieldLabel>
        <Input
          autoComplete="name"
          maxLength={50}
          name="displayName"
          onChange={(event) => setValues({ ...values, displayName: event.target.value })}
          required
          value={values.displayName}
        />
      </Field>
      <Field>
        <FieldLabel>{t("bio")}</FieldLabel>
        <Textarea
          maxLength={280}
          name="bio"
          onChange={(event) => setValues({ ...values, bio: event.target.value })}
          value={values.bio}
        />
        <FieldDescription>{t("bioHint")}</FieldDescription>
      </Field>
      <Field>
        <FieldLabel>{t("language")}</FieldLabel>
        <OptionSelect
          label={t("language")}
          onChange={(locale) => setValues({ ...values, locale })}
          options={locales.map((value) => ({ value, label: common(`locale.${value}`) }))}
          value={values.locale}
        />
      </Field>
      <Field>
        <FieldLabel>{t("visibility")}</FieldLabel>
        <OptionSelect
          label={t("visibility")}
          onChange={(visibility) => setValues({ ...values, visibility })}
          options={VISIBILITIES.map((value) => ({ value, label: common(`visibility.${value}`) }))}
          value={values.visibility}
        />
        <FieldDescription>
          {values.visibility === "public" ? t("visibilityPublic") : t("visibilityPrivate")}
        </FieldDescription>
      </Field>
      <Button className="self-start" loading={pending} type="submit">
        {common("actions.save")}
      </Button>
    </Form>
  );
}
