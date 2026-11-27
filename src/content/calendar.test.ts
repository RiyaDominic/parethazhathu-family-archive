import { describe, expect, it } from "vitest";
import { archiveDay, calendarMonth } from "./calendar";
describe("archive calendar", () => {
  it("uses the Kolkata date across UTC midnight boundaries", () => {
    expect(archiveDay(new Date("2024-02-28T18:29:59Z"))).toBe("2024-02-28");
    expect(archiveDay(new Date("2024-02-28T18:30:00Z"))).toBe("2024-02-29");
  });
  it("moves between calendar years and counts leap days", () => {
    expect(calendarMonth("2024-02").days).toBe(29);
    expect(calendarMonth("2025-02").days).toBe(28);
    expect(calendarMonth("2025-01").shift(-1)).toBe("2024-12");
    expect(calendarMonth("2025-12").shift(1)).toBe("2026-01");
  });
});
