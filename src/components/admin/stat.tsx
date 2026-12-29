import Link from "next/link";
import type { ReactNode } from "react";

/** One number with its name. It leads to where the number comes from when there is such a place. */
export function Stat({
  label,
  value,
  hint,
  href,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  href?: string;
}) {
  const content = (
    <>
      <span className="text-muted-foreground text-sm">{label}</span>
      <span className="font-extrabold font-heading text-4xl leading-none">{value}</span>
      {hint !== undefined && <span className="text-muted-foreground text-sm">{hint}</span>}
    </>
  );
  const style = "flex min-w-0 flex-col gap-1.5 rounded-xl border bg-card p-4";
  return href === undefined ? (
    <div className={style}>{content}</div>
  ) : (
    <Link
      className={`${style} outline-none transition-colors hover:border-input focus-visible:ring-2 focus-visible:ring-ring`}
      href={href}
    >
      {content}
    </Link>
  );
}
