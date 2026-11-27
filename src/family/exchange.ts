import { type Person, type Relationship } from "./model";
export type ImportPerson = {
  ref: string;
  first_name: string;
  last_name: string;
  name_ml: string;
  birth_date: string | null;
  birth_date_precision: string;
  death_date: string | null;
  death_date_precision: string;
  status: string;
  gender: string;
  is_root_ancestor: boolean;
};
export type ImportEdge = {
  a: string;
  b: string;
  type: "SPOUSE" | "PARENT_CHILD";
};
export type Batch = {
  people: ImportPerson[];
  relationships: ImportEdge[];
  warnings: string[];
};
const blank = (ref: string): ImportPerson => ({
  ref,
  first_name: "",
  last_name: "",
  name_ml: "",
  birth_date: null,
  birth_date_precision: "UNKNOWN",
  death_date: null,
  death_date_precision: "UNKNOWN",
  status: "HISTORICAL",
  gender: "UNKNOWN",
  is_root_ancestor: false,
});
const months = "JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split(" ");
export function csvRows(input: string) {
  const rows: string[][] = [];
  let row: string[] = [],
    value = "",
    quoted = false,
    closed = false;
  for (let i = 0; i < input.length; i++) {
    const c = input[i];
    if (quoted) {
      if (c === '"') {
        if (input[i + 1] === '"') {
          value += '"';
          i++;
        } else {
          quoted = false;
          closed = true;
        }
      } else value += c;
      continue;
    }
    if (closed && ![",", "\r", "\n"].includes(c)) throw Error("CSV");
    if (c === '"') {
      if (value) throw Error("CSV");
      quoted = true;
    } else if (c === ",") {
      row.push(value);
      value = "";
      closed = false;
    } else if (c === "\r" || c === "\n") {
      if (c === "\r" && input[i + 1] === "\n") i++;
      row.push(value);
      if (row.some(Boolean)) rows.push(row);
      row = [];
      value = "";
      closed = false;
    } else value += c;
  }
  if (quoted) throw Error("CSV");
  row.push(value);
  if (row.some(Boolean)) rows.push(row);
  return rows;
}
export function parseBatch(text: string, ged: boolean): Batch {
  const batch: Batch = { people: [], relationships: [], warnings: [] };
  text = text.replace(/^\uFEFF/, "");
  if (!ged) {
    const [keys, ...rows] = csvRows(text);
    if (
      !keys ||
      !keys.some((k) => ["first_name", "last_name", "name_ml"].includes(k))
    )
      throw Error("Header");
    for (const [i, row] of rows.entries()) {
      if (row.length !== keys.length) throw Error("Columns");
      const values = Object.fromEntries(keys.map((k, n) => [k, row[n].trim()]));
      const p = blank(String(i + 1));
      for (const k of ["first_name", "last_name", "name_ml"] as const)
        p[k] = values[k] || "";
      if (
        values.status &&
        !["LIVING", "HISTORICAL", "DECEASED"].includes(values.status)
      )
        throw Error("Status");
      p.status = values.status || "HISTORICAL";
      if (values.gender) {
        if (!["MALE", "FEMALE", "OTHER", "UNKNOWN"].includes(values.gender))
          throw Error("Gender");
        p.gender = values.gender;
      }
      for (const k of ["birth", "death"] as const) {
        const value = values[k + "_date"];
        if (!value) continue;
        const yearOnly = /^\d{4}$/.test(value);
        const monthOnly = /^\d{4}-\d{2}$/.test(value);
        const precision =
          values[k + "_date_precision"] ||
          (yearOnly ? "YEAR" : monthOnly ? "MONTH" : "EXACT");
        if (
          (yearOnly && !["YEAR", "CIRCA"].includes(precision)) ||
          (monthOnly && precision === "EXACT")
        )
          throw Error("Precision exceeds the source date");
        const iso = yearOnly
          ? value + "-01-01"
          : monthOnly
            ? value + "-01"
            : value;
        if (
          !["EXACT", "MONTH", "YEAR", "CIRCA"].includes(precision) ||
          !validDate(iso)
        )
          throw Error("Date");
        p[`${k}_date`] = iso;
        p[`${k}_date_precision`] = precision;
      }
      if (p.status === "LIVING" && p.death_date) throw Error("Status");
      batch.people.push(p);
    }
    const known = [
      "first_name",
      "last_name",
      "name_ml",
      "status",
      "gender",
      "birth_date",
      "birth_date_precision",
      "death_date",
      "death_date_precision",
    ];
    batch.warnings = keys.filter((k) => !known.includes(k));
  } else {
    let person: ImportPerson | undefined,
      parents: string[] = [],
      children: string[] = [],
      family = false,
      unionEvidence = false,
      activeDate: "birth" | "death" | null = null;
    const warnings = new Set<string>();
    function finishFamily() {
      if (!family) return;
      if (parents.length === 2 && unionEvidence)
        batch.relationships.push({
          a: parents[0],
          b: parents[1],
          type: "SPOUSE",
        });
      for (const a of parents)
        for (const b of children)
          batch.relationships.push({ a, b, type: "PARENT_CHILD" });
    }
    for (const line of text.split(/\r?\n/).filter(Boolean)) {
      const m = line
        .trim()
        .match(/^(\d+)\s+(?:(@[^@]+@)\s+)?([\w_]+)(?:\s+(.*))?$/);
      if (!m) throw Error("GEDCOM");
      const [, level, ref, tag, value = ""] = m;
      if (level === "0") {
        finishFamily();
        family = tag === "FAM";
        unionEvidence = false;
        parents = [];
        children = [];
        person = tag === "INDI" ? blank(ref) : undefined;
        activeDate = null;
        if (person) batch.people.push(person);
        continue;
      }
      if (person) {
        if (level === "1") {
          activeDate = null;
          if (tag === "NAME") {
            const [given, familyName] = value.split("/");
            person.first_name = given.trim();
            person.last_name = familyName?.trim() || "";
          } else if (tag === "BIRT" || tag === "DEAT") {
            activeDate = tag === "BIRT" ? "birth" : "death";
            if (tag === "DEAT") person.status = "DECEASED";
          } else if (tag === "SEX")
            person.gender =
              value === "M" ? "MALE" : value === "F" ? "FEMALE" : "UNKNOWN";
          else if (tag === "_NAME_ML") person.name_ml = value;
          else if (
            tag === "_STATUS" &&
            ["LIVING", "HISTORICAL", "DECEASED"].includes(value)
          )
            person.status = value;
          else if (!["FAMS", "FAMC"].includes(tag)) warnings.add(tag);
        } else if (level === "2" && tag === "DATE" && activeDate) {
          const dm = value.match(
            /^(?:(ABT) )?(?:(\d{1,2}) )?(?:([A-Z]{3}) )?(\d{4})$/,
          );
          if (!dm) {
            warnings.add("DATE " + value);
            continue;
          }
          const [, approx, day, month, year] = dm;
          if (day && !month) throw Error("Day without month");
          const mi = month ? months.indexOf(month) + 1 : 1;
          const iso =
            year +
            "-" +
            String(mi).padStart(2, "0") +
            "-" +
            (day || "1").padStart(2, "0");
          if (!validDate(iso)) throw Error("Date");
          person[(activeDate + "_date") as "birth_date" | "death_date"] = iso;
          person[
            (activeDate + "_date_precision") as
              "birth_date_precision" | "death_date_precision"
          ] = approx ? "CIRCA" : day ? "EXACT" : month ? "MONTH" : "YEAR";
        } else warnings.add(tag);
      } else if (family && level === "1") {
        if (["HUSB", "WIFE", "_PARTNER", "_PARENT"].includes(tag))
          parents.push(value);
        else if (tag === "MARR" || tag === "_UNION") unionEvidence = true;
        else if (tag === "CHIL") children.push(value);
        else warnings.add(tag);
      }
    }
    finishFamily();
    batch.warnings = [...warnings];
  }
  if (!batch.people.length || batch.people.length > 2000) throw Error("Size");
  const refs = new Set(batch.people.map((p) => p.ref));
  if (
    refs.size !== batch.people.length ||
    batch.relationships.some(
      (e) => !refs.has(e.a) || !refs.has(e.b) || e.a === e.b,
    )
  )
    throw Error("References");
  return batch;
}
function validDate(s: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + "T00:00:00Z");
  return !Number.isNaN(+d) && d.toISOString().slice(0, 10) === s;
}
function gedDate(d: string, p: string) {
  const [year, month, day] = d.split("-");
  return p === "CIRCA"
    ? "ABT " + year
    : p === "YEAR"
      ? year
      : [p === "EXACT" ? Number(day) : null, months[Number(month) - 1], year]
          .filter(Boolean)
          .join(" ");
}
export function exportGedcom(people: Person[], edges: Relationship[]) {
  const lines = [
      "0 HEAD",
      "1 SOUR Parethazhathu",
      "1 GEDC",
      "2 VERS 5.5.1",
      "2 FORM LINEAGE-LINKED",
      "1 CHAR UTF-8",
    ],
    id = new Map(people.map((p, i) => [p.id, "@I" + (i + 1) + "@"]));
  const clean = (s: string | null | undefined) =>
    (s || "").replace(/[\r\n/]/g, " ").replace(/@/g, "@@");
  const families = new Map<
    string,
    { adults: string[]; children: Set<string>; spouse: boolean }
  >();
  const parents = new Map<string, string[]>();
  for (const e of edges) {
    if (
      e.parent_id &&
      e.child_id &&
      id.has(e.parent_id) &&
      id.has(e.child_id)
    ) {
      const list = parents.get(e.child_id) || [];
      list.push(e.parent_id);
      parents.set(e.child_id, list);
    }
    if (
      e.spouse_a_id &&
      e.spouse_b_id &&
      id.has(e.spouse_a_id) &&
      id.has(e.spouse_b_id)
    ) {
      const adults = [e.spouse_a_id, e.spouse_b_id].sort();
      families.set(adults.join("|"), {
        adults,
        children: new Set(),
        spouse: true,
      });
    }
  }
  for (const [child, adults] of parents) {
    adults.sort();
    const union = families.get(adults.join("|"));
    if (union) union.children.add(child);
    else
      for (const a of adults) {
        const key = "single|" + a;
        const f = families.get(key) || {
          adults: [a],
          children: new Set<string>(),
          spouse: false,
        };
        f.children.add(child);
        families.set(key, f);
      }
  }
  const peopleById = new Map(people.map((p) => [p.id, p]));
  const links = new Map<string, string[]>(),
    records: string[] = [];
  let n = 0;
  for (const f of families.values()) {
    const ref = "@F" + ++n + "@";
    records.push("0 " + ref + " FAM");
    if (f.spouse) records.push("1 _UNION Y");
    for (const a of f.adults) {
      const gender = peopleById.get(a)?.gender;
      const sameRole =
        f.adults.filter((i) => peopleById.get(i)?.gender === gender).length > 1;
      const role =
        !sameRole && gender === "MALE"
          ? "HUSB"
          : !sameRole && gender === "FEMALE"
            ? "WIFE"
            : "_PARTNER";
      records.push("1 " + role + " " + id.get(a));
      links.set(a, [...(links.get(a) || []), "1 FAMS " + ref]);
    }
    for (const c of f.children) {
      records.push("1 CHIL " + id.get(c));
      links.set(c, [...(links.get(c) || []), "1 FAMC " + ref]);
    }
  }
  for (const p of people) {
    lines.push(
      "0 " + id.get(p.id) + " INDI",
      "1 NAME " +
        clean([p.first_name, p.middle_name].filter(Boolean).join(" ")) +
        " /" +
        clean(p.last_name) +
        "/",
    );
    if (p.gender === "MALE" || p.gender === "FEMALE")
      lines.push("1 SEX " + (p.gender === "MALE" ? "M" : "F"));
    if (p.name_ml) lines.push("1 _NAME_ML " + clean(p.name_ml));
    if (p.status) lines.push("1 _STATUS " + p.status);
    for (const k of ["birth", "death"] as const) {
      const dt = p[`${k}_date`],
        precision = p[`${k}_date_precision`];
      if (dt && precision && precision !== "UNKNOWN")
        lines.push(
          "1 " + (k === "birth" ? "BIRT" : "DEAT"),
          "2 DATE " + gedDate(dt, precision),
        );
    }
    lines.push(...(links.get(p.id) || []));
  }
  return [...lines, ...records, "0 TRLR", ""].join("\r\n");
}
