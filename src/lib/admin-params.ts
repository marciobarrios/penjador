/** Reads the filters of an admin list from the address. Anything unexpected falls back to the default. */
export type SearchParams = Record<string, string | Array<string> | undefined>;

export function textParam(params: SearchParams, name: string): string {
  const value = params[name];
  return typeof value === "string" ? value.slice(0, 80).trim() : "";
}

export function choiceParam<T extends string>(
  params: SearchParams,
  name: string,
  choices: ReadonlyArray<T>,
  fallback: T,
): T {
  return choices.find((choice) => choice === params[name]) ?? fallback;
}

export function pageParam(params: SearchParams): number {
  const page = Number(params.page);
  return Number.isInteger(page) && page > 0 && page < 10_000 ? page : 1;
}
