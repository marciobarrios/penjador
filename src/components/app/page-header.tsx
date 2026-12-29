import type { ReactNode } from "react";

export function PageHeader({
  title,
  description,
  children,
}: {
  title: string;
  description?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3 print:hidden">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="font-semibold text-2xl sm:text-3xl">{title}</h1>
        {description !== undefined && <p className="max-w-prose text-muted-foreground">{description}</p>}
      </div>
      {children !== undefined && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}
