"use client";

import { PencilIcon, PlusIcon, Trash2Icon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { deletePeriod, savePeriod } from "@/actions/admin/clubs";
import { ConfirmButton } from "@/components/app/confirm-button";
import { OptionSelect } from "@/components/app/option-select";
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
import { Field, FieldLabel } from "@/components/ui/field";
import { Form } from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { KitPeriod } from "@/server/admin/clubs";

function PeriodDialog({ clubId, period }: { clubId: number; period?: KitPeriod }) {
  const t = useTranslations("admin.periods");
  const actions = useTranslations("common.actions");
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<KitPeriod["kind"]>(period?.kind ?? "maker");
  const [value, setValue] = useState(period?.value ?? "");
  const [startYear, setStartYear] = useState(period === undefined ? "" : String(period.startYear));
  const [endYear, setEndYear] = useState(period === undefined ? "" : String(period.endYear));
  const [sourceUrl, setSourceUrl] = useState(period?.sourceUrl ?? "");
  const { run, pending } = useAction();
  const title = period === undefined ? t("add") : t("edit");
  return (
    <Dialog
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setKind(period?.kind ?? "maker");
          setValue(period?.value ?? "");
          setStartYear(period === undefined ? "" : String(period.startYear));
          setEndYear(period === undefined ? "" : String(period.endYear));
          setSourceUrl(period?.sourceUrl ?? "");
        }
      }}
      open={open}
    >
      {period === undefined ? (
        <DialogTrigger render={<Button size="sm" variant="outline" />}>
          <PlusIcon />
          {title}
        </DialogTrigger>
      ) : (
        <DialogTrigger render={<Button aria-label={`${title}: ${period.value}`} size="icon-sm" variant="ghost" />}>
          <PencilIcon />
        </DialogTrigger>
      )}
      <DialogPopup closeProps={{ "aria-label": actions("close") }}>
        <Form
          className="contents"
          onSubmit={(event) => {
            event.preventDefault();
            run(
              () =>
                savePeriod(clubId, period?.id ?? null, {
                  kind,
                  value,
                  startYear: Number(startYear),
                  endYear: Number(endYear),
                  sourceUrl,
                }),
              { success: t("saved"), onSuccess: () => setOpen(false) },
            );
          }}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
          </DialogHeader>
          <DialogPanel className="flex flex-col gap-4">
            <Field>
              <FieldLabel>{t("kind")}</FieldLabel>
              <OptionSelect<KitPeriod["kind"]>
                label={t("kind")}
                onChange={setKind}
                options={[
                  { value: "maker", label: t("kinds.maker") },
                  { value: "sponsor", label: t("kinds.sponsor") },
                ]}
                value={kind}
              />
            </Field>
            <Field>
              <FieldLabel>{t("value")}</FieldLabel>
              <Input
                maxLength={80}
                name="value"
                onChange={(event) => setValue(event.target.value)}
                required
                value={value}
              />
            </Field>
            <div className="grid w-full grid-cols-2 gap-4">
              <Field>
                <FieldLabel>{t("startYear")}</FieldLabel>
                <Input
                  max={2100}
                  min={1870}
                  name="startYear"
                  onChange={(event) => setStartYear(event.target.value)}
                  required
                  type="number"
                  value={startYear}
                />
              </Field>
              <Field>
                <FieldLabel>{t("endYear")}</FieldLabel>
                <Input
                  max={2100}
                  min={startYear === "" ? 1870 : Number(startYear)}
                  name="endYear"
                  onChange={(event) => setEndYear(event.target.value)}
                  required
                  type="number"
                  value={endYear}
                />
              </Field>
            </div>
            <Field>
              <FieldLabel>{t("source")}</FieldLabel>
              <Input
                maxLength={500}
                name="sourceUrl"
                onChange={(event) => setSourceUrl(event.target.value)}
                required
                type="url"
                value={sourceUrl}
              />
            </Field>
          </DialogPanel>
          <DialogFooter>
            <DialogClose render={<Button variant="ghost" />}>{actions("cancel")}</DialogClose>
            <Button loading={pending} type="submit">
              {actions("save")}
            </Button>
          </DialogFooter>
        </Form>
      </DialogPopup>
    </Dialog>
  );
}

export function Periods({ clubId, periods }: { clubId: number; periods: Array<KitPeriod> }) {
  const t = useTranslations("admin.periods");
  const actions = useTranslations("common.actions");
  return (
    <section className="flex min-w-0 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-extrabold text-2xl">{t("title")}</h2>
        <PeriodDialog clubId={clubId} />
      </div>
      {periods.length === 0 ? (
        <p className="text-muted-foreground">{t("empty")}</p>
      ) : (
        <Table variant="card">
          <TableHeader>
            <TableRow>
              <TableHead>{t("value")}</TableHead>
              <TableHead>{t("years")}</TableHead>
              <TableHead>
                <span className="sr-only">{t("actions")}</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {periods.map((period) => (
              <TableRow key={period.id}>
                <TableCell className="whitespace-normal">
                  <div className="flex flex-col gap-1">
                    <span className="font-medium leading-snug">{period.value}</span>
                    <span className="text-muted-foreground">{t(`kinds.${period.kind}`)}</span>
                  </div>
                </TableCell>
                <TableCell className="tabular-nums">
                  <a
                    className="underline underline-offset-4"
                    href={period.sourceUrl}
                    rel="noreferrer"
                    title={t("source")}
                  >
                    {period.startYear}–{period.endYear}
                  </a>
                </TableCell>
                <TableCell>
                  <div className="flex justify-end gap-1">
                    <PeriodDialog clubId={clubId} period={period} />
                    <ConfirmButton
                      action={() => deletePeriod(period.id)}
                      aria-label={`${actions("delete")}: ${period.value}`}
                      confirm={actions("delete")}
                      description={t("deleteDescription")}
                      size="icon-sm"
                      success={t("deleted")}
                      title={t("deleteTitle", { value: period.value })}
                      variant="ghost"
                    >
                      <Trash2Icon />
                    </ConfirmButton>
                  </div>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </section>
  );
}
