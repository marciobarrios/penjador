import "server-only";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { createTranslator } from "next-intl";
import type { ReactNode } from "react";
import sharp from "sharp";
import { KitDrawing } from "@/components/shirt/kit-art";
import { defaultLocale, isLocale } from "@/i18n/config";
import { messages } from "@/i18n/messages";
import type { ShirtCard } from "@/lib/shirt";
import { queryOne } from "./db";
import { getPhoto } from "./storage";

export const OG_SIZE = { width: 1200, height: 630 };

const INK = "#171c24";
const WALL = "#f1f4f6";

let font: Promise<Buffer> | undefined;
const headingFont = () =>
  (font ??= readFile(join(process.cwd(), "src/server/fonts/sofia-sans-extra-condensed-800.ttf")));

/**
 * The words of a share picture are in the owner's language. Whoever asks for the picture is usually a crawler with
 * none of its own.
 */
export async function ownerCopy(ownerId: string) {
  const row = await queryOne<{ locale: string | null }>("select locale from profiles where user_id = $1", [ownerId]);
  const stored = row?.locale ?? undefined;
  const locale = isLocale(stored) ? stored : defaultLocale;
  return createTranslator({ locale, messages: messages[locale] });
}

/** The shirt as a PNG the image renderer can draw: its photo, or the drawing from its colours. */
export async function shirtPicture(shirt: ShirtCard, ownerId: string): Promise<string | null> {
  const { photo, kit } = shirt;
  let source: Buffer;
  if (photo === null) {
    // Loaded here: Next.js does not let a server module import it at the top.
    const { renderToStaticMarkup } = await import("react-dom/server");
    // Called, not mounted: the renderer has a React of its own, where hooks of this one do not work.
    const markup = renderToStaticMarkup(KitDrawing({ colors: kit.colors, pattern: kit.pattern, clip: "kit" }));
    source = Buffer.from(markup.replace("<svg", '<svg xmlns="http://www.w3.org/2000/svg" width="480" height="512"'));
  } else {
    const stored = await getPhoto(ownerId, photo.id, photo.isCutout ? "cutout-card" : "card");
    if (stored === null) {
      return null;
    }
    source = Buffer.from(await stored.arrayBuffer());
  }
  const png = await sharp(source).resize(480, 480, { fit: "inside" }).png().toBuffer();
  return `data:image/png;base64,${png.toString("base64")}`;
}

/** A shirt on its hanger, at a height in pixels. */
export function Hanging({ picture, height }: { picture: string; height: number }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", flexShrink: 0 }}>
      <svg fill="none" height="88" stroke="#8b929c" strokeLinecap="round" viewBox="0 0 160 64" width="220">
        <path d="M69 13a11 11 0 1 1 16 9.8c-3.4 1.800-5 4-5 8.200v7" strokeWidth="4" />
        <path d="M80 38 22 60M80 38l58 22" strokeWidth="6" />
      </svg>
      {/* oxlint-disable-next-line nextjs/no-img-element -- drawn into the picture, not shown in a page */}
      <img alt="" height={height} src={picture} style={{ marginTop: -26, objectFit: "contain" }} width={height} />
    </div>
  );
}

/** The frame every share picture has: the wall, the rail and the name of the app. */
export async function ogImage(children: ReactNode): Promise<ImageResponse> {
  return new ImageResponse(
    <div
      style={{
        width: "100%",
        height: "100%",
        display: "flex",
        position: "relative",
        background: WALL,
        color: INK,
        fontFamily: "Heading",
      }}
    >
      <div
        style={{
          position: "absolute",
          top: 40,
          left: 0,
          width: 1200,
          height: 18,
          background: "linear-gradient(to bottom, #7c848e, #eef1f3 30%, #b9bfc7 60%, #676f79)",
        }}
      />
      {children}
      <div style={{ position: "absolute", right: 56, bottom: 36, display: "flex", alignItems: "center", gap: 14 }}>
        <div style={{ width: 26, height: 26, background: "#f7d117" }} />
        <div style={{ fontSize: 40 }}>Penjador</div>
      </div>
    </div>,
    {
      ...OG_SIZE,
      fonts: [{ name: "Heading", data: await headingFont(), weight: 800, style: "normal" }],
      // Never kept: a shirt or a profile can become private at any moment.
      headers: { "cache-control": "no-store" },
    },
  );
}
