import Link from "next/link";
import { useTranslations } from "next-intl";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { initials } from "@/lib/initials";
import type { Person } from "@/lib/social";

/** Collectors, one per card. */
export function PeopleList({ people }: { people: ReadonlyArray<Person> }) {
  const t = useTranslations("social.people");
  return (
    <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {people.map((person) => (
        <li key={person.username}>
          <Link
            className="flex h-full items-center gap-3 rounded-xl border bg-card p-3 outline-none transition-colors hover:border-input focus-visible:ring-2 focus-visible:ring-ring"
            href={`/@${person.username}`}
          >
            <Avatar className="size-11">
              <AvatarFallback>{initials(person.displayName)}</AvatarFallback>
            </Avatar>
            <span className="flex min-w-0 flex-col">
              <span className="truncate font-semibold">{person.displayName}</span>
              <span className="truncate text-muted-foreground text-sm">
                @{person.username} · {t("count", { count: person.shirts })}
              </span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
