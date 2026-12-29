"use client";

import { CheckIcon, UserPlusIcon } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useOptimistic, useTransition } from "react";
import { setFollow } from "@/actions/social";
import { Button } from "@/components/ui/button";
import { toastManager } from "@/components/ui/toast";
import { loginHref } from "@/lib/login";
import { useSignedIn } from "./signed-in";

export function FollowButton({ username, isFollowing }: { username: string; isFollowing: boolean }) {
  const t = useTranslations("social");
  const errors = useTranslations("common.errors");
  const signedIn = useSignedIn();
  const [following, setShown] = useOptimistic(isFollowing);
  const [, startTransition] = useTransition();

  if (!signedIn) {
    return (
      <Button render={<Link href={loginHref(`/@${username}`)} />}>
        <UserPlusIcon />
        {t("follow")}
      </Button>
    );
  }
  return (
    <Button
      aria-pressed={following}
      onClick={() => {
        startTransition(async () => {
          setShown(!following);
          try {
            const result = await setFollow(username, !following);
            if (!result.ok) {
              toastManager.add({ type: "error", title: errors(result.error) });
            }
          } catch {
            toastManager.add({ type: "error", title: errors("unexpected") });
          }
        });
      }}
      variant={following ? "outline" : "default"}
    >
      {following ? <CheckIcon /> : <UserPlusIcon />}
      {following ? t("following") : t("follow")}
    </Button>
  );
}
