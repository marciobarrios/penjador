import { cn } from "@/lib/utils";

export function HangerMark({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={cn("size-6", className)}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2.2"
      viewBox="0 0 28 24"
    >
      <path d="M11 5.2a3 3 0 1 1 4.6 2.5c-1 .7-1.6 1.2-1.6 2.6" />
      <path d="M14 10.3 2.9 17.6c-1.3.9-.7 2.9.9 2.9h20.4c1.6 0 2.2-2 .9-2.9L14 10.3Z" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span
      className={cn("inline-flex items-center gap-1.5 font-extrabold font-heading text-2xl leading-none", className)}
    >
      <HangerMark />
      Penjador
    </span>
  );
}
