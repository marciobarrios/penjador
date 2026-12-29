import { getTranslations } from "next-intl/server";
import { Hanging, OG_SIZE, ogImage, shirtPicture } from "@/server/og";
import { getProfile } from "@/server/profiles";
import { shirtsOf } from "@/server/shirts";

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "Penjador";
export const dynamic = "force-dynamic";

export default async function Image({ params }: { params: Promise<{ username: string }> }) {
  const { username } = await params;
  const profile = await getProfile(username, null);
  if (profile === null) {
    return new Response(null, { status: 404 });
  }
  const [shirts, t] = await Promise.all([shirtsOf(profile.id, null), getTranslations("social.people")]);
  const owned = shirts.filter((shirt) => shirt.state === "owned");
  const pictures = await Promise.all(owned.slice(0, 4).map((shirt) => shirtPicture(shirt, profile.id)));
  return ogImage(
    <div style={{ display: "flex", flexDirection: "column", width: "100%", height: "100%", padding: "46px 64px 0" }}>
      <div style={{ display: "flex", justifyContent: "center", gap: 24, height: 340 }}>
        {pictures.map((picture, index) =>
          picture === null ? null : <Hanging height={260} key={owned[index]?.id} picture={picture} />,
        )}
      </div>
      <div style={{ display: "flex", flexDirection: "column", marginTop: 24 }}>
        <div style={{ display: "flex", fontSize: 96, lineHeight: 1 }}>{profile.displayName}</div>
        <div style={{ display: "flex", fontSize: 40, color: "#5a626d" }}>
          {`@${profile.username} · ${t("count", { count: owned.length })}`}
        </div>
      </div>
    </div>,
  );
}
