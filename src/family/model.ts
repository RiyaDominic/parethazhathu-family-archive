import type { Database } from "../database.generated";
type DirectoryRow = Database["public"]["Views"]["member_directory"]["Row"];
export type Person = Pick<DirectoryRow, "id" | "first_name"> &
  Partial<DirectoryRow> & { deleted_at?: string | null };
export type Relationship = {
  id: string;
  relationship_type: "PARENT_CHILD" | "SPOUSE";
  parent_id: string | null;
  child_id: string | null;
  spouse_a_id: string | null;
  spouse_b_id: string | null;
};
export type Branch = Pick<
  Database["public"]["Tables"]["family_branches"]["Row"],
  "id" | "title_en" | "title_ml" | "color"
> & { root_member_id?: string | null };
export function nameOf(p: Person, ml: boolean) {
  const en = [p.first_name, p.middle_name, p.last_name]
    .filter(Boolean)
    .join(" ");
  return (
    (ml ? p.name_ml || en : en || p.name_ml) ||
    (ml ? "പേര് രേഖപ്പെടുത്തിയിട്ടില്ല" : "Name unrecorded")
  );
}
export function normalized(s: string) {
  return s
    .normalize("NFC")
    .replace(/[\u200c\u200d]/g, "")
    .toLocaleLowerCase()
    .trim();
}
export function dateLabel(
  date: string | null | undefined,
  precision: string | null | undefined,
  ml: boolean,
  year?: number | null,
) {
  if (!precision || precision === "UNKNOWN") return "";
  const y = date?.slice(0, 4) || year?.toString();
  if (!y) return "";
  if (precision === "CIRCA") return (ml ? "ഏകദേശം " : "c. ") + y;
  if (precision === "YEAR" || !date) return y;
  return new Intl.DateTimeFormat(ml ? "ml-IN" : "en-IN", {
    timeZone: "UTC",
    year: "numeric",
    month: "long",
    ...(precision === "EXACT" ? { day: "numeric" as const } : {}),
  }).format(new Date(date + "T00:00:00Z"));
}
export function lineage(
  start: string,
  edges: Relationship[],
  direction: "ancestors" | "descendants",
) {
  const adjacency = new Map<string, string[]>();
  for (const r of edges) {
    if (!r.parent_id || !r.child_id) continue;
    const [a, b] =
      direction === "ancestors"
        ? [r.child_id, r.parent_id]
        : [r.parent_id, r.child_id];
    const list = adjacency.get(a) || [];
    list.push(b);
    adjacency.set(a, list);
  }
  const seen = new Set<string>([start]);
  const queue = [start];
  for (let i = 0; i < queue.length; i++)
    for (const p of adjacency.get(queue[i]) || [])
      if (!seen.has(p)) {
        seen.add(p);
        queue.push(p);
      }
  return seen;
}
export type GraphNode = { id: string; people: Person[]; union: boolean };
export function makeGraph(people: Person[], relationships: Relationship[]) {
  const byId = new Map(people.map((p) => [p.id, p]));
  const nodes: GraphNode[] = people.map((p) => ({
    id: p.id,
    people: [p],
    union: false,
  }));
  const edges: { id: string; source: string; target: string }[] = [];
  const parents = new Map<string, string[]>(),
    couples = new Map<string, string>();
  function connect(source: string, target: string) {
    edges.push({ id: source + "/" + target, source, target });
  }
  for (const r of relationships) {
    if (
      r.relationship_type === "SPOUSE" &&
      r.spouse_a_id &&
      r.spouse_b_id &&
      byId.has(r.spouse_a_id) &&
      byId.has(r.spouse_b_id)
    ) {
      const pair = [r.spouse_a_id, r.spouse_b_id].sort(),
        id = "union-" + r.id;
      couples.set(pair.join("/"), id);
      nodes.push({ id, people: pair.map((i) => byId.get(i)!), union: true });
      pair.forEach((p) => connect(p, id));
    } else if (
      r.parent_id &&
      r.child_id &&
      byId.has(r.parent_id) &&
      byId.has(r.child_id)
    ) {
      const list = parents.get(r.child_id) || [];
      list.push(r.parent_id);
      parents.set(r.child_id, list);
    }
  }
  for (const [child, recorded] of parents) {
    const pair =
      recorded.length === 2 && couples.get([...recorded].sort().join("/"));
    if (pair) connect(pair, child);
    else recorded.forEach((p) => connect(p, child));
  }
  return { nodes, edges };
}

export type Unit = { id: string; people: Person[] };
/**
 * Groups people into family boxes. Everyone joined by a spouse record sits in one box
 * (husband first), so a couple is drawn once and their children hang from the box.
 */
export function makeFamilyUnits(
  people: Person[],
  relationships: Relationship[],
) {
  const byId = new Map(people.map((p) => [p.id, p]));
  const parent = new Map(people.map((p) => [p.id, p.id]));
  const find = (x: string): string => {
    let root = x;
    while (parent.get(root) !== root) root = parent.get(root)!;
    while (parent.get(x) !== root) {
      const next = parent.get(x)!;
      parent.set(x, root);
      x = next;
    }
    return root;
  };
  const parentsOf = new Map<string, string[]>();
  for (const r of relationships) {
    if (
      r.relationship_type === "SPOUSE" &&
      r.spouse_a_id &&
      r.spouse_b_id &&
      byId.has(r.spouse_a_id) &&
      byId.has(r.spouse_b_id)
    )
      parent.set(find(r.spouse_a_id), find(r.spouse_b_id));
    else if (
      r.parent_id &&
      r.child_id &&
      byId.has(r.parent_id) &&
      byId.has(r.child_id)
    ) {
      const list = parentsOf.get(r.child_id) || [];
      list.push(r.parent_id);
      parentsOf.set(r.child_id, list);
    }
  }
  const groups = new Map<string, Person[]>();
  for (const p of people) {
    const key = find(p.id);
    groups.set(key, [...(groups.get(key) || []), p]);
  }
  const rank = (p: Person) =>
    p.gender === "MALE" ? 0 : p.gender === "FEMALE" ? 1 : 2;
  const born = (p: Person) => p.birth_date || "9999";
  const units: Unit[] = [];
  const unitOf = new Map<string, string>();
  for (const group of groups.values()) {
    group.sort((a, b) => rank(a) - rank(b) || born(a).localeCompare(born(b)));
    const anchor = group.find((p) => parentsOf.has(p.id)) || group[0];
    units.push({ id: anchor.id, people: group });
    for (const p of group) unitOf.set(p.id, anchor.id);
  }
  // Elder branches first, so the layout keeps siblings in birth order.
  units.sort(
    (a, b) =>
      Math.min(...a.people.map((p) => +born(p).slice(0, 4))) -
        Math.min(...b.people.map((p) => +born(p).slice(0, 4))) || 0,
  );
  const edges = new Map<
    string,
    { id: string; source: string; target: string }
  >();
  for (const [child, recorded] of parentsOf)
    for (const p of recorded) {
      const source = unitOf.get(p)!,
        target = unitOf.get(child)!;
      if (source !== target)
        edges.set(source + "/" + target, {
          id: source + "/" + target,
          source,
          target,
        });
    }
  return { units, edges: [...edges.values()], unitOf };
}
