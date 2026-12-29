import { cn } from "@/lib/utils";

/** Hook and shoulders. The hook goes over the rail and the shirt covers the rest. */
export function Hanger({ className }: { className?: string }) {
  return (
    <svg
      aria-hidden="true"
      className={cn("h-16 w-full text-steel", className)}
      fill="none"
      preserveAspectRatio="xMidYMin meet"
      stroke="currentColor"
      strokeLinecap="round"
      strokeWidth="4"
      viewBox="0 0 160 64"
    >
      <path d="M69 13a11 11 0 1 1 16 9.8c-3.4 1.8-5 4-5 8.2v7" />
      <path d="M80 38 22 60M80 38l58 22" strokeWidth="6" />
    </svg>
  );
}
