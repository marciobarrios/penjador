"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { sendCode, signIn } from "@/actions/account";
import { useAction } from "@/components/app/use-action";
import { Button } from "@/components/ui/button";
import { Field, FieldLabel } from "@/components/ui/field";
import { Form } from "@/components/ui/form";
import { Input } from "@/components/ui/input";

export function LoginForm({ next }: { next: string }) {
  const t = useTranslations("auth.login");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [isSent, setIsSent] = useState(false);
  const { run, pending } = useAction();

  const enter = (value: string) => run(() => signIn(email, value, next), { onError: () => setCode("") });

  if (!isSent) {
    return (
      <Form
        className="flex w-full flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault();
          run(() => sendCode(email), { onSuccess: () => setIsSent(true) });
        }}
      >
        <div className="flex flex-col gap-1">
          <h1 className="font-extrabold text-5xl">{t("title")}</h1>
          <p className="text-muted-foreground">{t("body")}</p>
        </div>
        <Field>
          <FieldLabel>{t("email")}</FieldLabel>
          <Input
            autoComplete="email"
            autoFocus
            name="email"
            onChange={(event) => setEmail(event.target.value)}
            required
            size="lg"
            type="email"
            value={email}
          />
        </Field>
        <Button className="w-full" loading={pending} size="xl" type="submit">
          {t("send")}
        </Button>
      </Form>
    );
  }
  return (
    <Form
      className="flex w-full flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        enter(code);
      }}
    >
      <div className="flex flex-col gap-1">
        <h1 className="font-extrabold text-5xl">{t("title")}</h1>
        <p className="text-muted-foreground">{t("sent", { email })}</p>
      </div>
      <Field>
        <FieldLabel>{t("code")}</FieldLabel>
        <Input
          autoComplete="one-time-code"
          autoFocus
          inputMode="numeric"
          maxLength={6}
          name="code"
          onChange={(event) => {
            const digits = event.target.value.replaceAll(/\D/g, "").slice(0, 6);
            setCode(digits);
            if (digits.length === 6 && code.length < 6) {
              enter(digits);
            }
          }}
          required
          size="lg"
          value={code}
        />
      </Field>
      <Button className="w-full" disabled={code.length !== 6} loading={pending} size="xl" type="submit">
        {t("enter")}
      </Button>
      <div className="flex justify-between">
        <Button
          onClick={() => {
            setIsSent(false);
            setCode("");
          }}
          variant="link"
        >
          {t("change")}
        </Button>
        <Button disabled={pending} onClick={() => run(() => sendCode(email), { success: t("resent") })} variant="link">
          {t("again")}
        </Button>
      </div>
    </Form>
  );
}
