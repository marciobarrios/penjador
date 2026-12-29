"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { saveKit } from "@/actions/admin/kits";
import { OptionSelect } from "@/components/app/option-select";
import { useAction } from "@/components/app/use-action";
import { ClubPicker } from "@/components/shirt/club-picker";
import { ColorPicker } from "@/components/shirt/color-picker";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Form } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { KIT_KINDS, PATTERNS, seasonLabel } from "@/lib/domain";
import type { KitDetail } from "@/server/admin/kits";
import type { Club } from "@/server/clubs";

export function KitForm({ kit }: { kit: KitDetail }) {
  const t = useTranslations("admin.kit");
  const kinds = useTranslations("common.kind");
  const patterns = useTranslations("common.pattern");
  const actions = useTranslations("common.actions");
  const [club, setClub] = useState<Club | null>({
    id: kit.clubId,
    slug: kit.clubSlug,
    name: kit.clubName,
    country: kit.clubCountry,
    kind: kit.clubKind,
  });
  const [season, setSeason] = useState(String(kit.seasonStart));
  const [span, setSpan] = useState<"0" | "1">(kit.seasonEnd === kit.seasonStart ? "0" : "1");
  const [kind, setKind] = useState(kit.kind);
  const [maker, setMaker] = useState(kit.maker ?? "");
  const [sponsor, setSponsor] = useState(kit.sponsor ?? "");
  const [colors, setColors] = useState(kit.colors);
  const [pattern, setPattern] = useState(kit.pattern);
  const [referenceUrl, setReferenceUrl] = useState(kit.referenceUrl ?? "");
  const { run, pending } = useAction();
  const start = Number(season);

  return (
    <div className="rounded-xl border bg-card p-4">
      <Form
        className="flex w-full flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          if (club === null) {
            return;
          }
          run(
            () =>
              saveKit({
                id: kit.id,
                clubId: club.id,
                seasonStart: start,
                seasonEnd: start + Number(span),
                kind,
                maker,
                sponsor,
                colors,
                pattern,
                referenceUrl,
              }),
            { success: t("saved") },
          );
        }}
      >
        <Field>
          <FieldLabel>{t("club")}</FieldLabel>
          <ClubPicker label={t("club")} onChange={setClub} value={club} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field>
            <FieldLabel>{t("season")}</FieldLabel>
            <Input
              inputMode="numeric"
              max={2100}
              min={1870}
              name="season"
              onChange={(event) => setSeason(event.target.value)}
              required
              type="number"
              value={season}
            />
          </Field>
          <Field>
            <FieldLabel>{t("span")}</FieldLabel>
            <OptionSelect<"0" | "1">
              label={t("span")}
              onChange={setSpan}
              options={[
                { value: "1", label: seasonLabel(start, start + 1) },
                { value: "0", label: String(start) },
              ]}
              value={span}
            />
          </Field>
          <Field>
            <FieldLabel>{t("kind")}</FieldLabel>
            <OptionSelect
              label={t("kind")}
              onChange={setKind}
              options={KIT_KINDS.map((value) => ({ value, label: kinds(value) }))}
              value={kind}
            />
          </Field>
          <Field>
            <FieldLabel>{t("pattern")}</FieldLabel>
            <OptionSelect
              label={t("pattern")}
              onChange={setPattern}
              options={PATTERNS.map((value) => ({ value, label: patterns(value) }))}
              value={pattern}
            />
          </Field>
          <Field>
            <FieldLabel>{t("maker")}</FieldLabel>
            <Input maxLength={60} name="maker" onChange={(event) => setMaker(event.target.value)} value={maker} />
          </Field>
          <Field>
            <FieldLabel>{t("sponsor")}</FieldLabel>
            <Input maxLength={80} name="sponsor" onChange={(event) => setSponsor(event.target.value)} value={sponsor} />
          </Field>
        </div>
        <Field>
          <FieldLabel>{t("colors")}</FieldLabel>
          <ColorPicker label={t("colors")} onChange={setColors} value={colors} />
        </Field>
        <Field>
          <FieldLabel>{t("referenceUrl")}</FieldLabel>
          <Input
            maxLength={500}
            name="referenceUrl"
            onChange={(event) => setReferenceUrl(event.target.value)}
            type="url"
            value={referenceUrl}
          />
          <FieldDescription>{t("referenceHint")}</FieldDescription>
        </Field>
        <Button className="self-start" disabled={club === null} loading={pending} type="submit">
          {actions("save")}
        </Button>
      </Form>
    </div>
  );
}
