import { describe, expect, test } from "bun:test";
import { parseKitTables } from "../../scripts/kit-table.ts";
import type { KitPeriod } from "../../scripts/kit-table.ts";

const rows = (periods: Array<KitPeriod>, kind: KitPeriod["kind"]) =>
  periods.filter((p) => p.kind === kind).map((p) => `${p.start_year}-${p.end_year} ${p.value}`);

const read = (wikitext: string) => {
  const { periods } = parseKitTables(`== Kit suppliers and shirt sponsors ==\n${wikitext}`);
  return { maker: rows(periods, "maker"), sponsor: rows(periods, "sponsor") };
};

const table = (header: string, ...body: Array<string>) =>
  `{| class="wikitable"\n|-\n${header}\n|-\n${body.join("\n|-\n")}\n|}`;
const THREE = "!Period\n!Kit manufacturer\n!Shirt main sponsor";

describe("parseKitTables", () => {
  test("expands rowspan and merges, ending a period the season before its last year", () => {
    const result = read(
      table(
        `${THREE}\n!Shirt sub sponsor(s)`,
        "|1899–1982\n|''None''\n|rowspan=2|''None''\n|rowspan=2|''None''",
        "|1982–1992\n|[[Meyba]]",
        "|1992–1998\n|[[Kappa (company)|Kappa]]\n|''None''\n|''None''",
        '|1998–2003\n|rowspan="2"|[[Nike, Inc.|Nike]]<ref name=a>{{cite web|title=x}}</ref>\n|[[UNICEF]]\n|[[TV3]] (left sleeve)',
        "|2003–present\n|{{nowrap|[[Qatar Airways]]<br />{{small|(€33m/year)}}}}\n|[[UNICEF]] (back shirt)",
      ),
    );
    expect(result.maker).toEqual(["1982-1991 Meyba", "1992-1997 Kappa", "1998-2026 Nike"]);
    expect(result.sponsor).toEqual(["1998-2002 UNICEF", "2003-2026 Qatar Airways"]);
  });

  test("reads inline cells, flags, two-digit years and single seasons", () => {
    const result = read(
      table(
        "! Period !! Company",
        "| 1998–99 || {{flagicon|ENG}} [[Reebok]]",
        "| 2000 || {{flagicon|URU}} Covadonga",
        "| 2000–06 || [[Umbro]]",
        "| 2006– || [[Puma SE|PUMA]]",
      ).replace("Company", "Kit manufacturer"),
    );
    expect(result.maker).toEqual(["1998-1998 Reebok", "2000-2000 Covadonga", "2000-2005 Umbro", "2006-2026 Puma"]);
  });

  test("includes both ends when a calendar-year table leaves no shared years", () => {
    const result = read(
      table(
        "!Period\n!Kit manufacturer\n!Shirt sponsor",
        "|1977–78\n|[[Adidas]]\n|rowspan=2|{{small|None}}",
        "|1979\n|[[Admiral Sportswear|Admiral]]",
        "|1980\n|[[Admiral Sportswear|Admiral]]\n|[[ICA AB|ICA]]",
        "|1981–92\n|Adidas\n|ICA",
        "|1993–96\n|[[ASICS]]\n|ICA",
        "|1997–99\n|Adidas\n|ICA",
      ),
    );
    expect(result.maker).toEqual([
      "1977-1978 Adidas",
      "1979-1980 Admiral",
      "1981-1992 Adidas",
      "1993-1996 Asics",
      "1997-1999 Adidas",
    ]);
    expect(result.sponsor).toEqual(["1980-1999 ICA"]);
  });

  test("keeps the printed brand of a sponsor column split in four", () => {
    const result = read(`{| class="wikitable"
|-
! rowspan="2" | Period
! rowspan="2" | Kit manufacturer
! colspan="4" | Shirt sponsor
|-
! Brand
! Company
! Back
! Sleeve
|-
|1982–83
|Ennerre
|[[Hitachi]]
|[[Hitachi Europe]]
| rowspan="2" | ''None''
| rowspan="2" | ''None''
|-
|1983–84
|[[Lotto]]
| colspan="2" |Olio Cuore
|}`);
    expect(result.maker).toEqual(["1982-1982 Ennerre", "1983-1983 Lotto"]);
    expect(result.sponsor).toEqual(["1982-1982 Hitachi", "1983-1983 Olio Cuore"]);
  });

  test("reads separate tables for sponsor and maker", () => {
    const result = read(`${table("! Year !! Shirt sponsor !! Branch", "| 1976–1980 || Erdgas || Gas")}
${table("! Year !! Manufacturer", "| 1976–1992 || [[Puma AG|Puma]]")}`);
    expect(result).toEqual({ maker: ["1976-1991 Puma"], sponsor: ["1976-1979 Erdgas"] });
  });

  test("drops dashes, in-house kits and cells with more than one name", () => {
    const result = read(
      table(
        THREE,
        "|1998–2000\n|In-house\n|—",
        "|2000–2002\n|[[Nike]] / [[Puma]]\n|[[Fiat]]<br />[[Opel]]",
        "|2002–2004\n|[[Kelme]]\n|[[Cajastur]] & [[Asturias]]",
      ),
    );
    expect(result).toEqual({ maker: ["2002-2003 Kelme"], sponsor: [] });
  });

  test("skips periods it cannot read and rows that contradict each other", () => {
    const result = read(
      table(
        THREE,
        "|Before 1990\n|Adidas\n|Teka",
        "|1990–1995\n|Puma\n|rowspan=2|Teka",
        "|1990–1995\n|Umbro",
        "|1995–2000\n|Joma\n|Teka",
        "|2000–2005\n|Kappa\n|Teka",
      ),
    );
    expect(result.maker).toEqual(["1995-1999 Joma", "2000-2004 Kappa"]);
    expect(result.sponsor).toEqual(["1990-2004 Teka"]);
  });

  test("reads headers styled with templates, and leaves unlinked pairs of sponsors out", () => {
    const style = 'style="{{box-shadow border|a|#543C94|2px}}" |';
    const result = read(
      table(
        `!${style} Period\n!${style} Kit manufacturer\n!${style} Shirt sponsor`,
        "|2000–2002\n|Unidentified\n|[[Megatone]] & Goodyear",
        "|2002–2004\n|[[Kappa]]\n|[[Scottish & Newcastle]]",
        "|2004–2006\n|[[Kappa]]\n|Home: Acme",
      ),
    );
    expect(result).toEqual({ maker: ["2002-2005 Kappa"], sponsor: ["2002-2003 Scottish & Newcastle"] });
  });

  test("finds tables laid out inside another table", () => {
    const result = read(`{|
|valign="top"|
${table("!Period!!Supplier!!Sponsor", "|2006–07||ProStar||Acme")}
|valign="top"|
${table("!Manufacturer!!Period", "|Umbro||2007–2010")}
|}`);
    expect(result).toEqual({ maker: ["2006-2006 ProStar", "2007-2009 Umbro"], sponsor: ["2006-2006 Acme"] });
  });

  test("reads names behind interlanguage links and drops company forms of known brands", () => {
    const result = read(table(THREE, "|2000–2005\n|[[Admiral Sportswear]]\n|{{ill|Prioritet Finans|sv}}"));
    expect(result).toEqual({ maker: ["2000-2004 Admiral"], sponsor: ["2000-2004 Prioritet Finans"] });
  });

  test("recovers from a table that a template closes", () => {
    const result = read(`{|
|-
|* A former player
{{col-end}}
== Shirt sponsors ==
${table(THREE, "|2000–2005\n|Nike\n|Acme")}`);
    expect(result).toEqual({ maker: ["2000-2004 Nike"], sponsor: ["2000-2004 Acme"] });
  });

  test("ignores tables about other things", () => {
    const stadium = parseKitTables(`== Stadium naming ==\n${table("! Years !! Sponsor", "| 2000–2005 || Acme")}`);
    const league = parseKitTables(`== History ==\n${table("! Season !! Sponsor", "| 2000–01 || Acme")}`);
    const basketball = parseKitTables(`== Basketball ==\n${table(THREE, "|2000–2005\n|Nike\n|Acme")}`);
    expect([stadium.periods, league.periods, basketball.periods]).toEqual([[], [], []]);
  });
});
