"use client";

import { BanIcon, ListPlusIcon, UndoIcon } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { decideRequests } from "@/actions/admin/drawings";
import { useAction } from "@/components/app/use-action";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { seasonLabel } from "@/lib/domain";
import type { DrawingRequest } from "@/lib/drawing";
import type { QueuedKit } from "@/server/admin/drawing-queue";

const DECISIONS = [
  { decision: "next", label: "toNext", icon: ListPlusIcon, variant: "default" },
  { decision: "never", label: "toNever", icon: BanIcon, variant: "outline" },
  { decision: "open", label: "toOpen", icon: UndoIcon, variant: "outline" },
] as const;

export function QueueTable({
  kits,
  show,
}: {
  kits: Array<Omit<QueuedKit, "lent"> & { lentPhotos: number }>;
  show: DrawingRequest;
}) {
  const t = useTranslations("admin.drawings.queue");
  const kinds = useTranslations("common.kind");
  const [chosen, setChosen] = useState<ReadonlyArray<number>>([]);
  const { run, pending } = useAction();
  // Those already decided leave the table, whatever was ticked before.
  const selected = kits.filter(({ id }) => chosen.includes(id)).map(({ id }) => id);
  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        {DECISIONS.filter(({ decision }) => decision !== show).map(({ decision, label, icon: Icon, variant }) => (
          <Button
            disabled={selected.length === 0 || pending}
            key={decision}
            onClick={() => run(() => decideRequests(selected, decision), { success: t("saved") })}
            size="sm"
            variant={variant}
          >
            <Icon />
            {t(label)}
          </Button>
        ))}
        <p aria-live="polite" className="text-muted-foreground text-sm tabular-nums">
          {t("selected", { count: selected.length })}
        </p>
      </div>
      <Table variant="card">
        <TableHeader>
          <TableRow>
            <TableHead>
              <Checkbox
                aria-label={t("selectAll")}
                checked={selected.length === kits.length}
                indeterminate={selected.length > 0 && selected.length < kits.length}
                onCheckedChange={(isChecked) => setChosen(isChecked ? kits.map(({ id }) => id) : [])}
              />
            </TableHead>
            <TableHead>{t("shirt")}</TableHead>
            <TableHead className="max-md:hidden">{t("kind")}</TableHead>
            <TableHead className="max-lg:hidden">{t("maker")}</TableHead>
            <TableHead className="max-lg:hidden">{t("sponsor")}</TableHead>
            <TableHead className="text-end max-sm:hidden">{t("people")}</TableHead>
            <TableHead className="text-end max-sm:hidden">{t("lent")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {kits.map((kit) => {
            const name = `${kit.clubName} ${seasonLabel(kit.seasonStart, kit.seasonEnd)}`;
            return (
              <TableRow key={kit.id}>
                <TableCell>
                  <Checkbox
                    aria-label={t("select", { name: `${name} ${kinds(kit.kind).toLowerCase()}` })}
                    checked={selected.includes(kit.id)}
                    onCheckedChange={(isChecked) =>
                      setChosen(isChecked ? [...selected, kit.id] : selected.filter((id) => id !== kit.id))
                    }
                  />
                </TableCell>
                <TableCell className="whitespace-normal">
                  <div className="flex flex-col items-start gap-1">
                    <Link
                      className="font-medium leading-snug underline-offset-4 hover:underline"
                      href={`/admin/catalogue/${kit.id}`}
                    >
                      {name}
                    </Link>
                    <span className="text-muted-foreground leading-snug md:hidden">
                      {kinds(kit.kind)}
                      <span className="sm:hidden">
                        {" "}
                        · {t("peopleCount", { count: kit.people })}
                        {kit.lentPhotos > 0 && ` · ${t("lentCount", { count: kit.lentPhotos })}`}
                      </span>
                    </span>
                  </div>
                </TableCell>
                <TableCell className="max-md:hidden">{kinds(kit.kind)}</TableCell>
                <TableCell className="whitespace-normal max-lg:hidden">{kit.maker ?? "–"}</TableCell>
                <TableCell className="whitespace-normal max-lg:hidden">{kit.sponsor ?? "–"}</TableCell>
                <TableCell className="text-end tabular-nums max-sm:hidden">{kit.people}</TableCell>
                <TableCell className="text-end tabular-nums max-sm:hidden">{kit.lentPhotos}</TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </div>
  );
}
