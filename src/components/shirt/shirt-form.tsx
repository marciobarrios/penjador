"use client";

import { ChevronDownIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { ReactNode } from "react";
import type { ShirtInput } from "@/actions/shirts";
import { OptionSelect } from "@/components/app/option-select";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Form } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { toastManager } from "@/components/ui/toast";
import { CONDITIONS, KIT_KINDS, PATTERNS, seasonLabel, SHIRT_STATES, VERSIONS, VISIBILITIES } from "@/lib/domain";
import { toInput } from "@/lib/shirt-form";
import type { ShirtValues } from "@/lib/shirt-form";
import type { Suggestion } from "@/server/identify";
import type { Photos } from "./use-photos";
import { ClubPicker } from "./club-picker";
import { ColorPicker } from "./color-picker";
import { KitArt } from "./kit-art";
import { Lookalikes, MatchSource } from "./match-source";
import { PhotoEditor } from "./photo-editor";
import { Verdict } from "./verdict";

const NONE = "none";

/** What is already filled in must be seen, above all when it was the AI. */
const hasDetails = ({ player, number, size, labelCode, notes, price, version, boughtOn }: ShirtValues) =>
  [player, number, size, labelCode, notes, price].some((text) => text !== "") ||
  [version, boughtOn].some((value) => value !== null);

export function ShirtForm({
  initial,
  photos,
  suggestion,
  isHidden = false,
  submitLabel,
  pending,
  onSubmit,
  children,
}: {
  initial: ShirtValues;
  photos: Photos;
  /** What the AI read, to show next to each field how far to trust it. */
  suggestion?: Suggestion;
  /** An admin made it private: who can see it is not up to the owner. */
  isHidden?: boolean;
  submitLabel: string;
  pending: boolean;
  onSubmit: (input: ShirtInput) => void;
  children?: ReactNode;
}) {
  const t = useTranslations("shirt");
  const common = useTranslations("common");
  const [values, setValues] = useState(initial);
  const set = (change: Partial<ShirtValues>) => setValues((current) => ({ ...current, ...change }));
  const year = Number(values.season);
  const hasYear = /^\d{4}$/.test(values.season);

  // A verdict only holds while the field still says what the AI read, about the same club.
  const isSameClub = suggestion !== undefined && values.club?.id === suggestion.club?.id && values.club !== null;
  const verdict = (field: "maker" | "sponsor" | "season", isUntouched: boolean) =>
    suggestion !== undefined && isSameClub && isUntouched ? <Verdict value={suggestion.check[field]} /> : null;
  const isAsFound = values.season === String(suggestion?.season ?? "") && values.kind === suggestion?.kind;
  const range = isSameClub ? (suggestion?.check.range ?? null) : null;

  const text = (field: "maker" | "sponsor" | "player" | "number" | "size" | "labelCode", maxLength: number) => (
    <Input
      maxLength={maxLength}
      name={field}
      onChange={(event) => set({ [field]: event.target.value })}
      value={values[field]}
    />
  );

  return (
    <Form
      className="flex w-full flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        const input = toInput(values, photos.photos);
        if (input === null) {
          toastManager.add({ type: "error", title: common("errors.invalid") });
          return;
        }
        onSubmit(input);
      }}
    >
      <Field>
        <FieldLabel>{t("form.club")}</FieldLabel>
        <ClubPicker
          label={t("form.club")}
          onChange={(club) => set({ club, isSingleYear: club?.kind === "national" })}
          value={values.club}
        />
        {suggestion !== undefined && suggestion.teamName !== null && values.club === null && (
          <FieldDescription>{t("add.unknownTeam", { team: suggestion.teamName })}</FieldDescription>
        )}
        {suggestion !== undefined && suggestion.otherClubs.length > 0 && (
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="text-muted-foreground">{t("add.otherClubs")}</span>
            {suggestion.otherClubs
              .filter(({ id }) => id !== values.club?.id)
              .map((club) => (
                <Button
                  key={club.id}
                  onClick={() => set({ club, isSingleYear: club.kind === "national" })}
                  size="xs"
                  variant="outline"
                >
                  {club.name}
                </Button>
              ))}
          </div>
        )}
      </Field>

      <div className="grid gap-5 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Field>
            <FieldLabel>
              {t("form.season")}
              {verdict("season", values.season === String(suggestion?.season ?? "") && hasYear)}
            </FieldLabel>
            <Input
              inputMode="numeric"
              maxLength={4}
              name="season"
              onChange={(event) => set({ season: event.target.value.replaceAll(/\D/g, "") })}
              pattern="(18|19|20)\d\d"
              placeholder="1998"
              required
              value={values.season}
            />
            <FieldDescription>
              {hasYear ? seasonLabel(year, values.isSingleYear ? year : year + 1) : t("form.seasonHint")}
            </FieldDescription>
          </Field>
          {/* Out of the field: inside, the switch would be read out as the season. */}
          <Label className="font-normal">
            <Switch checked={values.isSingleYear} onCheckedChange={(isSingleYear) => set({ isSingleYear })} />
            {t("form.singleYear")}
          </Label>
        </div>
        <Field>
          <FieldLabel>{t("form.kind")}</FieldLabel>
          <OptionSelect
            label={t("form.kind")}
            onChange={(kind) => set({ kind })}
            options={KIT_KINDS.map((value) => ({ value, label: common(`kind.${value}`) }))}
            value={values.kind}
          />
        </Field>
        <Field>
          <FieldLabel>
            {t("form.maker")}
            {verdict("maker", values.maker !== "" && values.maker === suggestion?.maker)}
          </FieldLabel>
          {text("maker", 60)}
        </Field>
        <Field>
          <FieldLabel>
            {t("form.sponsor")}
            {verdict("sponsor", values.sponsor !== "" && values.sponsor === suggestion?.sponsor)}
          </FieldLabel>
          {text("sponsor", 80)}
        </Field>
      </div>
      {suggestion !== undefined && suggestion.source !== null && isSameClub && isAsFound && (
        <MatchSource source={suggestion.source} />
      )}
      {suggestion !== undefined && suggestion.lookalikes.length > 0 && isSameClub && (
        <Lookalikes
          lookalikes={suggestion.lookalikes}
          onChoose={({ club, season, kind }) =>
            set({ club, season: String(season), kind, isSingleYear: club.kind === "national" })
          }
        />
      )}
      {range !== null && suggestion?.source?.from !== "photos" && (
        <p className="rounded-lg bg-muted px-3 py-2 text-sm">
          {t(range.start === range.end ? "check.rangeOne" : "check.range", {
            club: values.club?.name ?? "",
            start: seasonLabel(range.start, range.start + 1),
            end: seasonLabel(range.end, range.end + 1),
          })}
        </p>
      )}

      <div className="flex gap-5">
        <div className="flex min-w-0 flex-1 flex-col gap-5">
          <div className="flex flex-col gap-2">
            <Label>{t("form.colors")}</Label>
            <ColorPicker label={t("form.colors")} onChange={(colors) => set({ colors })} value={values.colors} />
          </div>
          <Field>
            <FieldLabel>{t("form.pattern")}</FieldLabel>
            <OptionSelect
              label={t("form.pattern")}
              onChange={(pattern) => set({ pattern })}
              options={PATTERNS.map((value) => ({ value, label: common(`pattern.${value}`) }))}
              value={values.pattern}
            />
          </Field>
        </div>
        <div className="hidden w-32 shrink-0 items-start sm:flex">
          <KitArt colors={values.colors} pattern={values.pattern} />
        </div>
      </div>

      <div className="grid gap-5 sm:grid-cols-2">
        <Field>
          <FieldLabel>{t("form.state")}</FieldLabel>
          <OptionSelect
            label={t("form.state")}
            onChange={(state) => set({ state })}
            options={SHIRT_STATES.map((value) => ({ value, label: common(`state.${value}`) }))}
            value={values.state}
          />
        </Field>
        <Field>
          <FieldLabel>{t("form.visibility")}</FieldLabel>
          <OptionSelect
            disabled={isHidden}
            label={t("form.visibility")}
            onChange={(visibility) => set({ visibility })}
            options={VISIBILITIES.map((value) => ({ value, label: common(`visibility.${value}`) }))}
            value={values.visibility}
          />
          {isHidden && <FieldDescription>{common("hidden")}</FieldDescription>}
        </Field>
      </div>

      {values.state === "owned" && (
        <div className="grid items-end gap-5 sm:grid-cols-2">
          <Field>
            <FieldLabel>{t("form.condition")}</FieldLabel>
            <OptionSelect
              label={t("form.condition")}
              onChange={(next) => set({ condition: next === NONE ? null : next })}
              options={[
                { value: NONE, label: t("form.none") },
                ...CONDITIONS.map((value) => ({ value, label: common(`condition.${value}`) })),
              ]}
              value={values.condition ?? NONE}
            />
          </Field>
          <div className="flex flex-wrap gap-x-6 gap-y-3 sm:h-9 sm:items-center">
            <Label className="font-normal">
              <Switch checked={values.isSigned} onCheckedChange={(isSigned) => set({ isSigned })} />
              {t("form.signed")}
            </Label>
            <Label className="font-normal">
              <Switch checked={values.isLimited} onCheckedChange={(isLimited) => set({ isLimited })} />
              {t("form.limited")}
            </Label>
          </div>
        </div>
      )}

      <Collapsible defaultOpen={hasDetails(initial)}>
        <CollapsibleTrigger className="group" render={<Button variant="ghost" />}>
          <ChevronDownIcon className="transition-transform group-data-panel-open:rotate-180" />
          {t("form.more")}
        </CollapsibleTrigger>
        <CollapsiblePanel>
          <div className="flex flex-col gap-5 pt-4">
            <div className="grid grid-cols-2 gap-5">
              <Field>
                <FieldLabel>{t("form.player")}</FieldLabel>
                {text("player", 60)}
              </Field>
              <Field>
                <FieldLabel>{t("form.number")}</FieldLabel>
                {text("number", 4)}
              </Field>
              <Field>
                <FieldLabel>{t("form.size")}</FieldLabel>
                {text("size", 12)}
              </Field>
              <Field>
                <FieldLabel>{t("form.labelCode")}</FieldLabel>
                {text("labelCode", 40)}
              </Field>
              <Field>
                <FieldLabel>{t("form.version")}</FieldLabel>
                <OptionSelect
                  label={t("form.version")}
                  onChange={(next) => set({ version: next === NONE ? null : next })}
                  options={[
                    { value: NONE, label: t("form.none") },
                    ...VERSIONS.map((value) => ({ value, label: common(`version.${value}`) })),
                  ]}
                  value={values.version ?? NONE}
                />
              </Field>
              <Field>
                <FieldLabel>{t("form.price")}</FieldLabel>
                <Input
                  inputMode="decimal"
                  name="price"
                  onChange={(event) => set({ price: event.target.value })}
                  pattern="\d{1,6}([.,]\d{1,2})?"
                  value={values.price}
                />
                <FieldDescription>{t("form.priceHint")}</FieldDescription>
              </Field>
              <Field>
                <FieldLabel>{t("form.boughtOn")}</FieldLabel>
                <Input
                  name="boughtOn"
                  onChange={(event) => set({ boughtOn: event.target.value === "" ? null : event.target.value })}
                  type="date"
                  value={values.boughtOn ?? ""}
                />
                <FieldDescription>{t("form.priceHint")}</FieldDescription>
              </Field>
            </div>
            <Label className="font-normal">
              <Switch checked={values.longSleeves} onCheckedChange={(longSleeves) => set({ longSleeves })} />
              {t("form.longSleeves")}
            </Label>
            <Field>
              <FieldLabel>{t("form.notes")}</FieldLabel>
              <Textarea
                maxLength={2000}
                name="notes"
                onChange={(event) => set({ notes: event.target.value })}
                value={values.notes}
              />
              <FieldDescription>{t("form.notesHint")}</FieldDescription>
            </Field>
          </div>
        </CollapsiblePanel>
      </Collapsible>

      <div className="flex flex-col gap-2">
        <Label>{t("form.photos")}</Label>
        <PhotoEditor {...photos} />
        {photos.photos.length > 0 && (
          <div className="flex flex-col gap-1">
            <Label className="font-normal">
              <Switch checked={values.lendsPhotos} onCheckedChange={(lendsPhotos) => set({ lendsPhotos })} />
              {t("form.lendsPhotos")}
            </Label>
            <p className="text-muted-foreground text-sm">{t("form.lendsPhotosHint")}</p>
          </div>
        )}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <Button loading={pending} size="xl" type="submit">
          {submitLabel}
        </Button>
        {children}
      </div>
    </Form>
  );
}
