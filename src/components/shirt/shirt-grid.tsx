import Link from "next/link";
import type { ReactNode } from "react";
import { LikeButton } from "@/components/social/like-button";
import type { ShirtCard } from "@/lib/shirt";
import { cn } from "@/lib/utils";
import { NeckLabel } from "./neck-label";
import { ShirtImage } from "./shirt-image";

/** The same shirts as the rail, for finding one among many. */
export function ShirtGrid({
  shirts,
  showOwner = false,
  isDrawn = false,
  action,
}: {
  shirts: ReadonlyArray<ShirtCard>;
  showOwner?: boolean;
  /** Shows the picture of each shirt and not its photo. */
  isDrawn?: boolean;
  /** Something else to do with each shirt, next to its heart. */
  action?: (shirt: ShirtCard) => ReactNode;
}) {
  return (
    <ul className="grid grid-cols-2 gap-x-4 gap-y-8 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      {shirts.map((shirt) => (
        <li className="flex min-w-0 flex-col" key={shirt.id}>
          <Link
            className="group flex flex-col items-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
            href={`/shirt/${shirt.id}`}
          >
            <ShirtImage
              className="aspect-4/5 w-full transition-transform duration-300 group-hover:-translate-y-1"
              isDrawn={isDrawn}
              shirt={shirt}
            />
            <NeckLabel className="relative -mt-4" shirt={shirt} />
          </Link>
          <div
            className={cn(
              "mt-1.5 flex min-w-0 items-center justify-center gap-1",
              // Three things do not fit under a shirt on a phone: the name gets a line of its own.
              action !== undefined && "flex-wrap",
            )}
          >
            {showOwner && (
              <Link
                className={cn(
                  "min-w-0 truncate text-muted-foreground text-sm underline-offset-4 hover:underline",
                  action !== undefined && "w-full text-center",
                )}
                href={`/@${shirt.owner.username}`}
              >
                @{shirt.owner.username}
              </Link>
            )}
            <LikeButton isLiked={shirt.likedByViewer} likes={shirt.likes} shirtId={shirt.id} />
            {action?.(shirt)}
          </div>
        </li>
      ))}
    </ul>
  );
}
