import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Hanger } from "@/components/shirt/hanger";
import { KitArt } from "@/components/shirt/kit-art";
import { Button } from "@/components/ui/button";
import type { Color, Pattern } from "@/lib/domain";

/** Invented shirts: real clubs' crests and brands are not ours to show here. */
const samples: Array<{ colors: Array<Color>; pattern: Pattern }> = [
  { colors: ["blue", "maroon", "yellow"], pattern: "stripes" },
  { colors: ["white", "red", "red"], pattern: "sash" },
  { colors: ["yellow", "darkgreen"], pattern: "sleeves" },
  { colors: ["green", "white"], pattern: "hoops" },
  { colors: ["black", "gold", "gold"], pattern: "pinstripes" },
  { colors: ["skyblue", "white", "navy"], pattern: "halves" },
  { colors: ["orange", "black"], pattern: "band" },
  { colors: ["red", "white"], pattern: "checks" },
  { colors: ["purple", "white"], pattern: "solid" },
];

export async function Landing() {
  const t = await getTranslations("auth.landing");
  return (
    <div className="flex flex-1 flex-col gap-10 pt-6 sm:gap-14 sm:pt-12">
      <div className="mx-auto flex w-full max-w-7xl flex-col items-start gap-5 px-4 sm:px-6">
        <h1 className="max-w-3xl font-extrabold text-6xl leading-none sm:text-8xl">{t("title")}</h1>
        <p className="max-w-xl text-lg text-muted-foreground">{t("body")}</p>
        <div className="flex flex-wrap items-center gap-4">
          <Button render={<Link href="/login" />} size="xl">
            {t("start")}
          </Button>
          <span className="inline-flex items-center gap-2 font-medium text-sm">
            <span aria-hidden="true" className="flag-checks size-4 rounded-xs" />
            {t("beta")}
          </span>
        </div>
      </div>
      <div aria-label={t("demo")} className="relative overflow-hidden" role="img">
        <div className="rail-tube absolute inset-x-0 top-3" />
        <div className="rail flex justify-center pb-10">
          {samples.map(({ colors, pattern }, index) => (
            <div className="rail-item shrink-0" key={pattern}>
              <div className="hang-in flex flex-col items-center" style={{ animationDelay: `${index * 70}ms` }}>
                <Hanger />
                <div className="rail-shirt -mt-5 flex justify-center">
                  <KitArt className="drop-shadow-md" colors={colors} pattern={pattern} />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
