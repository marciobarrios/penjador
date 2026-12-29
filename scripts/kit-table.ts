/**
 * Reads "kit manufacturer and shirt sponsor" tables out of Wikipedia wikitext. Pure: no network.
 * A wrong period is worse than a missing one, so anything unclear is dropped and counted.
 */
import { canonicalMaker, normalize } from "../src/lib/normalize.ts";

export type PeriodKind = "maker" | "sponsor";

export interface KitPeriod {
  kind: PeriodKind;
  value: string;
  start_year: number;
  end_year: number;
}

export interface KitTableResult {
  periods: Array<KitPeriod>;
  /** Why things were left out, for the report. */
  skipped: Record<string, number>;
}

const LATEST_SEASON = 2026;

type Skipped = Record<string, number>;
const skip = (skipped: Skipped, reason: string, count = 1): void => {
  skipped[reason] = (skipped[reason] ?? 0) + count;
};

// ---------------------------------------------------------------------------------------------
// Tables

interface Cell {
  header: boolean;
  text: string;
  rowspan: number;
  colspan: number;
}

interface Table {
  headings: Array<string>;
  caption: string;
  rows: Array<Array<Cell>>;
}

const count = (text: string, token: string): number => text.split(token).length - 1;

/** Splits on a separator that is not inside a link or a template. */
function splitTopLevel(text: string, separator: string): Array<string> {
  const parts: Array<string> = [];
  let depth = 0;
  let from = 0;
  for (let at = 0; at < text.length; at += 1) {
    const pair = text.slice(at, at + 2);
    if (pair === "[[" || pair === "{{") {
      depth += 1;
      at += 1;
    } else if (pair === "]]" || pair === "}}") {
      depth -= 1;
      at += 1;
    } else if (depth <= 0 && text.startsWith(separator, at)) {
      parts.push(text.slice(from, at));
      from = at + separator.length;
      at = from - 1;
    }
  }
  parts.push(text.slice(from));
  return parts;
}

function parseCell(source: string, header: boolean): Cell {
  const [first = "", ...rest] = splitTopLevel(source, "|");
  // Styles may come from a template, so braces are fine as long as there is an attribute.
  const hasAttributes = rest.length > 0 && !first.includes("[[") && (first.includes("=") || !first.includes("{{"));
  const attributes = hasAttributes ? first : "";
  const span = (name: string): number => {
    const found = new RegExp(`${name}\\s*=\\s*["']?\\s*(\\d+)`, "i").exec(attributes);
    return Math.min(Math.max(Number(found?.[1] ?? 1), 1), 100);
  };
  return {
    header,
    text: (hasAttributes ? rest.join("|") : source).trim(),
    rowspan: span("rowspan"),
    colspan: span("colspan"),
  };
}

function findTables(wikitext: string): Array<Table> {
  const clean = wikitext
    .replaceAll(/<!--[\s\S]*?-->/g, "")
    .replaceAll(/<ref\b[^>]*\/>/gi, "")
    .replaceAll(/<ref\b[^>]*>[\s\S]*?<\/ref>/gi, "");

  interface Frame {
    table: Table;
    row: Array<{ source: string; header: boolean }>;
    /** Templates still open in the current cell. */
    braces: number;
  }
  const tables: Array<Table> = [];
  const headings: Array<{ level: number; title: string }> = [];
  // Many articles lay their tables out inside another table, so they nest.
  const open: Array<Frame> = [];

  const endRow = (frame: Frame): void => {
    if (frame.row.length > 0) {
      frame.table.rows.push(frame.row.map((cell) => parseCell(cell.source, cell.header)));
    }
    frame.row = [];
  };
  const close = (): void => {
    const frame = open.pop();
    if (frame) {
      endRow(frame);
      tables.push(frame.table);
    }
  };

  for (const line of clean.split("\n")) {
    const trimmed = line.trim();
    const heading = /^(={2,6})\s*(.*?)\s*\1$/.exec(trimmed);
    if (heading) {
      // Some tables are closed by a template instead of "|}". A heading ends them all the same.
      while (open.length > 0) {
        close();
      }
      const level = heading[1]?.length ?? 2;
      while ((headings.at(-1)?.level ?? 0) >= level) {
        headings.pop();
      }
      headings.push({ level, title: cleanText(heading[2] ?? "") });
      continue;
    }

    const frame = open.at(-1);
    // Inside a template that spans lines, a leading pipe is not table syntax.
    const syntax = !frame || frame.braces <= 0;
    if (syntax && /^:*\{\|/.test(trimmed)) {
      open.push({ table: { headings: headings.map((item) => item.title), caption: "", rows: [] }, row: [], braces: 0 });
    } else if (!frame) {
      continue;
    } else if (syntax && trimmed.startsWith("|}")) {
      close();
    } else if (syntax && trimmed.startsWith("|-")) {
      endRow(frame);
    } else if (syntax && trimmed.startsWith("|+")) {
      frame.table.caption = cleanText(trimmed.slice(2));
    } else {
      if (syntax && (trimmed.startsWith("|") || trimmed.startsWith("!"))) {
        const header = trimmed.startsWith("!");
        const cells = splitTopLevel(trimmed.slice(1), "||").flatMap((part) =>
          header ? splitTopLevel(part, "!!") : [part],
        );
        frame.row.push(...cells.map((source) => ({ source, header })));
      } else {
        const last = frame.row.at(-1);
        if (last) {
          last.source += `\n${line}`;
        }
      }
      frame.braces += count(line, "{{") - count(line, "}}");
    }
  }
  while (open.length > 0) {
    close();
  }
  return tables;
}

/** Spreads rowspan and colspan out, the way a browser draws the table. */
function toGrid(rows: ReadonlyArray<ReadonlyArray<Cell>>): Array<Array<Cell | undefined>> {
  const grid: Array<Array<Cell | undefined>> = rows.map(() => []);
  for (const [r, cells] of rows.entries()) {
    let column = 0;
    for (const cell of cells) {
      while (grid[r]?.[column]) {
        column += 1;
      }
      for (let down = 0; down < cell.rowspan; down += 1) {
        const target = grid[r + down];
        for (let across = 0; target && across < cell.colspan; across += 1) {
          target[column + across] = cell;
        }
      }
      column += cell.colspan;
    }
  }
  return grid;
}

// ---------------------------------------------------------------------------------------------
// Cell text

const UNWRAP = new Set(["nowrap", "nobr", "nobreak", "small", "smaller", "big", "center", "nobold", "no wrap"]);
const DASHES = new Set(["ndash", "mdash", "dash", "snd", "spnd", "spaced ndash", "en dash", "sdash", "endash"]);
const LISTS = new Set(["plainlist", "plain list", "ubl", "unbulleted list", "flatlist", "hlist", "bulleted list"]);

function expandTemplate(body: string): string {
  const [rawName = "", ...args] = splitTopLevel(body, "|");
  const name = rawName.trim().toLowerCase().replaceAll("_", " ");
  const positional = args.filter((arg) => !/^\s*[\w ]+=/.test(arg));
  if (UNWRAP.has(name)) {
    return positional.join(" ");
  }
  if (DASHES.has(name)) {
    return "-";
  }
  if (LISTS.has(name)) {
    return `\n${positional.join("\n")}\n`;
  }
  if (name === "sort" || name === "lang") {
    return positional[1] ?? "";
  }
  // Links to another language's Wikipedia: the first argument is the name.
  if (name === "ill" || name === "interlanguage link" || name === "abbr") {
    return positional[0] ?? "";
  }
  // Flags, notes, citations and the rest say nothing about the value.
  return "";
}

/** Wikitext to plain lines. Links become their label between two marks, so they can be counted. */
function toLines(source: string): Array<string> {
  let text = source;
  let previous = "";
  while (text !== previous) {
    previous = text;
    text = text.replaceAll(/\{\{((?:(?!\{\{|\}\})[\s\S])*)\}\}/g, (_, body: string) => expandTemplate(body));
  }
  return text
    .replaceAll(/\[\[\s*(?:File|Image)\s*:(?:\[\[[^\]]*\]\]|[^\]])*\]\]/gi, "")
    .replaceAll(/\[\[(?:[^\]|]*\|)?([^\]|]*)\]\]/g, "\u{27E6}$1\u{27E7}")
    .replaceAll(/\[(?:https?:)?\/\/[^\s\]]+\s*([^\]]*)\]/g, "$1")
    .replaceAll(/<br\s*\/?\s*>|<\/?(?:li|p|div)\b[^>]*>/gi, "\n")
    .replaceAll(/<(sup|s|del)\b[^>]*>[\s\S]*?<\/\1>/gi, "")
    .replaceAll(/<[^>]+>/g, "")
    .replaceAll(/'{2,}/g, "")
    .replaceAll(/&nbsp;|&thinsp;/g, " ")
    .replaceAll(/&ndash;|&mdash;/g, "-")
    .replaceAll("&amp;", "&")
    .replaceAll(/\[\s*(?:\d+|[a-z]|note \d+)\s*\]|[*†‡¹²³§¶](?=\s|$)/g, "")
    .split("\n")
    .map((line) => line.replace(/^\s*[*#:]+/, "").trim())
    .filter((line) => line !== "");
}

function cleanText(source: string): string {
  return toLines(source)
    .join(" ")
    .replaceAll(/[\u{27E6}\u{27E7}]/gu, "")
    .replaceAll(/\s+/g, " ")
    .trim();
}

const NOT_A_NAME =
  /^(none|no( (shirt|kit|main|official))?( (sponsors?|manufacturer|supplier|sponsorship|brand|logo))?|n a|na|unknown|tbc|tbd|tba|nil|in house.*|own( (brand|production|label|make))?|self( (made|produced|manufactured|supplied|branded))?|unbranded|unsponsored|various|no data|without sponsor|sin patrocinador|vacant|local|unidentified( .*)?|unspecified|no records?|nr|nil .*|made by( the)? club|club made|no head sponsor|n a .*|sport)$/;
/** Sponsors that are not the one across the chest. */
const OTHER_PLACE = /\([^)]*\b(sleeves?|back|rear|shorts?|socks?|training|shoulders?|collar)\b[^)]*\)/i;

/** The single name in a cell, or why there is none. */
function readValue(source: string): { value: string } | { reason: string } {
  const lines = toLines(source)
    .filter((line) => !OTHER_PLACE.test(line))
    .map((line) =>
      line
        .replaceAll(/\([^()]*\)/g, "")
        .replace(/[\s,;:.\-–—]+$/, "")
        .trim(),
    )
    .filter((line) => line !== "" && !/^[([{]|[)\]}]$/.test(line));
  const plain = lines.map((line) => line.replaceAll(/[\u{27E6}\u{27E7}]/gu, "").trim());
  const named = plain.filter((line) => normalize(line) !== "" && !NOT_A_NAME.test(normalize(line)));
  if (named.length === 0) {
    return { reason: "no value (none, dash, in-house)" };
  }
  const distinct = new Set(named.map((line) => normalize(line)));
  const linked = lines.join(" ").split("\u{27E6}").length - 1;
  const value = (named[0] ?? "").replaceAll(/\s+/g, " ");
  // "A & B" is often two sponsors. It is one name when a single link covers all of it.
  const oneLink = lines.some(
    (line) => /^\u{27E6}[^\u{27E7}]*\u{27E7}$/u.test(line) && line.slice(1, -1).replaceAll(/\s+/g, " ") === value,
  );
  if (
    (!oneLink && /\s(&|and|-)\s/.test(value)) ||
    /^(home|away|third|front|back|league|cup)\s*:/i.test(value) ||
    distinct.size > 1 ||
    named.length < plain.filter((line) => normalize(line) !== "").length ||
    linked > 1 ||
    /\/|;|\s\+\s|→|,(?!\s*(Inc|Ltd|S\.A)\b)/.test(value)
  ) {
    return { reason: "several names in one cell" };
  }
  if (value.length > 40 || /\?|^\d{4}\b|[{}|=\][]/.test(value) || !/[\p{L}\p{N}]/u.test(value)) {
    return { reason: "cell is not a name" };
  }
  return { value };
}

const MAKER_SUFFIX = /\s+(sportswear|sports|sport italia|ag|se|inc\.?)$/i;
function makerName(value: string): string {
  const short = value.replace(MAKER_SUFFIX, "").trim();
  // Only drop the company form when what is left is a brand on the list, which gets respelled.
  const shouted = short.toUpperCase();
  return canonicalMaker(shouted) === shouted ? canonicalMaker(value) : canonicalMaker(short);
}

// ---------------------------------------------------------------------------------------------
// Periods

interface Span {
  from: number;
  /** The year written at the end; null while the deal is running. */
  to: number | null;
  /** How the end is meant when the notation alone says it. */
  form: "single" | "range" | "seasons" | "open";
}

function fullYear(from: number, to: string): number {
  if (to.length === 4) {
    return Number(to);
  }
  const year = Math.floor(from / 100) * 100 + Number(to);
  return year < from ? year + 100 : year;
}

const OPEN = "(?:present|now|current|currently|today|date|onwards?|)";

function parseSpan(part: string): Span | null {
  const season = String.raw`(\d{4})\s*[-/]\s*(\d{4}|\d{2})`;
  let found = new RegExp(String.raw`^${season}\s*-\s*${season}$`).exec(part);
  if (found) {
    // "1998/99-2002/03" names both seasons, so the last one is included.
    return { from: Number(found[1]), to: Number(found[3]), form: "seasons" };
  }
  found = /^(\d{4})$/.exec(part);
  if (found) {
    return { from: Number(found[1]), to: Number(found[1]), form: "single" };
  }
  found =
    new RegExp(String.raw`^(\d{4})(?:\s*/\s*\d{2})?\s*(?:-\s*${OPEN}|\+)$`).exec(part) ??
    /^(?:since|from)\s+(\d{4})$/.exec(part);
  if (found) {
    return { from: Number(found[1]), to: null, form: "open" };
  }
  found = /^(\d{4})\s*\/\s*(\d{2}|\d{4})$/.exec(part);
  if (found && fullYear(Number(found[1]), found[2] ?? "") === Number(found[1]) + 1) {
    return { from: Number(found[1]), to: Number(found[1]), form: "single" };
  }
  found = /^(\d{4})\s*-\s*(\d{4}|\d{2})$/.exec(part);
  if (found) {
    const from = Number(found[1]);
    const to = fullYear(from, found[2] ?? "");
    return to < from ? null : { from, to, form: "range" };
  }
  return null;
}

/** Every span in a period cell, or null when any of it cannot be read. */
function readPeriod(source: string): Array<Span> | null {
  const text = toLines(source)
    .join(";")
    .replaceAll(/[\u{27E6}\u{27E7}]/gu, "")
    .replaceAll(/\([^()]*\)/g, "")
    .replaceAll(/[–—−‒→]|\bto\b|\buntil\b(?=\s*(present|now))/gi, "-")
    .toLowerCase();
  const parts = text
    .split(/[,;&]|\band\b/)
    .map((part) => part.trim())
    .filter((part) => part !== "");
  const spans = parts.map(parseSpan);
  const valid = spans.filter((span): span is Span => span !== null && span.from >= 1870 && span.from <= LATEST_SEASON);
  return parts.length > 0 && valid.length === parts.length ? valid : null;
}

/**
 * Calendar-year leagues write "1993-96, 1997-99" and mean both ends. Only believe that when the
 * table shows it more than once and more often than the usual "1993-96, 1996-99".
 */
function endsAreIncluded(spans: ReadonlyArray<Span>): boolean {
  const sorted = [...new Map(spans.map((span) => [`${span.from}-${span.to}`, span])).values()].sort(
    (a, b) => a.from - b.from || (a.to ?? 9999) - (b.to ?? 9999),
  );
  let included = 0;
  let shared = 0;
  for (const [index, span] of sorted.entries()) {
    const next = sorted[index + 1];
    if (span.form !== "range" || !next) {
      continue;
    }
    included += next.from === (span.to ?? 0) + 1 ? 1 : 0;
    shared += next.from === span.to ? 1 : 0;
  }
  return included >= 2 && included > shared;
}

function seasons(span: Span, included: boolean): { start_year: number; end_year: number } {
  let end = span.to ?? LATEST_SEASON;
  if (span.form === "range" && !included) {
    end -= 1;
  }
  return { start_year: span.from, end_year: Math.max(span.from, Math.min(end, LATEST_SEASON)) };
}

// ---------------------------------------------------------------------------------------------
// Columns

const PERIOD_HEADER = /^(periods?|years?|seasons?|dates?|duration|span|tenure|era)\b/;
const MAKER_HEADER =
  /^(official )?((kit|shirt|jersey|apparel|clothing|equipment|technical|sportswear|sports wear|uniform|strip) )?((kit )?(manufacturers?|suppliers?|makers?|providers?|producers?))( sponsors?)?$|^(technical sponsors?|sportswear|brand)$/;
const SPONSOR_HEADER =
  /^((official|main|master|primary|principal|chief|major|general|front|chest) )*((shirt|jersey|front|chest|commercial|club|team) )?((main|master|primary|front|chest) )?(sponsors?|sponsorship|partners?)( name)?$/;
const AMBIGUOUS_HEADER = /^(kit|strip) sponsors?$/;
const OTHER_SPONSOR_HEADER =
  /\b(back|rear|sleeves?|shorts?|socks?|sub|secondary|other|training|company|industry|branch|sector)\b/;
const MAIN_LEAF = /\b(brand|main|front|chest|primary|name|shirt|sponsors?)\b/;

const headerKey = (text: string): string =>
  normalize(
    cleanText(text)
      .replaceAll(/\(e?s\)/gi, "s")
      .replaceAll(/\((main|front|chest|primary)[^)]*\)/gi, "")
      .replaceAll(/\s*\/\s*(supplier|manufacturer)s?/gi, ""),
  );

interface Columns {
  periods: Array<number>;
  maker: number | undefined;
  sponsor: number | undefined;
}

function classify(labels: ReadonlyArray<Array<string>>, heading: string, skipped: Skipped): Columns {
  const periods: Array<number> = [];
  const makers: Array<number> = [];
  const sponsors: Array<number> = [];
  const undecided: Array<number> = [];
  for (const [column, parts] of labels.entries()) {
    const top = parts[0] ?? "";
    const leaf = parts.at(-1) ?? "";
    if (parts.some((part) => PERIOD_HEADER.test(part))) {
      periods.push(column);
    } else if (AMBIGUOUS_HEADER.test(leaf)) {
      undecided.push(column);
    } else if (parts.length > 1 && SPONSOR_HEADER.test(top)) {
      // "Shirt sponsor" spread over sub-columns: keep the chest one, not the sleeve or back.
      if (!OTHER_SPONSOR_HEADER.test(leaf) && MAIN_LEAF.test(leaf)) {
        sponsors.push(column);
      }
    } else if (MAKER_HEADER.test(leaf)) {
      makers.push(column);
    } else if (SPONSOR_HEADER.test(leaf)) {
      sponsors.push(column);
    }
  }
  // A bare "Company" column takes its meaning from the heading above the table.
  if (makers.length === 0 && sponsors.length === 0) {
    const bare = [...labels.keys()].filter((column) =>
      /^(company|companies|name|brand)$/.test(labels[column]?.at(-1) ?? ""),
    );
    if (/manufactur|supplier/i.test(heading) && !/sponsor/i.test(heading)) {
      makers.push(...bare);
    } else if (/shirt sponsor|kit sponsor/i.test(heading) && !/manufactur|supplier/i.test(heading)) {
      sponsors.push(...bare);
    }
  }
  // "Kit sponsor" means the maker in some articles and the shirt sponsor in others.
  if (sponsors.length > 0 && makers.length === 0) {
    makers.push(...undecided);
  } else if (makers.length > 0 && sponsors.length === 0) {
    sponsors.push(...undecided);
  }
  const one = (columns: Array<number>, what: string): number | undefined => {
    const main = columns.filter((column) => labels[column]?.some((part) => /\b(main|front|chest)\b/.test(part)));
    const chosen = main.length === 1 ? main : columns;
    if (chosen.length > 1) {
      skip(skipped, `several ${what} columns`);
      return undefined;
    }
    return chosen[0];
  };
  return { periods, maker: one(makers, "maker"), sponsor: one(sponsors, "sponsor") };
}

// ---------------------------------------------------------------------------------------------
// Reading

const TOPIC =
  /kit|shirt|jersey|sponsor|manufactur|supplier|colou?r|crest|badge|uniform|strip|apparel|identity|commercial/i;
const OTHER_TEAM =
  /women|ladies|femin|femen|basket|handball|futsal|volley|rugby|hockey|cricket|baseball|athletics|youth|reserve|academy|sleeve|secondary sponsor|beach soccer|e-?sports/i;
const OTHER_SUBJECT = /stadium|naming|league/i;

function readTable(table: Table, title: string, skipped: Skipped): Array<KitPeriod> {
  const context = [...table.headings, table.caption];
  // "Stadium and sponsors" may well hold a "Kit suppliers" table.
  const ownHeading = context.findLast((heading) => heading !== "") ?? "";
  if (
    context.some((heading) => OTHER_TEAM.test(heading)) ||
    (context.some((heading) => OTHER_SUBJECT.test(heading)) && !/kit|shirt|jersey/i.test(ownHeading))
  ) {
    return [];
  }
  // A row of headers that spans the whole table is a title, not a column name.
  const width = Math.max(0, ...table.rows.map((row) => row.reduce((sum, cell) => sum + cell.colspan, 0)));
  const rows = table.rows.filter(
    (row, index) => !(index === 0 && row.length === 1 && width > 1 && row[0]?.colspan === width),
  );
  const grid = toGrid(rows);
  let headerRows = rows.findIndex((row) => !row.every((cell) => cell.header));
  if (headerRows === 0 && rows[0]?.some((cell) => PERIOD_HEADER.test(headerKey(cell.text)))) {
    headerRows = 1;
  }
  if (headerRows < 1) {
    return [];
  }
  const labels = Array.from({ length: width }, (_, column) => {
    const cells = new Set(grid.slice(0, headerRows).flatMap((row) => row[column] ?? []));
    return [...cells].map((cell) => headerKey(cell.text)).filter((key) => key !== "");
  });
  const columns = classify(labels, context.filter((item) => item !== "").at(-1) ?? "", skipped);
  if (columns.periods.length === 0 || (columns.maker === undefined && columns.sponsor === undefined)) {
    return [];
  }
  // A lone "Sponsor" column may be about leagues, stadiums or cups.
  const sponsorLabel = columns.sponsor === undefined ? "" : (labels[columns.sponsor]?.[0] ?? "");
  const generic = columns.maker === undefined && !/shirt|jersey|kit|chest|front/.test(sponsorLabel);
  if (generic && !TOPIC.test([title, ...context].join(" "))) {
    skip(skipped, "sponsor table with no sign it is about shirts");
    return [];
  }

  const data = grid.slice(headerRows).filter((_, index) => !rows[headerRows + index]?.every((cell) => cell.header));
  const result: Array<KitPeriod> = [];
  for (const kind of ["maker", "sponsor"] as const) {
    const column = columns[kind];
    if (column === undefined) {
      continue;
    }
    // The period to the left of the value, or the only one when it comes after.
    const periodColumn = columns.periods.findLast((period) => period < column) ?? columns.periods[0] ?? 0;
    const spans = data.map((row) => {
      const cell = row[periodColumn];
      return cell ? readPeriod(cell.text) : null;
    });
    const readable = spans.filter((span) => span !== null).length;
    if (readable < data.length * 0.6) {
      skip(skipped, "table whose periods are mostly unreadable");
      continue;
    }
    const included = endsAreIncluded(spans.flatMap((span) => span ?? []));
    for (const [index, row] of data.entries()) {
      const cell = row[column];
      const read = cell ? readValue(cell.text) : { reason: "missing cell" };
      const found = spans[index];
      if ("reason" in read) {
        skip(skipped, read.reason);
      } else if (!found) {
        skip(skipped, "unreadable period");
      } else {
        const value = kind === "maker" ? makerName(read.value) : read.value;
        result.push(...found.map((span) => ({ kind, value, ...seasons(span, included) })));
      }
    }
  }
  return result;
}

const sameValue = (a: KitPeriod, b: KitPeriod): boolean => {
  const left = normalize(a.value);
  const right = normalize(b.value);
  return left === right || left.startsWith(`${right} `) || right.startsWith(`${left} `);
};

const overlap = (a: KitPeriod, b: KitPeriod): number =>
  Math.min(a.end_year, b.end_year) - Math.max(a.start_year, b.start_year) + 1;

/** Two names for the same seasons. One shared season is a change midway and is fine. */
const contradicts = (a: KitPeriod, b: KitPeriod): boolean =>
  a.kind === b.kind &&
  !sameValue(a, b) &&
  (overlap(a, b) >= 2 || (a.start_year === b.start_year && a.end_year === b.end_year));

/** Joins periods with the same value that touch or overlap. */
export function mergePeriods<T extends KitPeriod>(periods: ReadonlyArray<T>): Array<T> {
  const sorted = [...periods].sort(
    (a, b) => a.kind.localeCompare(b.kind) || a.start_year - b.start_year || a.end_year - b.end_year,
  );
  const merged: Array<T> = [];
  const last = new Map<string, T>();
  for (const period of sorted) {
    const key = `${period.kind} ${normalize(period.value)}`;
    const previous = last.get(key);
    if (previous && period.start_year <= previous.end_year + 1) {
      previous.end_year = Math.max(previous.end_year, period.end_year);
    } else {
      const copy = { ...period };
      merged.push(copy);
      last.set(key, copy);
    }
  }
  return merged;
}

/**
 * Joins what several tables, or several articles, say about one club. The fullest one is taken as
 * it is; the others only add seasons it says nothing about, and none of them if they disagree.
 */
export function combinePeriods<T extends KitPeriod>(
  sources: ReadonlyArray<ReadonlyArray<T>>,
  skipped: Skipped,
): Array<T> {
  const result: Array<T> = [];
  for (const kind of ["maker", "sponsor"] as const) {
    const candidates = sources
      .map((periods) => periods.filter((period) => period.kind === kind))
      .filter((periods) => periods.length > 0)
      .sort((a, b) => b.length - a.length);
    const chosen = [...(candidates[0] ?? [])];
    for (const periods of candidates.slice(1)) {
      if (periods.some((a) => chosen.some((b) => contradicts(a, b)))) {
        skip(skipped, "table that disagrees with a fuller one");
        continue;
      }
      chosen.push(...periods.filter((a) => chosen.every((b) => sameValue(a, b) || overlap(a, b) <= 0)));
    }
    result.push(...mergePeriods(chosen));
  }
  return result;
}

/** `title` is the article's, which tells what an article about kits is about. */
export function parseKitTables(wikitext: string, title = ""): KitTableResult {
  const skipped: Skipped = {};
  const tables = findTables(wikitext).map((table) => {
    const periods = mergePeriods(readTable(table, title, skipped));
    const bad = new Set(periods.filter((a) => periods.some((b) => contradicts(a, b))));
    skip(skipped, "rows that contradict each other", bad.size);
    return periods.filter((period) => !bad.has(period));
  });

  const result = combinePeriods(tables, skipped);
  if (skipped["rows that contradict each other"] === 0) {
    delete skipped["rows that contradict each other"];
  }
  return { periods: result, skipped };
}
