"use client";

import { PencilIcon, PlusIcon } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { useState } from "react";
import { createList, updateList } from "@/actions/lists";
import type { ListInput } from "@/actions/lists";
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
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { VISIBILITIES } from "@/lib/domain";

const EMPTY: ListInput = { title: "", description: "", visibility: "public" };

/** Creates a list, or edits the one given. */
export function ListFormDialog({ list }: { list?: ListInput & { id: string; isHidden: boolean } }) {
  const t = useTranslations("social.lists");
  const common = useTranslations("common");
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [values, setValues] = useState<ListInput>(list ?? EMPTY);
  const { run, pending } = useAction();
  const isNew = list === undefined;

  return (
    <Dialog
      onOpenChange={(next) => {
        setOpen(next);
        if (next) {
          setValues(list ?? EMPTY);
        }
      }}
      open={open}
    >
      <DialogTrigger render={<Button variant={isNew ? "default" : "outline"} />}>
        {isNew ? <PlusIcon /> : <PencilIcon />}
        {isNew ? t("new") : common("actions.edit")}
      </DialogTrigger>
      <DialogPopup closeProps={{ "aria-label": common("actions.close") }}>
        <form
          className="contents"
          onSubmit={(event) => {
            event.preventDefault();
            const { title, description, visibility } = values;
            const input = { title, description, visibility };
            run(() => (list === undefined ? createList(input) : updateList(list.id, input)), {
              success: isNew ? t("created") : t("saved"),
              onSuccess: ({ id }) => {
                setOpen(false);
                if (isNew) {
                  router.push(`/lists/${id}`);
                }
              },
            });
          }}
        >
          <DialogHeader>
            <DialogTitle>{isNew ? t("new") : t("edit")}</DialogTitle>
          </DialogHeader>
          <DialogPanel>
            <div className="flex flex-col gap-5">
              <Field>
                <FieldLabel>{t("name")}</FieldLabel>
                <Input
                  maxLength={80}
                  name="title"
                  onChange={(event) => setValues({ ...values, title: event.target.value })}
                  placeholder={t("namePlaceholder")}
                  required
                  value={values.title}
                />
              </Field>
              <Field>
                <FieldLabel>{t("about")}</FieldLabel>
                <Textarea
                  maxLength={500}
                  name="description"
                  onChange={(event) => setValues({ ...values, description: event.target.value })}
                  value={values.description}
                />
              </Field>
              <Field>
                <FieldLabel>{t("visibility")}</FieldLabel>
                <OptionSelect
                  disabled={list?.isHidden === true}
                  label={t("visibility")}
                  onChange={(visibility) => setValues({ ...values, visibility })}
                  options={VISIBILITIES.map((value) => ({ value, label: common(`visibility.${value}`) }))}
                  value={values.visibility}
                />
                {list?.isHidden === true && <FieldDescription>{common("hidden")}</FieldDescription>}
              </Field>
            </div>
          </DialogPanel>
          <DialogFooter>
            <DialogClose render={<Button variant="ghost" />}>{common("actions.cancel")}</DialogClose>
            <Button loading={pending} type="submit">
              {isNew ? t("create") : common("actions.save")}
            </Button>
          </DialogFooter>
        </form>
      </DialogPopup>
    </Dialog>
  );
}
