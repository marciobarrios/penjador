import "server-only";
import path from "node:path";
import { InferenceSession, Tensor } from "onnxruntime-node";
import sharp from "sharp";

const MODELS = [
  { file: "u2netp.onnx", size: 320, mean: [0.485, 0.456, 0.406], std: [0.229, 0.224, 0.225] },
  { file: "isnet-general-use.int8.onnx", size: 1024, mean: [0.5, 0.5, 0.5], std: [1, 1, 1] },
] as const;
type Model = (typeof MODELS)[number];

const sessions = new Map<string, Promise<InferenceSession>>();

async function sessionFor(file: string): Promise<InferenceSession> {
  const existing = sessions.get(file);
  if (existing !== undefined) {
    return existing;
  }
  const created = InferenceSession.create(path.join(process.cwd(), "models", file), {
    // Keeping memory for the next run is faster, but takes 2.6 GB instead of 0.9. A function has 2.
    enableCpuMemArena: false,
    enableMemPattern: false,
  });
  sessions.set(file, created);
  // A failed load must not be remembered, or every later photo would fail too.
  created.catch(() => sessions.delete(file));
  return created;
}

type Pixels = { data: Buffer; width: number; height: number };

async function maskFrom(model: Model, { data, width, height }: Pixels): Promise<Buffer> {
  const { size, mean, std } = model;
  const pixels = await sharp(data, { raw: { width, height, channels: 3 } })
    .resize(size, size, { fit: "fill" })
    .raw()
    .toBuffer();
  const area = size * size;
  const input = new Float32Array(3 * area);
  for (let pixel = 0; pixel < area; pixel++) {
    for (let channel = 0; channel < 3; channel++) {
      input[channel * area + pixel] = ((pixels[pixel * 3 + channel] ?? 0) / 255 - mean[channel]) / std[channel];
    }
  }
  const session = await sessionFor(model.file);
  const [name] = session.outputNames;
  const output = await session.run({ [session.inputNames[0]]: new Tensor("float32", input, [1, 3, size, size]) }, [
    name,
  ]);
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- what both models return
  const values = output[name].data as Float32Array;
  const grey = Buffer.alloc(area);
  for (let pixel = 0; pixel < area; pixel++) {
    grey[pixel] = Math.max(0, Math.min(255, 255 * (values[pixel] ?? 0)));
  }
  return sharp(grey, { raw: { width: size, height: size, channels: 1 } })
    .resize(width, height, { fit: "fill" })
    .toColourspace("b-w")
    .raw()
    .toBuffer();
}

let last: Promise<unknown> = Promise.resolve();

/** One photo at a time: one function can serve several people, and two photos at once would not fit in its memory. */
function inTurn<T>(work: () => Promise<T>): Promise<T> {
  const turn = last.then(work, work);
  last = turn.catch(() => null);
  return turn;
}

/** Below this share of the photo, or above this share of blurry edge, the models lost the shirt. */
const MIN_SOLID = 0.15;
const MAX_UNSURE = 0.45;

/** Cuts the shirt out of its background and crops to it. Null when the result would look broken. */
export async function cutOut(photo: Buffer): Promise<{ image: Buffer; width: number; height: number } | null> {
  const { data, info } = await sharp(photo).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const pixels = { data, width: info.width, height: info.height };
  const masks = await inTurn(async () => {
    const [small, large] = MODELS;
    return [await maskFrom(small, pixels), await maskFrom(large, pixels)];
  });
  const area = info.width * info.height;
  const alpha = Buffer.alloc(area);
  let solid = 0;
  let unsure = 0;
  for (let pixel = 0; pixel < area; pixel++) {
    // Each model misses parts that the other one finds, so the brightest wins.
    const found = Math.max(...masks.map((mask) => mask[pixel] ?? 0)) / 255;
    const opacity = Math.max(0, Math.min(1, (found - 0.2) / 0.6));
    alpha[pixel] = opacity * 255;
    if (opacity > 0.9) {
      solid++;
    } else if (opacity > 0.1) {
      unsure++;
    }
  }
  if (solid / area < MIN_SOLID || unsure / (solid + unsure) > MAX_UNSURE) {
    return null;
  }
  const cut = await sharp(data, { raw: { width: info.width, height: info.height, channels: 3 } })
    .joinChannel(alpha, { raw: { width: info.width, height: info.height, channels: 1 } })
    .png()
    .toBuffer();
  const trimmed = await sharp(cut)
    .trim({ background: "#00000000", threshold: 24 })
    .webp({ quality: 86, alphaQuality: 90 })
    .toBuffer({ resolveWithObject: true });
  return { image: trimmed.data, width: trimmed.info.width, height: trimmed.info.height };
}
