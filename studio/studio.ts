/** Makes the pictures of the shirts: spec → flat artwork → both techniques. */
import { chromium } from "@playwright/test";
import type { Browser } from "@playwright/test";
import sharp from "sharp";
import { CANVAS, SCALE, drawArtwork } from "./artwork.ts";
import type { Library } from "./artwork.ts";
import { compose } from "./compose.ts";
import type { Pixels } from "./compose.ts";
import { TECHNIQUES } from "./settings.ts";
import type { Technique } from "./settings.ts";
import type { Cut, Spec } from "./spec.ts";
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

  private async template(technique: Technique, cut: Cut): Promise<Template> {
    const key = `${technique}-${cut}`;
    const known = this.templates.get(key) ?? readTemplate(technique, cut);
    this.templates.set(key, known);
    return known;
  }

  private async draw(svg: string): Promise<Pixels> {
    const [width, height] = [CANVAS.width * SCALE, CANVAS.height * SCALE];
    const page = await this.browser.newPage({ viewport: { width, height } });
    try {
      await page.setContent(`<style>body{margin:0}svg{display:block}</style>${svg}`);
      const png = await page.screenshot();
      const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
      return { data, width: info.width, height: info.height };
    } finally {
      await page.close();
    }
  }

  /** Both pictures, as RGBA PNG files with the background cut out. */
  async make(spec: Spec, library: Library): Promise<Record<Technique, Buffer>> {
    const drawing = drawArtwork(spec, library);
    const [body, sleeves] = await Promise.all([this.draw(drawing.body), this.draw(drawing.sleeves)]);
    const picture = async (technique: Technique): Promise<Buffer> => {
      const template = await this.template(technique, spec.cut);
      const pixels = compose(spec, { body, sleeves }, template, technique);
      return sharp(pixels, { raw: { width: template.width, height: template.height, channels: 4 } })
        .resize({ width: PICTURE_WIDTH, kernel: "mitchell" })
        .png({ compressionLevel: 3 })
        .toBuffer();
    };
    const [photo, threeD] = await Promise.all([picture(TECHNIQUES[0]), picture(TECHNIQUES[1])]);
    return { photo, "3d": threeD };
  }
}
