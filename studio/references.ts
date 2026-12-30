/** Photos of the real shirts. The files are other people's, so they are not in git: only where each one was found. */
import path from "node:path";
import { z } from "zod";
import { REFERENCES } from "./files.ts";

const schema = z.record(
  z.string(),
  z.array(
    z.strictObject({
      /** In studio/.references. The first one of a shirt is the main one. */
      file: z.string().regex(/^[\da-z-]+(?:\.\d+)?\.(?:jpg|png|webp)$/),
      /** The page it was found in, when it is known for certain. */
      page: z.url({ protocol: /^https?$/ }).nullish(),
      /** What that page says it is. */
      label: z.string().nullish(),
    }),
  ),
);
export type References = z.infer<typeof schema>;

export const REFERENCES_LIST = path.join(import.meta.dir, "references.json");
export const referencePath = (file: string): string => path.join(REFERENCES, file);

export async function readReferences(): Promise<References> {
  return schema.parse(await Bun.file(REFERENCES_LIST).json());
}
