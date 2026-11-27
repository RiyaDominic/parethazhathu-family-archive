import { describe, it, expect } from "vitest";
import en from "./i18n/en.json";
import ml from "./i18n/ml.json";
describe("public bilingual interface", () => {
  it("translates every shared and authentication label", () => {
    for (const group of ["common", "auth"] as const) {
      expect(Object.keys(en[group]).sort()).toEqual(
        Object.keys(ml[group]).sort(),
      );
      expect(
        Object.values(ml[group]).every((v) => /[\u0d00-\u0d7f]/.test(v)),
      ).toBe(true);
    }
  });
});

it("keeps the complete English and Malayalam catalogs aligned", () => {
  function keys(value: unknown, prefix = ""): string[] {
    if (typeof value !== "object" || value === null) return [prefix];
    return Object.entries(value).flatMap(([key, child]) =>
      keys(child, prefix ? prefix + "." + key : key),
    );
  }
  expect(keys(en).sort()).toEqual(keys(ml).sort());
});
