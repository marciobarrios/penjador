import { expect, it } from "bun:test";
import { safePath } from "@/lib/safe-path";

it("keeps paths inside the app", () => {
  expect(safePath("/shirt/1?from=rail#photos")).toBe("/shirt/1?from=rail#photos");
});

it.each([
  "",
  "shirt/1",
  "https://evil.example",
  "//evil.example",
  String.raw`/\evil.example`,
  "/\t/evil.example",
  "/.//evil.example",
])("sends %j to the start page", (next) => {
  expect(safePath(next)).toBe("/");
});
