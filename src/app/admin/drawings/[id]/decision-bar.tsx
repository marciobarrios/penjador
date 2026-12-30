"use client";

import { CheckIcon, PencilIcon, UndoIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { decideDrawing } from "@/actions/admin/drawings";
import type { Decision } from "@/actions/admin/drawings";
import { useAction } from "@/components/app/use-action";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Textarea } from "@/components/ui/textarea";
import type { DrawingStatus } from "@/lib/drawing";

/** After a decision it goes on to the next shirt that waits for one. */
export function DecisionBar({
  id,
  version,
  status,
  comment,
  nextPending,
}: {
  id: string;
  version: string;
  status: DrawingStatus;
  comment: string;
  nextPending: string | null;
}) {
  const t = useTranslations("admin.drawings");
  const actions = useTranslations("common.actions");
  const router = useRouter();
  const { run, pending } = useAction();
  const [isAsking, setIsAsking] = useState(false);
  const [text, setText] = useState("");
  const decide = (decision: Decision, success: string) =>
    run(() => decideDrawing(id, version, decision), {
      success,
      onSuccess: () => {
        if (decision.status !== "pending") {
          router.push(nextPending === null ? "/admin/drawings" : `/admin/drawings/${nextPending}`);
        }
      },
    });
  return (
    <div className="sticky bottom-3 z-10 flex flex-col gap-3 rounded-xl border bg-card p-3 shadow-lg sm:p-4">
      {comment !== "" && (
        <div>
          <p className="font-medium text-sm">{t(status === "changes" ? "asked" : "askedBefore")}</p>
          <p className="whitespace-pre-line">{comment}</p>
        </div>
      )}
      {isAsking ? (
        <form
          className="flex flex-col gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            decide({ status: "changes", comment: text }, t("sent"));
          }}
        >
          <Field>
            <FieldLabel>{t("changesLabel")}</FieldLabel>
            <Textarea
              autoFocus
              maxLength={2000}
              onChange={(event) => setText(event.target.value)}
              placeholder={t("changesPlaceholder")}
              required
              value={text}
            />
          </Field>
          <div className="flex flex-wrap justify-end gap-2">
            <Button disabled={pending} onClick={() => setIsAsking(false)} type="button" variant="ghost">
              {actions("cancel")}
            </Button>
            <Button disabled={text.trim() === ""} loading={pending} type="submit">
              {t("send")}
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap items-center justify-end gap-2">
          {status !== "pending" && (
            <Button disabled={pending} onClick={() => decide({ status: "pending" }, t("undone"))} variant="ghost">
              <UndoIcon />
              {t("undo")}
            </Button>
          )}
          <Button
            disabled={pending}
            onClick={() => {
              setText(status === "changes" ? comment : "");
              setIsAsking(true);
            }}
            variant="outline"
          >
            <PencilIcon />
            {t("askChanges")}
          </Button>
          {status !== "approved" && (
            <Button loading={pending} onClick={() => decide({ status: "approved" }, t("approved"))}>
              <CheckIcon />
              {t("approve")}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
