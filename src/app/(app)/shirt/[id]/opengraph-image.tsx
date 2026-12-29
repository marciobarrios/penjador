import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { seasonLabel } from "@/lib/domain";
import { Hanging, OG_SIZE, ogImage, shirtPicture } from "@/server/og";
import { getShirt } from "@/server/shirts";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "Penjador";
export const dynamic = "force-dynamic";

export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  // As a visitor sees it: a private shirt has no picture, not even for its owner.
  const shirt = z.uuid().safeParse(id).success ? await getShirt(id, null) : null;
  if (shirt === null) {
    return new Response(null, { status: 404 });
  }
  const [picture, kinds] = await Promise.all([shirtPicture(shirt, shirt.ownerId), getTranslations("common.kind")]);
  const { club, kit } = shirt;
  return ogImage(
    <div style={{ display: "flex", width: "100%", height: "100%", padding: "46px 64px 0", gap: 56 }}>
      {picture !== null && <Hanging height={470} picture={picture} />}
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", flex: 1, paddingBottom: 40 }}>
        <div style={{ display: "flex", fontSize: club.name.length > 18 ? 82 : 112, lineHeight: 0.95 }}>{club.name}</div>
        <div style={{ display: "flex", fontSize: 64, marginTop: 12 }}>
          {`${seasonLabel(kit.seasonStart, kit.seasonEnd)} · ${kinds(kit.kind)}`}
        </div>
        <div style={{ display: "flex", fontSize: 40, marginTop: 28, color: "#5a626d" }}>
          {`@${shirt.owner.username}`}
        </div>
      </div>
    </div>,
  );
}
