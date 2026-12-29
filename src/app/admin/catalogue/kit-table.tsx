"use client";

import { CheckIcon } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { approveKits } from "@/actions/admin/kits";
import { KitStatusBadge } from "@/components/admin/kit-status";
import { useAction } from "@/components/app/use-action";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { seasonLabel } from "@/lib/domain";
import type { KitSummary } from "@/server/admin/kits";

export function KitTable({ kits }: { kits: Array<KitSummary & { duplicates: number }> }) {
  const t = useTranslations("admin.kits");
  const kinds = useTranslations("common.kind");
  const [chosen, setChosen] = useState<ReadonlyArray<number>>([]);
  const { run, pending } = useAction();
  const waiting = kits.filter((kit) => kit.status === "pending").map((kit) => kit.id);
  // Only what is on screen and still waiting can be approved, whatever was ticked before.
  const selected = chosen.filter((id) => waiting.includes(id));
  const name = (kit: KitSummary) =>
    `${kit.clubName} ${seasonLabel(kit.seasonStart, kit.seasonEnd)} ${kinds(kit.kind).toLowerCase()}`;
  return (
    <div className="flex flex-col gap-3">
      {waiting.length > 0 && (
        <div className="flex flex-wrap items-center gap-3">
          <Button
            disabled={selected.length === 0}
            loading={pending}
            onClick={() => run(() => approveKits([...selected]), { success: t("approvedToast") })}
            size="sm"
          >
            <CheckIcon />
            {t("approveSelected", { count: selected.length })}
          </Button>
          <p className="text-muted-foreground text-sm">{t("selectHint")}</p>
        </div>
      )}
      <Table variant="card">
        <TableHeader>
          <TableRow>
            <TableHead>
              <Checkbox
                aria-label={t("selectAll")}
                checked={waiting.length > 0 && selected.length === waiting.length}
                disabled={waiting.length === 0}
                indeterminate={selected.length > 0 && selected.length < waiting.length}
                onCheckedChange={(isChecked) => setChosen(isChecked ? waiting : [])}
              />
            </TableHead>
            <TableHead>{t("shirt")}</TableHead>
            <TableHead className="max-md:hidden">{t("kind")}</TableHead>
            <TableHead className="max-lg:hidden">{t("maker")}</TableHead>
            <TableHead className="max-lg:hidden">{t("sponsor")}</TableHead>
            <TableHead className="text-end max-sm:hidden">{t("shirts")}</TableHead>
            <TableHead className="max-sm:w-0 max-sm:px-0">
              <span className="max-sm:hidden">{t("statusLabel")}</span>
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {kits.map((kit) => (
            <TableRow key={kit.id}>
              <TableCell>
                <Checkbox
                  aria-label={t("select", { name: name(kit) })}
                  checked={selected.includes(kit.id)}
                  disabled={kit.status !== "pending"}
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
                    {kit.clubName} {seasonLabel(kit.seasonStart, kit.seasonEnd)}
                  </Link>
                  <span className="text-muted-foreground leading-snug md:hidden">
                    {kinds(kit.kind)}
                    <span className="sm:hidden"> · {t("shirtCount", { count: kit.shirts })}</span>
                  </span>
                  <span className="flex flex-wrap gap-1">
                    <span className="sm:hidden">
                      <KitStatusBadge status={kit.status} />
                    </span>
                    {kit.duplicates > 0 && <Badge variant="info">{t("alike", { count: kit.duplicates })}</Badge>}
                  </span>
                </div>
              </TableCell>
              <TableCell className="max-md:hidden">{kinds(kit.kind)}</TableCell>
              <TableCell className="whitespace-normal max-lg:hidden">{kit.maker ?? "–"}</TableCell>
              <TableCell className="whitespace-normal max-lg:hidden">{kit.sponsor ?? "–"}</TableCell>
              <TableCell className="text-end tabular-nums max-sm:hidden">{kit.shirts}</TableCell>
              <TableCell className="max-sm:px-0">
                <span className="max-sm:hidden">
                  <KitStatusBadge status={kit.status} />
                </span>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}
