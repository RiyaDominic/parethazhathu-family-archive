import { db } from "../db";
import type { Person, Relationship, Branch } from "./model";
type Reply<T> = { data: T | null; error: unknown };
export async function read<T>(q: PromiseLike<Reply<T>>) {
  const { data, error } = await q;
  if (error) throw error;
  return data;
}
export async function members(ids: string[]) {
  const unique = [...new Set(ids)],
    result: Person[] = [];
  for (let i = 0; i < unique.length; i += 100) {
    const chunk = await read(
      db
        .from("member_directory")
        .select("*")
        .in("id", unique.slice(i, i + 100)),
    );
    result.push(...(chunk || []));
  }
  return result;
}
export async function edgesFor(ids: string[]) {
  const result = new Map<string, Relationship>(),
    unique = [...new Set(ids)];
  for (let i = 0; i < unique.length; i += 60) {
    const idsPart = unique.slice(i, i + 60).join(",");
    const condition = ["parent_id", "child_id", "spouse_a_id", "spouse_b_id"]
      .map((k) => k + ".in.(" + idsPart + ")")
      .join(",");
    for (let page = 0; ; page++) {
      const chunk = await read(
        db
          .from("relationships")
          .select(
            "id,relationship_type,parent_id,child_id,spouse_a_id,spouse_b_id",
          )
          .or(condition)
          .order("id")
          .range(page * 400, page * 400 + 399),
      );
      for (const e of (chunk || []) as Relationship[]) result.set(e.id, e);
      if (!chunk || chunk.length < 400) break;
    }
  }
  return [...result.values()];
}
export async function branches() {
  return ((await read(
    db
      .from("family_branches")
      .select("id,title_en,title_ml,color,root_member_id")
      .order("title_en"),
  )) || []) satisfies Branch[];
}
export async function rpcPeople(
  ...request:
    | ["get_tree_roots"]
    | ["get_ancestors", { member_id: string }]
    | ["get_descendants", { member_id: string; depth: number }]
) {
  const result: Person[] = [];
  for (let i = 0; ; i++) {
    const query =
      request[0] === "get_tree_roots"
        ? db.rpc("get_tree_roots")
        : request[0] === "get_ancestors"
          ? db.rpc("get_ancestors", request[1])
          : db.rpc("get_descendants", request[1]);
    const chunk = await read(query.order("id").range(i * 400, i * 400 + 399));
    result.push(...(chunk || []));
    if (!chunk || chunk.length < 400) break;
  }
  return result;
}
export async function findPeople(search: string, limit = 20) {
  return ((await read(
    db.rpc("search_family_directory", {
      query_text: search,
      sort_desc: false,
      page_offset: 0,
      page_size: limit,
    }),
  )) || []) satisfies Person[];
}
