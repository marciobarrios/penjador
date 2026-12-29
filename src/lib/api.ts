import type { Size, StoredPhoto } from "@/server/photos";
import type { Suggestion } from "@/server/identify";
import type { PhotoKind } from "./domain";
import { fail } from "./result";
import type { Result } from "./result";
import { shrinkImage } from "./shrink-image";

async function answer<T>(request: Promise<Response>): Promise<Result<T>> {
  try {
    const response = await request;
    // Vercel's own errors, such as a timeout, are not JSON.
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- both ends are this app, deployed together
    return (await response.json()) as Result<T>;
  } catch {
    return fail("unexpected");
  }
}

export async function uploadPhoto(file: File, kind: PhotoKind): Promise<Result<StoredPhoto>> {
  let photo: File;
  try {
    photo = await shrinkImage(file);
  } catch {
    return fail("photo_type");
  }
  return answer(
    fetch(`/api/photos?kind=${kind}`, { method: "POST", headers: { "content-type": photo.type }, body: photo }),
  );
}

const post = (path: string, body: unknown) =>
  fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

export const cutPhoto = (photoId: string): Promise<Result<Size | null>> => answer(post("/api/cutout", { photoId }));

export const scanPhoto = (photoId: string): Promise<Result<{ scanId: string; suggestion: Suggestion }>> =>
  answer(post("/api/scan", { photoId }));
