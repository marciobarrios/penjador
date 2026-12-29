"use client";

import { useTranslations } from "next-intl";
import { useTransition } from "react";
import { toastManager } from "@/components/ui/toast";
import type { ErrorCode, Result } from "@/lib/result";

type Options<T> = { success?: string; onSuccess?: (data: T) => void; onError?: (error: ErrorCode) => void };

/** Runs a server action, shows its error or success, and tracks the pending state. */
export function useAction() {
  const t = useTranslations("common.errors");
  const [pending, startTransition] = useTransition();

  function run<T>(action: () => Promise<Result<T>>, options: Options<T> = {}) {
    startTransition(async () => {
      let result: Result<T>;
      try {
        result = await action();
      } catch (error) {
        // Redirects are thrown by Next.js and must reach it.
        if (error instanceof Error && "digest" in error && String(error.digest).startsWith("NEXT_")) {
          throw error;
        }
        result = { ok: false, error: "unexpected" };
      }
      if (!result.ok) {
        toastManager.add({ type: "error", title: t(result.error) });
        options.onError?.(result.error);
        return;
      }
      if (options.success !== undefined) {
        toastManager.add({ type: "success", title: options.success });
      }
      options.onSuccess?.(result.data);
    });
  }

  return { run, pending };
}
