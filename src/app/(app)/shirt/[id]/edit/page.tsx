import { notFound } from "next/navigation";
import { z } from "zod";
import { requireViewer } from "@/server/session";
import { getShirt } from "@/server/shirts";
import { EditShirt } from "./edit-shirt";

export default async function EditShirtPage({ params }: PageProps<"/shirt/[id]/edit">) {
  const { id } = await params;
  const viewer = await requireViewer(`/shirt/${id}/edit`);
  const shirt = z.uuid().safeParse(id).success ? await getShirt(id, viewer.id) : null;
  if (shirt === null || shirt.ownerId !== viewer.id) {
    notFound();
  }
  return <EditShirt shirt={shirt} />;
}
