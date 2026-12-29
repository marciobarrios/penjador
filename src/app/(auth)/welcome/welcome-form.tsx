"use client";

import { useTranslations } from "next-intl";
import { useState } from "react";
import { createProfile, signOut } from "@/actions/account";
import { useAction } from "@/components/app/use-action";
import { Button } from "@/components/ui/button";
import { Field, FieldDescription, FieldLabel } from "@/components/ui/field";
import { Form } from "@/components/ui/form";
import { Input } from "@/components/ui/input";

export function WelcomeForm({ email, invite: initialInvite, next }: { email: string; invite: string; next: string }) {
  const t = useTranslations("auth.welcome");
  const [invite, setInvite] = useState(initialInvite);
  const [username, setUsername] = useState("");
  const [displayName, setDisplayName] = useState("");
  const { run, pending } = useAction();
  return (
    <Form
      className="flex w-full flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        run(() => createProfile({ invite, username, displayName }, next));
      }}
    >
      <div className="flex flex-col gap-1">
        <h1 className="font-extrabold text-5xl">{t("title")}</h1>
        <p className="break-words text-muted-foreground">{t("body", { email })}</p>
      </div>
      <Field>
        <FieldLabel>{t("invite")}</FieldLabel>
        <Input
          autoCapitalize="characters"
          autoComplete="off"
          name="invite"
          onChange={(event) => setInvite(event.target.value.toUpperCase())}
          required
          size="lg"
          value={invite}
        />
      </Field>
      <Field>
        <FieldLabel>{t("displayName")}</FieldLabel>
        <Input
          autoComplete="name"
          maxLength={50}
          name="displayName"
          onChange={(event) => setDisplayName(event.target.value)}
          required
          size="lg"
          value={displayName}
        />
      </Field>
      <Field>
        <FieldLabel>{t("username")}</FieldLabel>
        <Input
          autoCapitalize="none"
          autoComplete="username"
          maxLength={24}
          minLength={3}
          name="username"
          onChange={(event) => setUsername(event.target.value.toLowerCase().replaceAll(/[^a-z0-9_]/g, ""))}
          required
          size="lg"
          spellCheck={false}
          value={username}
        />
        <FieldDescription>
          {t("usernameHint", { username: username === "" ? t("usernameExample") : username })}
        </FieldDescription>
      </Field>
      <Button className="w-full" loading={pending} size="xl" type="submit">
        {t("create")}
      </Button>
      <Button onClick={() => void signOut()} variant="link">
        {t("leave")}
      </Button>
    </Form>
  );
}
