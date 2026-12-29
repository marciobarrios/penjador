// A spreadsheet runs a cell that starts like a formula. Some split on ";" or tabs, which starts new cells.
const FORMULA_START = /(^|[;\t\r\n])(?=[\t\r]|\s*[=+\-@＝＋－＠])/g;

/** A cell as text a spreadsheet shows and never runs. Numbers are left as numbers. */
function cell(value: string | number | null): string {
  if (value === null) {
    return "";
  }
  const text = typeof value === "number" ? String(value) : value.replaceAll(FORMULA_START, "$1'");
  return `"${text.replaceAll('"', '""')}"`;
}

/** With a byte order mark, so that Excel reads the accents. */
export function toCsv(rows: ReadonlyArray<ReadonlyArray<string | number | null>>): string {
  return `\uFEFF${rows.map((row) => row.map((value) => cell(value)).join(",")).join("\r\n")}\r\n`;
}
