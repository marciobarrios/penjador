import { describe, expect, it } from "bun:test";
import { locales } from "@/i18n/config";
import { messages } from "@/i18n/messages";
import { errorCodes } from "@/lib/result";

type Tree = { [key: string]: string | Tree };

function flatten(tree: Tree, prefix = ""): Map<string, string> {
  const all = new Map<string, string>();
  for (const [key, value] of Object.entries(tree)) {
    if (typeof value === "string") {
      all.set(prefix + key, value);
    } else {
      for (const [inner, text] of flatten(value, `${prefix}${key}.`)) {
        all.set(inner, text);
      }
    }
  }
  return all;
}

/** Names of the values and tags a message takes: `{count, plural, …}`, `{name}` and `<link>`. */
const placeholders = (text: string) =>
  [...new Set([...text.matchAll(/\{([a-z]\w*)(?=[,}])|<(\w+)>/gi)].map((match) => match[1] ?? match[2]))].toSorted();

const english = flatten(messages.en);

describe.each(locales.filter((locale) => locale !== "en"))("messages in %s", (locale) => {
  const translated = flatten(messages[locale]);

  it("has the same keys as English", () => {
    expect([...translated.keys()].toSorted()).toEqual([...english.keys()].toSorted());
  });

  it("uses the same placeholders as English", () => {
    for (const [key, text] of english) {
      expect(placeholders(translated.get(key) ?? ""), key).toEqual(placeholders(text));
    }
  });

  it("leaves nothing empty", () => {
    expect([...translated].filter(([, text]) => text.trim() === "")).toEqual([]);
  });
});

it("explains every error code", () => {
  expect(Object.keys(messages.en.common.errors).toSorted()).toEqual([...errorCodes].toSorted());
});
