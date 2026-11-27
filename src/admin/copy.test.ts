import { describe, expect, it } from "vitest";
import en from "../i18n/en.json";
import ml from "../i18n/ml.json";
import { human } from "./copy";

describe("administrator translations", () => {
  it("keeps the English and Malayalam catalogs in sync", () => {
    expect(Object.keys(ml.admin).sort()).toEqual(Object.keys(en.admin).sort());
    for (const [key, value] of Object.entries(ml.admin)) {
      if (key !== "locale") expect(value).toMatch(/[\u0d00-\u0d7f]/);
    }
  });
  it("translates all account roles and email delivery outcomes", () => {
    const translation = (key: string) => ml.admin[key as keyof typeof ml.admin];
    for (const value of [
      "SUPER_ADMIN",
      "FAMILY_ADMIN",
      "FAMILY_MEMBER",
      "PENDING",
      "SENT",
      "FAILED",
      "BOUNCED",
    ]) {
      expect(human(value, translation)).toMatch(/[\u0d00-\u0d7f]/);
    }
  });
});
