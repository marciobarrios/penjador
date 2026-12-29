"use client";

import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import type { ShirtCard } from "@/lib/shirt";
import { Hanger } from "./hanger";
import { NeckLabel } from "./neck-label";
import { ShirtImage } from "./shirt-image";

const MAX_SWAY = 5;

/** Shirts hanging side by side. They swing a little when the rail is pushed. */
export function Rail({ shirts, end }: { shirts: ReadonlyArray<ShirtCard>; end?: ReactNode }) {
  const t = useTranslations("shirt.rail");
  const rail = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ start: true, end: true });

  useEffect(() => {
    const element = rail.current;
    if (element === null) {
      return;
    }
    let last = element.scrollLeft;
    let frame = 0;
    let settle: ReturnType<typeof setTimeout> | undefined;
    const update = () => {
      frame = 0;
      const { scrollLeft, scrollWidth, clientWidth } = element;
      const sway = Math.max(-MAX_SWAY, Math.min(MAX_SWAY, (scrollLeft - last) / 6));
      last = scrollLeft;
      element.style.setProperty("--sway", `${sway}deg`);
      setEdges({ start: scrollLeft < 8, end: scrollLeft + clientWidth > scrollWidth - 8 });
      clearTimeout(settle);
      settle = setTimeout(() => element.style.setProperty("--sway", "0deg"), 90);
    };
    const onScroll = () => {
      frame ||= requestAnimationFrame(update);
    };
    const resize = new ResizeObserver(onScroll);
    resize.observe(element);
    element.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      element.removeEventListener("scroll", onScroll);
      resize.disconnect();
      cancelAnimationFrame(frame);
      clearTimeout(settle);
    };
  }, []);

  const push = (direction: 1 | -1) =>
    rail.current?.scrollBy({ left: direction * rail.current.clientWidth * 0.7, behavior: "smooth" });

  return (
    <div className="relative">
      <div aria-hidden="true" className="rail-tube absolute inset-x-0 top-3" />
      <ul
        aria-label={t("label")}
        className="rail relative flex overflow-x-auto overscroll-x-contain px-4 pb-6 outline-none focus-visible:ring-2 focus-visible:ring-ring sm:px-10"
        ref={rail}
      >
        {shirts.map((shirt, index) => (
          <li className="rail-item shrink-0" key={shirt.id}>
            <div className="rail-turn">
              <Link
                className="rail-swing group flex flex-col items-center rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-ring"
                href={`/shirt/${shirt.id}`}
              >
                <Hanger />
                <span className="rail-shirt -mt-5 flex w-full items-start justify-center transition-transform duration-300 group-hover:translate-y-1">
                  <ShirtImage eager={index < 6} shirt={shirt} />
                </span>
                <NeckLabel className="relative -mt-4" shirt={shirt} />
              </Link>
            </div>
          </li>
        ))}
        {end !== undefined && <li className="rail-item shrink-0">{end}</li>}
      </ul>
      <div className="mt-2 hidden justify-center gap-2 pointer-fine:flex">
        <Button
          aria-label={t("previous")}
          disabled={edges.start}
          onClick={() => push(-1)}
          size="icon"
          variant="outline"
        >
          <ChevronLeftIcon />
        </Button>
        <Button aria-label={t("next")} disabled={edges.end} onClick={() => push(1)} size="icon" variant="outline">
          <ChevronRightIcon />
        </Button>
      </div>
    </div>
  );
}
