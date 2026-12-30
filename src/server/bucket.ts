import "server-only";
import { AwsClient } from "aws4fetch";

type Init = { method?: string; body?: ArrayBuffer; headers?: HeadersInit };

/** The private "photos" bucket in Neon Object Storage. Nobody reads from it without going through this server. */
async function send(key: string, init: Init = {}): Promise<Response> {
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

export async function putFile(key: string, body: Uint8Array, type: string): Promise<void> {
  const response = await send(key, {
    method: "PUT",
    body: new Uint8Array(body).buffer,
    headers: { "content-type": type },
  });
  if (!response.ok) {
    throw new Error(`Storage PUT ${response.status}: ${await response.text()}`);
  }
}

export async function getFile(key: string): Promise<Response | null> {
  const response = await send(key);
  if (response.status === 404) {
    return null;
  }
  if (!response.ok) {
    throw new Error(`Storage GET ${response.status}: ${await response.text()}`);
  }
  return response;
}

export async function deleteFile(key: string): Promise<void> {
  const response = await send(key, { method: "DELETE" });
  if (!response.ok && response.status !== 404) {
    throw new Error(`Storage DELETE ${response.status}: ${await response.text()}`);
  }
}
