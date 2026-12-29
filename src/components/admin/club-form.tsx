"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import type { ClubForm } from "@/actions/admin/clubs";
import { OptionSelect } from "@/components/app/option-select";
import { ColorPicker } from "@/components/shirt/color-picker";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import type { Color } from "@/lib/domain";

/** The fields of a club, and what they hold. Used to add one and to change one. */
export function useClubForm(initial?: {
  name: string;
  kind: "club" | "national";
  country: string | null;
  aliases: Array<string>;
  colors: Array<Color>;
}) {
  const [name, setName] = useState(initial?.name ?? "");
  const [kind, setKind] = useState(initial?.kind ?? "club");
  const [country, setCountry] = useState(initial?.country ?? "");
  const [aliases, setAliases] = useState(initial?.aliases.join("\n") ?? "");
  const [colors, setColors] = useState(initial?.colors ?? []);
  const values: ClubForm = { name, kind, country, aliases: aliases.split("\n"), colors };
  const reset = () => {
    setName("");
    setKind("club");
    setCountry("");
    setAliases("");
    setColors([]);
  };
  return { values, aliases, setName, setKind, setCountry, setAliases, setColors, reset };
}

export function ClubFields({ form }: { form: ReturnType<typeof useClubForm> }) {
  const t = useTranslations("admin.clubs");
  const { values } = form;
  return (
    <>
      <Field>
        <FieldLabel>{t("name")}</FieldLabel>
        <Input
          maxLength={100}
          minLength={2}
          name="name"
          onChange={(event) => form.setName(event.target.value)}
          required
          value={values.name}
        />
      </Field>
      <div className="grid w-full gap-4 sm:grid-cols-2">
        <Field>
          <FieldLabel>{t("kind")}</FieldLabel>
          <OptionSelect<"club" | "national">
            label={t("kind")}
            onChange={form.setKind}
            options={[
              { value: "club", label: t("kinds.club") },
              { value: "national", label: t("kinds.national") },
            ]}
            value={values.kind}
          />
        </Field>
        <Field>
          <FieldLabel>{t("country")}</FieldLabel>
          <Input
            maxLength={6}
            name="country"
            onChange={(event) => form.setCountry(event.target.value)}
            placeholder="ES"
            value={values.country}
          />
          <FieldDescription>{t("countryHint")}</FieldDescription>
        </Field>
      </div>
      <Field>
        <FieldLabel>{t("aliases")}</FieldLabel>
        <Textarea name="aliases" onChange={(event) => form.setAliases(event.target.value)} value={form.aliases} />
        <FieldDescription>{t("aliasesHint")}</FieldDescription>
      </Field>
      <Field>
        <FieldLabel>{t("colors")}</FieldLabel>
        <ColorPicker label={t("colors")} onChange={form.setColors} value={values.colors} />
      </Field>
    </>
  );
}
