import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { requireViewer } from "@/server/session";
import { AddShirt } from "./add-shirt";

export async function generateMetadata(): Promise<Metadata> {
  return { title: (await getTranslations("shirt.add"))("title") };
}

export default async function AddPage() {
  await requireViewer("/add");
  return <AddShirt />;
}
