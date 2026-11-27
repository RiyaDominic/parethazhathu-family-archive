import { describe, it, expect } from "vitest";
import {
  makeGraph,
  lineage,
  dateLabel,
  normalized,
  type Relationship,
  type Person,
} from "./model";
import { parseBatch, csvRows, exportGedcom } from "./exchange";
const person = (id: string): Person => ({ id, first_name: id });
const edge = (p: string, c: string): Relationship => ({
  id: p + c,
  relationship_type: "PARENT_CHILD",
  parent_id: p,
  child_id: c,
  spouse_a_id: null,
  spouse_b_id: null,
});
const spouse = (a: string, b: string): Relationship => ({
  id: a + b,
  relationship_type: "SPOUSE",
  spouse_a_id: a,
  spouse_b_id: b,
  parent_id: null,
  child_id: null,
});
describe("Family tree", () => {
  it("uses a recorded union only for a child of both documented parents", () => {
    const g = makeGraph(["a", "b", "c", "d", "e"].map(person), [
      spouse("a", "b"),
      spouse("a", "d"),
      edge("a", "c"),
      edge("b", "c"),
      edge("a", "e"),
    ]);
    expect(g.edges).toContainEqual({
      source: "union-ab",
      target: "c",
      id: "union-ab/c",
    });
    expect(g.edges).toContainEqual({ source: "a", target: "e", id: "a/e" });
    expect(g.edges.filter((e) => e.target === "e")).toHaveLength(1);
  });
  it("retains 3+ parents and ends traversal safely even with cyclic input", () => {
    const rows = [
      edge("a", "d"),
      edge("b", "d"),
      edge("c", "d"),
      edge("d", "a"),
    ];
    expect(lineage("d", rows, "ancestors").size).toBe(4);
    expect(
      makeGraph(["a", "b", "c", "d"].map(person), rows).edges.filter(
        (e) => e.target === "d",
      ),
    ).toHaveLength(3);
  });
  it("can transform a development-only 2000-person tree", () => {
    const p = Array.from({ length: 2000 }, (_, i) => person("p" + i));
    const r = p.slice(1).map((x, i) => edge(p[Math.floor(i / 2)].id, x.id));
    expect(makeGraph(p, r).edges).toHaveLength(1999);
    expect(lineage("p0", r, "descendants").size).toBe(2000);
  });
});
describe("Archive date and language handling", () => {
  it("preserves available precision", () => {
    expect(dateLabel("1890-01-01", "CIRCA", false)).toBe("c. 1890");
    expect(dateLabel("1932-01-01", "YEAR", false)).toBe("1932");
    expect(dateLabel(undefined, "UNKNOWN", true)).toBe("");
  });
  it("normalizes Malayalam joiners", () =>
    expect(normalized("ക\u200dല")).toBe(normalized("കല")));
});
describe("Genealogy exchange", () => {
  it("reads quoted commas and preserves unknown dates", () => {
    expect(csvRows('first_name,last_name\n"A, B","C""D"')[1]).toEqual([
      "A, B",
      'C"D',
    ]);
    expect(
      parseBatch("first_name,birth_date\nA,1890", false).people[0]
        .birth_date_precision,
    ).toBe("YEAR");
  });
  it("rejects impossible dates and unresolved references", () => {
    expect(() =>
      parseBatch("first_name,birth_date\nA,2000-02-31", false),
    ).toThrow();
    expect(() =>
      parseBatch("0 @I1@ INDI\n0 @F1@ FAM\n1 HUSB @I1@\n1 CHIL @I9@", true),
    ).toThrow();
  });
  it("rejects a day inferred from a year or an incomplete GEDCOM date", () => {
    expect(() =>
      parseBatch(
        "first_name,birth_date,birth_date_precision\nA,1900,EXACT",
        false,
      ),
    ).toThrow();
    expect(() =>
      parseBatch("0 @I1@ INDI\n1 BIRT\n2 DATE 12 1900", true),
    ).toThrow();
    expect(
      parseBatch("first_name,birth_date\nA,1900-03", false).people[0]
        .birth_date_precision,
    ).toBe("MONTH");
  });
  it("preserves co-parents without inferring a spouse relationship", () => {
    const batch = parseBatch(
      "0 @I1@ INDI\n0 @I2@ INDI\n0 @I3@ INDI\n0 @F1@ FAM\n1 HUSB @I1@\n1 WIFE @I2@\n1 CHIL @I3@",
      true,
    );
    expect(batch.relationships).toHaveLength(2);
    expect(batch.relationships.every((e) => e.type === "PARENT_CHILD")).toBe(
      true,
    );
  });
  it("round trips known spouses, parents and approximate dates", () => {
    const p = [
      {
        ...person("a"),
        birth_date: "1890-01-01",
        birth_date_precision: "CIRCA",
      },
      person("b"),
      person("c"),
    ];
    const out = parseBatch(
      exportGedcom(p, [spouse("a", "b"), edge("a", "c"), edge("b", "c")]),
      true,
    );
    expect(out.people[0].birth_date_precision).toBe("CIRCA");
    expect(out.relationships).toHaveLength(3);
  });
});
