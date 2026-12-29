import "server-only";
import { AwsClient } from "aws4fetch";

/** Sizes each photo is kept in. The cutouts are missing when the background could not be removed well. */
export const VARIANTS = ["full", "card", "cutout", "cutout-card"] as const;
export type Variant = (typeof VARIANTS)[number];

const DELETES_AT_ONCE = 24;

/** The private "photos" bucket in Neon Object Storage. */
async function send(key: string, init: { method?: string; body?: ArrayBuffer; headers?: HeadersInit } = {}) {
  const { STORAGE_ENDPOINT: endpoint, STORAGE_KEY_ID: accessKeyId, STORAGE_SECRET: secretAccessKey } = process.env;
  if (endpoint === undefined || accessKeyId === undefined || secretAccessKey === undefined) {
    throw new Error("STORAGE_ENDPOINT, STORAGE_KEY_ID and STORAGE_SECRET are not set");
  }
  const region = /[a-z]+-[a-z]+-\d/.exec(new URL(endpoint).hostname)?.[0] ?? "us-east-1";
  const client = new AwsClient({ accessKeyId, secretAccessKey, region, service: "s3" });
  const signed = await client.sign(`${endpoint}/photos/${key}`, init);
  // Sending the signed Request itself would stream the body in chunks, which Neon does not accept.
  return fetch(signed.url, { method: signed.method, headers: signed.headers, body: init.body });
}

const keyOf = (ownerId: string, photoId: string, variant: Variant) => `${ownerId}/${photoId}/${variant}.webp`;

export async function putPhoto(ownerId: string, photoId: string, variant: Variant, body: Buffer): Promise<void> {
  const response = await send(keyOf(ownerId, photoId, variant), {
    method: "PUT",
    body: new Uint8Array(body).buffer,
    headers: { "content-type": "image/webp" },
  });
  if (!response.ok) {
    throw new Error(`Storage PUT ${response.status}: ${await response.text()}`);
  }
}

export async function getPhoto(ownerId: string, photoId: string, variant: Variant): Promise<Response | null> {
  const response = await send(keyOf(ownerId, photoId, variant));
  if (response.status === 404) {
    return null;
  }
  if (!response.ok) {
    throw new Error(`Storage GET ${response.status}: ${await response.text()}`);
  }
  return response;
}

export async function deletePhotos(photos: ReadonlyArray<{ ownerId: string; id: string }>): Promise<void> {
  const keys = photos.flatMap(({ ownerId, id }) => VARIANTS.map((variant) => keyOf(ownerId, id, variant)));
  for (let start = 0; start < keys.length; start += DELETES_AT_ONCE) {
    // oxlint-disable-next-line no-await-in-loop -- a whole collection at once would be thousands of requests
    await Promise.all(
      keys.slice(start, start + DELETES_AT_ONCE).map(async (key) => {
        const response = await send(key, { method: "DELETE" });
        if (!response.ok && response.status !== 404) {
          throw new Error(`Storage DELETE ${response.status}: ${await response.text()}`);
        }
      }),
    );
  }
}
