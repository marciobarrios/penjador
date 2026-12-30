"use client";

import { ZoomInIcon, ZoomOutIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useLayoutEffect, useRef, useState } from "react";
import type { MouseEvent, PointerEvent } from "react";
import { cn } from "@/lib/utils";

const ZOOM = 3;
/** Moving the mouse less than this, in pixels, is still a click. */
const STILL = 4;

type Point = { x: number; y: number };
type Drag = { x: number; y: number; left: number; top: number; moved: boolean };

/** A picture that grows where it is clicked. Grown, it moves by dragging it, with a finger or with the arrow keys. */
export function ZoomPicture({ label, src }: { label: string; src: string }) {
  const t = useTranslations("admin.drawings");
  const frame = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);
  /** Where it was clicked, as shares of its width and height. Null: not zoomed. */
  const [point, setPoint] = useState<Point | null>(null);

  useLayoutEffect(() => {
    const box = frame.current;
    if (box !== null && point !== null) {
      box.scrollTo(point.x * box.scrollWidth - box.clientWidth / 2, point.y * box.scrollHeight - box.clientHeight / 2);
    }
  }, [point]);

  const toggle = (event: MouseEvent<HTMLButtonElement>) => {
    if (drag.current?.moved === true) {
      drag.current = null;
      return;
    }
    if (point !== null) {
      setPoint(null);
      return;
    }
    const box = event.currentTarget.getBoundingClientRect();
    // A click made with the keyboard has no place: it goes to the middle.
    const isPointed = event.detail > 0;
    setPoint({
      x: isPointed ? (event.clientX - box.left) / box.width : 0.5,
      y: isPointed ? (event.clientY - box.top) / box.height : 0.5,
    });
  };
  const grab = (event: PointerEvent) => {
    const box = frame.current;
    drag.current =
      box === null || point === null || event.pointerType !== "mouse"
        ? null
        : { x: event.clientX, y: event.clientY, left: box.scrollLeft, top: box.scrollTop, moved: false };
  };
  const move = (event: PointerEvent) => {
    const from = drag.current;
    if (from === null || event.buttons === 0) {
      return;
    }
    const [x, y] = [event.clientX - from.x, event.clientY - from.y];
    from.moved ||= Math.hypot(x, y) > STILL;
    frame.current?.scrollTo(from.left - x, from.top - y);
  };
  const Icon = point === null ? ZoomInIcon : ZoomOutIcon;
  return (
    <figure className="flex min-w-0 flex-col gap-2">
      <figcaption className="font-medium">{label}</figcaption>
      <div className="relative">
        <div
          className={cn(
            "aspect-square rounded-xl border bg-card",
            point === null ? "overflow-hidden" : "overflow-auto",
          )}
          ref={frame}
        >
          <button
            aria-label={`${t(point === null ? "zoomIn" : "zoomOut")}: ${label}`}
            aria-pressed={point !== null}
            className={cn(
              "block outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
              point === null ? "cursor-zoom-in" : "cursor-grab active:cursor-grabbing",
            )}
            onClick={toggle}
            onPointerDown={grab}
            onPointerMove={move}
            style={{ width: `${point === null ? 100 : ZOOM * 100}%` }}
            title={t("zoomHint")}
            type="button"
          >
            {/* oxlint-disable-next-line nextjs/no-img-element -- private, so Next.js cannot fetch it to optimize it */}
            <img
              alt={label}
              className="aspect-square w-full select-none object-contain"
              draggable={false}
              height={1400}
              src={src}
              width={1400}
            />
          </button>
        </div>
        <Icon
          aria-hidden="true"
          className="pointer-events-none absolute right-3 bottom-3 size-8 rounded-full border bg-background p-1.5 text-muted-foreground"
        />
      </div>
    </figure>
  );
}

type RealPhoto = { src: string; small: string; page: string | null; label: string | null };

/** The real shirt. When there are several photos, the small ones choose which is seen big. */
export function RealPhotos({ photos }: { photos: Array<RealPhoto> }) {
  const t = useTranslations("admin.drawings");
  const [chosen, setChosen] = useState(0);
  const photo = photos[chosen];
  if (photo === undefined) {
    return (
      <p className="flex aspect-square items-center justify-center rounded-xl border border-dashed p-6 text-center text-muted-foreground">
        {t("noPhoto")}
      </p>
    );
  }
  return (
    <div className="flex min-w-0 flex-col gap-2">
      <ZoomPicture key={photo.src} label={t("real")} src={photo.src} />
      {photos.length > 1 && (
        <ul className="flex flex-wrap gap-2">
          {photos.map(({ small }, index) => (
            <li key={small}>
              <button
                aria-label={t("photoNumber", { number: index + 1 })}
                aria-pressed={index === chosen}
                className="block overflow-hidden rounded-lg border-2 outline-none focus-visible:ring-2 focus-visible:ring-ring aria-pressed:border-foreground"
                onClick={() => setChosen(index)}
                type="button"
              >
                {/* oxlint-disable-next-line nextjs/no-img-element -- private, and stored small already */}
                <img alt="" className="size-14 object-cover" height={56} src={small} width={56} />
              </button>
            </li>
          ))}
        </ul>
      )}
      {photo.label !== null && <p className="text-muted-foreground text-sm">{photo.label}</p>}
      {photo.page !== null && (
        <a className="w-fit text-sm underline underline-offset-4" href={photo.page} rel="noreferrer" target="_blank">
          {t("source")}
        </a>
      )}
    </div>
  );
}
