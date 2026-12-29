"use client";

import { CheckIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { approveKits, mergeKits } from "@/actions/admin/kits";
import { ConfirmButton } from "@/components/app/confirm-button";
import { OptionSelect } from "@/components/app/option-select";
import { useAction } from "@/components/app/use-action";
import { Button } from "@/components/ui/button";

export function ApproveKit({ id }: { id: number }) {
  const t = useTranslations("admin.kit");
  const { run, pending } = useAction();
  return (
    <Button loading={pending} onClick={() => run(() => approveKits([id]), { success: t("approved") })}>
      <CheckIcon />
      {t("approve")}
    </Button>
  );
}

/** Merging cannot be undone, so it says which entry disappears before doing it. */
export function MergeButton({
  source,
  target,
  label,
}: {
  source: { id: number; name: string; shirts: number };
  target: { id: number; name: string };
  label: string;
}) {
  const t = useTranslations("admin.kit");
  const router = useRouter();
  return (
    <ConfirmButton
      action={() => mergeKits(source.id, target.id)}
      confirm={t("merge")}
      description={t("mergeDescription", { source: source.name, target: target.name, count: source.shirts })}
      onSuccess={() => router.push(`/admin/catalogue/${target.id}`)}
      size="sm"
      success={t("merged")}
      title={t("mergeTitle")}
      variant="outline"
    >
      {label}
    </ConfirmButton>
  );
}

/** For a duplicate the list above did not spot: any other entry of the same club. */
export function MergeInto({
  source,
  targets,
}: {
  source: { id: number; name: string; shirts: number };
  targets: Array<{ id: number; name: string }>;
}) {
  const t = useTranslations("admin.kit");
  const [chosen, setChosen] = useState("");
  const target = targets.find(({ id }) => String(id) === chosen);
  return (
    <div className="flex flex-wrap items-center gap-2">
      <div className="flex w-full flex-col sm:w-80">
        <OptionSelect
          label={t("mergeTarget")}
          onChange={setChosen}
          options={[
            { value: "", label: t("mergeTarget") },
            ...targets.map(({ id, name }) => ({ value: String(id), label: name })),
          ]}
          value={chosen}
        />
      </div>
      {target !== undefined && <MergeButton label={t("mergeThis")} source={source} target={target} />}
    </div>
  );
}
