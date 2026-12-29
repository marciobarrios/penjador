"use client";

import { HeartIcon } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useOptimistic, useTransition } from "react";
import { setLike } from "@/actions/social";
import { Button } from "@/components/ui/button";
import type { ButtonProps } from "@/components/ui/button";
import { toastManager } from "@/components/ui/toast";
import { cn } from "@/lib/utils";
import { loginHref } from "@/lib/login";
import { useSignedIn } from "./signed-in";

/** A heart with its count. It fills at once and goes back if the server says no. */
export function LikeButton({
  shirtId,
  likes,
  isLiked,
  variant = "ghost",
  size = "sm",
}: {
  shirtId: string;
  likes: number;
  isLiked: boolean;
} & Pick<ButtonProps, "variant" | "size">) {
  const t = useTranslations("social");
  const errors = useTranslations("common.errors");
  const signedIn = useSignedIn();
  const [shown, setShown] = useOptimistic({ likes, isLiked });
  const [, startTransition] = useTransition();
  const label = `${t("like")} · ${t("likes", { count: shown.likes })}`;
  const content = (
    <>
      <HeartIcon aria-hidden="true" className={cn(shown.isLiked && "fill-destructive text-destructive opacity-100")} />
      {shown.likes > 0 && <span className="tabular-nums">{shown.likes}</span>}
    </>
  );

  if (!signedIn) {
    return (
      <Button aria-label={label} render={<Link href={loginHref(`/shirt/${shirtId}`)} />} size={size} variant={variant}>
        {content}
      </Button>
    );
  }
  return (
    <Button
      aria-label={label}
      aria-pressed={shown.isLiked}
      onClick={() => {
        startTransition(async () => {
          const next = !shown.isLiked;
          setShown({ isLiked: next, likes: shown.likes + (next ? 1 : -1) });
          try {
            const result = await setLike(shirtId, next);
            if (!result.ok) {
              toastManager.add({ type: "error", title: errors(result.error) });
            }
          } catch {
            toastManager.add({ type: "error", title: errors("unexpected") });
          }
        });
      }}
      size={size}
      variant={variant}
    >
      {content}
    </Button>
  );
}
