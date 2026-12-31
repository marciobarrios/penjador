/** Makes the pictures of the shirts: spec → flat artwork → both techniques. */
import { chromium } from "@playwright/test";
import type { Browser } from "@playwright/test";
import sharp from "sharp";
import { CANVAS, SCALE, drawArtwork, drawOnNeck } from "./artwork.ts";
import type { Library } from "./artwork.ts";
import { templateName } from "./files.ts";
import { compose } from "./compose.ts";
import type { Pixels } from "./compose.ts";
import { TECHNIQUES } from "./settings.ts";
import type { Technique } from "./settings.ts";
import type { Spec } from "./spec.ts";
import { readTemplate } from "./template.ts";
import type { Template } from "./template.ts";

export const PICTURE_WIDTH = 1400;

/** Holds a browser, which draws the SVG because no library draws text along a curve, and the templates in use. */
export class Studio {
  private readonly templates = new Map<string, Promise<Template>>();

  private constructor(private readonly browser: Browser) {}

  static async open(): Promise<Studio> {
    return new Studio(await chromium.launch());
  }

  async close(): Promise<void> {
    await this.browser.close();
  }

  private async template(name: string): Promise<Template> {
    const known = this.templates.get(name) ?? readTemplate(name);
    this.templates.set(name, known);
    return known;
  }

  /** The drawing as pixels: three numbers each or, with `see`, four, to see through where there is nothing. */
  private async draw(
    svg: string,
    { width, height, see = false }: { width: number; height: number; see?: boolean },
  ): Promise<Pixels> {
    const page = await this.browser.newPage({ viewport: { width, height } });
    try {
      await page.setContent(`<style>body{margin:0}svg{display:block}</style>${svg}`);
      const png = sharp(await page.screenshot({ omitBackground: see }));
      const { data, info } = await (see ? png.ensureAlpha() : png.removeAlpha())
        .raw()
        .toBuffer({ resolveWithObject: true });
      return { data, width: info.width, height: info.height };
    } finally {
      await page.close();
    }
  }

  /** Both pictures, as RGBA PNG files with the background cut out. */
  async make(spec: Spec, library: Library): Promise<Record<Technique, Buffer>> {
    const size = { width: CANVAS.width * SCALE, height: CANVAS.height * SCALE };
    // Most drawings are the same in both pictures, and drawing one is slow.
    const drawn = new Map<string, Promise<Pixels>>();
    const drawOnce = async (svg: string): Promise<Pixels> => {
      const pixels = drawn.get(svg) ?? this.draw(svg, size);
      drawn.set(svg, pixels);
      return pixels;
    };
    const picture = async (technique: Technique): Promise<Buffer> => {
      const template = await this.template(templateName(technique, spec));
      const { width, height } = template;
      const drawing = drawArtwork(spec, library, technique);
      const [body, sleeves] = await Promise.all([drawOnce(drawing.body), drawOnce(drawing.sleeves)]);
      const neck = await Promise.all(
        (spec.neck?.[technique] ?? []).map(async (one) => ({
          on: one.on,
          pixels: await this.draw(drawOnNeck(one, spec.cut, library, { width, height, picture: technique }), {
            width,
            height,
            see: true,
          }),
        })),
      );
      const pixels = compose(spec, { body, sleeves, neck }, template, technique);
      return sharp(pixels, { raw: { width, height, channels: 4 } })
        .resize({ width: PICTURE_WIDTH, kernel: "mitchell" })
        .png({ compressionLevel: 3 })
        .toBuffer();
    };
    const [photo, threeD] = await Promise.all([picture(TECHNIQUES[0]), picture(TECHNIQUES[1])]);
    return { photo, "3d": threeD };
  }
}
