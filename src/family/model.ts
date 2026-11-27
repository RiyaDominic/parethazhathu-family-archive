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
