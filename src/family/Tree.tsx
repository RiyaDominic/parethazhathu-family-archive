import { useEffect, useMemo, useRef, useState } from "react";
import {
  Background,
  Controls,
  MiniMap,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { layoutTree } from "./layout";
import { FamilyBox, boxWidth, BOX_HEIGHT, type Member } from "./FamilyBox";
import { useQuery } from "@tanstack/react-query";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { db } from "../db";
import {
  branches,
  edgesFor,
  findPeople,
  members,
  read,
  rpcPeople,
} from "./data";
import {
  dateLabel,
  lineage,
  makeFamilyUnits,
  type Unit,
  nameOf,
  type Person,
  type Branch,
} from "./model";
function roman(n: number): string {
  let result = "";
  for (const [v, s] of [
    [1000, "M"],
    [900, "CM"],
    [500, "D"],
    [400, "CD"],
    [100, "C"],
    [90, "XC"],
    [50, "L"],
    [40, "XL"],
    [10, "X"],
    [9, "IX"],
    [5, "V"],
    [4, "IV"],
    [1, "I"],
  ] as const) {
    while (n >= v) {
      result += s;
      n -= v;
    }
  }
  return result;
}
const nodeTypes = { person: FamilyBox };
export default function Tree({ scope, id }: { scope: string; id: string }) {
  return (
    <ReactFlowProvider>
      <TreeCanvas key={scope + id} scope={scope} id={id} />
    </ReactFlowProvider>
  );
}
function TreeCanvas({ scope, id }: { scope: string; id: string }) {
  const { i18n } = useTranslation(),
    ml = i18n.language.startsWith("ml"),
    t = (e: string, m: string) => (ml ? m : e);
  const [params] = useSearchParams();
  const [selected, setSelected] = useState(scope === "person" ? id : ""),
    [expanded, setExpanded] = useState<string[]>([]),
    [collapsed, setCollapsed] = useState<string[]>([]);
  const [search, setSearch] = useState(""),
    [jump, setJump] = useState(""),
    [horizontal, setHorizontal] = useState(false),
    [outline, setOutline] = useState(() => window.innerWidth < 640);
  const [highlight, setHighlight] = useState(params.get("highlight") || ""),
    [positions, setPositions] = useState(
      new Map<string, { x: number; y: number }>(),
    ),
    [layoutFailed, setLayoutFailed] = useState(false);
  const canvas = useRef<HTMLDivElement>(null),
    flow = useReactFlow();
  const branchQuery = useQuery({
    queryKey: ["family", "branches"],
    queryFn: branches,
  });
  const searchQuery = useQuery({
    queryKey: ["family", "search", search],
    queryFn: () => findPeople(search),
    enabled: search.trim().length > 0,
  });
  const graph = useQuery({
    queryKey: ["family", "tree", scope, id, expanded, jump],
    queryFn: async () => {
      const map = new Map<string, Person>(),
        put = (a: Person[]) => a.forEach((p) => map.set(p.id, p));

      if (scope === "branch") {
        const roots = await read<{ root_member_id: string | null }>(
          db
            .from("family_branches")
            .select("root_member_id")
            .eq("id", id)
            .maybeSingle(),
        );
        const extras = await read(
          db.from("branch_members").select("member_id").eq("branch_id", id),
        );
        const ids = [
          roots?.root_member_id,
          ...(extras || []).map((v: { member_id: string }) => v.member_id),
        ].filter(Boolean) as string[];
        put(await members(ids));
      } else if (scope === "person") {
        put(await rpcPeople("get_ancestors", { member_id: id }));
        put(await members([id]));
      } else put(await rpcPeople("get_tree_roots"));
      const seeds = scope === "person" ? [id] : [...map.keys()];
      for (const p of [...new Set([...seeds, ...expanded])])
        put(await rpcPeople("get_descendants", { member_id: p, depth: 2 }));
      if (jump) {
        put(await rpcPeople("get_ancestors", { member_id: jump }));
        put(await members([jump]));
      }

      let rel = await edgesFor([...map.keys()]);
      const spouses = rel
        .flatMap((r) => [r.spouse_a_id, r.spouse_b_id])
        .filter((v): v is string => !!v && !map.has(v));
      if (scope === "branch") {
        const other = [...new Set(spouses)];
        for (let i = 0; i < other.length; i += 100)
          put(
            ((await read(
              db
                .rpc("get_branch_tree", { branch_id: id })
                .in("id", other.slice(i, i + 100)),
            )) || []) as Person[],
          );
      } else put(await members(spouses));
      if (spouses.length) rel = await edgesFor([...map.keys()]);
      const labels = new Map<string, Branch[]>();
      const loaded = [...map.keys()];
      for (let i = 0; i < loaded.length; i += 200) {
        const rows = await read(
          db.rpc("get_tree_branch_labels", {
            visible_ids: loaded.slice(i, i + 200),
          }),
        );
        for (const r of rows || [])
          labels.set(r.member_id, [...(labels.get(r.member_id) || []), r]);
      }
      return { people: [...map.values()], relations: rel, labels };
    },
  });
  const generations = useQuery({
    queryKey: ["family", "generations"],
    queryFn: async () => {
      const result = new Map<string, number>();
      for (let page = 0; ; page++) {
        const a = await read(
          db
            .rpc("get_member_generation_map")
            .order("member_id")
            .range(page * 500, page * 500 + 499),
        );
        for (const r of a || []) result.set(r.member_id, r.generation);
        if (!a || a.length < 500) break;
      }
      return result;
    },
  });
  const selectedPerson = graph.data?.people.find((p) => p.id === selected);
  const model = useMemo(() => {
    const data = graph.data;
    if (!data)
      return {
        nodes: [] as Unit[],
        edges: [] as { id: string; source: string; target: string }[],
        unitOf: new Map<string, string>(),
      };
    const hidden = new Set<string>();
    for (const node of collapsed) {
      const ds = lineage(node, data.relations, "descendants");
      ds.delete(node);
      ds.forEach((i) => hidden.add(i));
    }
    const built = makeFamilyUnits(
      data.people.filter((p) => !hidden.has(p.id)),
      data.relations,
    );
    return { nodes: built.units, edges: built.edges, unitOf: built.unitOf };
  }, [graph.data, collapsed]);
  useEffect(() => {
    let live = true;
    const children = model.nodes.map((n) => ({
      id: n.id,
      width: boxWidth(n.people.length),
      height: BOX_HEIGHT,
    }));
    setLayoutFailed(false);
    if (outline || !children.length) return;
    layoutTree({
      id: "archive",
      layoutOptions: {
        "elk.algorithm": "layered",
        "elk.direction": horizontal ? "RIGHT" : "DOWN",
        "elk.spacing.nodeNode": "40",
        "elk.layered.spacing.nodeNodeBetweenLayers": "64",
        "elk.layered.considerModelOrder.strategy": "NODES_AND_EDGES",
        "elk.layered.nodePlacement.bk.fixedAlignment": "BALANCED",
      },
      children,
      edges: model.edges.map((e) => ({
        id: e.id,
        sources: [e.source],
        targets: [e.target],
      })),
    })
      .then((g) => {
        if (!live) return;
        setPositions(
          new Map(g.children?.map((n) => [n.id, { x: n.x || 0, y: n.y || 0 }])),
        );
      })
      .catch(() => {
        if (live) setLayoutFailed(true);
      });
    return () => {
      live = false;
    };
  }, [model, horizontal, outline]);
  const layout = useMemo(() => {
    const data = graph.data,
      rels = data?.relations || [],
      byId = new Map((data?.people || []).map((p) => [p.id, p]));
    const bright =
      selected && (highlight === "ancestors" || highlight === "descendants")
        ? lineage(selected, rels, highlight)
        : null;
    const b = branchQuery.data?.find((v) => v.id === id);
    const some = (ids: (string | null)[]) =>
      ids
        .map((i) => (i ? byId.get(i) : undefined))
        .filter((p): p is Person => !!p);
    const names = (list: Person[]) =>
      list.map((q) => nameOf(q, ml)).join(" & ");
    const member = (p: Person, spouses: Person[]): Member => {
      const parentRows = rels.filter(
          (r) => r.relationship_type === "PARENT_CHILD" && r.child_id === p.id,
        ),
        childIds = rels
          .filter(
            (r) =>
              r.relationship_type === "PARENT_CHILD" && r.parent_id === p.id,
          )
          .map((r) => r.child_id),
        parents = some(parentRows.map((r) => r.parent_id)),
        kids = some(childIds),
        gen = generations.data?.get(p.id),
        tags = data?.labels.get(p.id) || [],
        male = p.gender === "MALE",
        female = p.gender === "FEMALE";
      const childRole = parentRows.length
          ? male
            ? t("Son", "മകൻ")
            : female
              ? t("Daughter", "മകൾ")
              : t("Child", "കുട്ടി")
          : "",
        spouseRole = spouses.length
          ? male
            ? t("Husband", "ഭർത്താവ്")
            : female
              ? t("Wife", "ഭാര്യ")
              : t("Spouse", "പങ്കാളി")
          : "";
      const born = dateLabel(p.birth_date, p.birth_date_precision, ml),
        died = dateLabel(p.death_date, p.death_date_precision, ml);
      const facts: [string, string][] = [];
      const add = (label: string, value?: string | null) =>
        value && facts.push([label, value]);
      add(t("Baptismal name", "മാമ്മോദീസാപ്പേര്"), p.baptismal_name);
      add(t("House name", "വീട്ടുപേര്"), p.house_name);
      add(t("Parish", "ഇടവക"), p.parish);
      add(
        t("Occupation", "തൊഴിൽ"),
        ml
          ? p.occupation_ml || p.occupation_en
          : p.occupation_en || p.occupation_ml,
      );
      add(t("Born", "ജനനം"), born);
      add(t("Passed away", "മരണം"), died);
      add(t("Parents", "മാതാപിതാക്കൾ"), names(parents));
      add(t("Spouse", "പങ്കാളി"), names(spouses));
      add(
        t("Children", "മക്കൾ"),
        childIds.length
          ? (kids.length ? names(kids.slice(0, 4)) : "") +
              (childIds.length > Math.min(kids.length, 4)
                ? (kids.length ? " +" : "") +
                  (childIds.length - Math.min(kids.length, 4))
                : "")
          : "",
      );
      add(t("Generation", "തലമുറ"), gen ? roman(gen) : "");
      add(
        t("Branch", "ശാഖ"),
        tags
          .map((x) =>
            ml ? x.title_ml || x.title_en : x.title_en || x.title_ml,
          )
          .join(" / "),
      );
      return {
        id: p.id,
        name: nameOf(p, ml),
        alt:
          (ml
            ? [p.first_name, p.last_name].filter(Boolean).join(" ")
            : p.name_ml) || "",
        years: [born, p.status === "DECEASED" ? died : ""]
          .filter(Boolean)
          .join(" – "),
        role: [childRole, spouseRole].filter(Boolean).join(" · "),
        photoId: p.profile_photo_id,
        deceased: p.status === "DECEASED",
        facts,
      };
    };
    return {
      nodes: model.nodes.map((n) => {
        const tags = data?.labels.get(n.people[0].id) || [];
        return {
          id: n.id,
          type: "person",
          position: positions.get(n.id) || { x: 0, y: 0 },
          selected: n.people.some((q) => q.id === selected),
          ariaLabel: n.people.map((q) => nameOf(q, ml)).join(" + "),
          data: {
            horizontal,
            muted: !!bright && !n.people.some((v) => bright.has(v.id)),
            color: b?.color || tags[0]?.color || "#b79a62",
            selectedId: selected,
            ml,
            married: t("Married", "വിവാഹിതർ"),
            profile: t("Open profile", "പ്രൊഫൈൽ തുറക്കുക"),
            memory: t("In loving memory", "സ്നേഹസ്മരണയിൽ"),
            onPick: setSelected,
            members: n.people.map((p) =>
              member(
                p,
                n.people.filter((q) => q.id !== p.id),
              ),
            ),
          },
        };
      }),
      edges: model.edges.map((e) => ({
        ...e,
        type: "smoothstep",
        style: { stroke: "#b9ad8a", strokeWidth: 1.8 },
      })),
    };
  }, [
    model,
    horizontal,
    graph.data,
    highlight,
    selected,
    ml,
    generations.data,
    branchQuery.data,
    id,
    positions,
  ]);
  useEffect(() => {
    if (outline || !positions.size) return;
    const timer = setTimeout(() => {
      if (jump) {
        const n = positions.get(model.unitOf.get(jump) ?? jump);
        if (n) {
          void flow.setCenter(n.x + 120, n.y + 46, {
            zoom: 1,
            duration: window.matchMedia("(prefers-reduced-motion: reduce)")
              .matches
              ? 0
              : 250,
          });
          return;
        }
      }
      void flow.fitView({ padding: 0.16 });
    }, 60);
    return () => clearTimeout(timer);
  }, [positions, jump, outline, flow, model]);
  const all = graph.data?.relations || [],
    hasChildren = all.some((r) => r.parent_id === selected);
  const branchName = (b: Branch) =>
    ml ? b.title_ml || b.title_en : b.title_en;
  return (
    <section className="family-view">
      <h1>{t("Family tree", "കുടുംബവൃക്ഷം")}</h1>
      <div className="family-toolbar">
        <label>
          {t("Find a person", "അംഗത്തെ തിരയുക")}
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </label>
        <label>
          {t("View", "കാഴ്ച")}
          <select
            value={outline ? "list" : "tree"}
            onChange={(e) => setOutline(e.target.value === "list")}
          >
            <option value="tree">{t("Interactive tree", "കുടുംബവൃക്ഷം")}</option>
            <option value="list">{t("Accessible outline", "പട്ടിക")}</option>
          </select>
        </label>
        <button onClick={() => setHorizontal((v) => !v)}>
          {horizontal
            ? t("Vertical layout", "ലംബ കാഴ്ച")
            : t("Horizontal layout", "തിരശ്ചീന കാഴ്ച")}
        </button>
      </div>
      {search.trim() && (
        <div className="family-results">
          {searchQuery.isError
            ? t("Search unavailable", "തിരയാൻ കഴിഞ്ഞില്ല")
            : searchQuery.isLoading
              ? t("Searching…", "തിരയുന്നു…")
              : searchQuery.data?.length
                ? searchQuery.data.map((p) => (
                    <Link
                      key={p.id}
                      to={"/tree/person/" + p.id}
                      onClick={(e) => {
                        if (scope === "all") {
                          e.preventDefault();
                          setJump(p.id);
                          setSelected(p.id);
                          setCollapsed([]);
                          setSearch("");
                        }
                      }}
                    >
                      {nameOf(p, ml)}
                    </Link>
                  ))
                : t("No matching members", "അംഗങ്ങളെ കണ്ടെത്തിയില്ല")}
        </div>
      )}
      <nav className="family-tags">
        <Link to="/tree">{t("Complete tree", "മുഴുവൻ കുടുംബവൃക്ഷം")}</Link>
        {branchQuery.data?.map((b) => (
          <Link
            key={b.id}
            style={{ borderColor: b.color || undefined }}
            to={"/tree/branch/" + b.id}
          >
            {branchName(b)}
          </Link>
        ))}
      </nav>
      {graph.isError || (layoutFailed && !outline) ? (
        <p role="alert">
          {t("Unable to load the tree.", "കുടുംബവൃക്ഷം തുറക്കാനായില്ല.")}{" "}
          <button onClick={() => void graph.refetch()}>
            {t("Retry", "വീണ്ടും ശ്രമിക്കുക")}
          </button>
        </p>
      ) : graph.isPending ? (
        <p role="status">
          {t("Loading family connections…", "ബന്ധങ്ങൾ ലഭ്യമാക്കുന്നു…")}
        </p>
      ) : !model.nodes.length ? (
        <p>
          {t(
            "No root ancestors have been recorded for this view.",
            "ഈ കാഴ്ചയിൽ പൂർവികരെ രേഖപ്പെടുത്തിയിട്ടില്ല.",
          )}
        </p>
      ) : outline ? (
        <ul className="family-outline">
          {model.nodes
            .flatMap((n) => n.people)
            .map((p) => (
              <li key={p.id}>
                <button
                  aria-pressed={selected === p.id}
                  onClick={() => setSelected(p.id)}
                >
                  {nameOf(p, ml)}
                </button>
                {all
                  .filter((r) => r.child_id === p.id)
                  .map((r) =>
                    graph.data?.people.find((q) => q.id === r.parent_id),
                  )
                  .filter((q): q is Person => !!q)
                  .map((q) => (
                    <span key={q.id}>
                      {t("Parent", "രക്ഷിതാവ്")} · {nameOf(q, ml)}
                    </span>
                  ))}
              </li>
            ))}
        </ul>
      ) : (
        <div
          ref={canvas}
          className="tree-canvas"
          onKeyDown={(e) => {
            const target =
              e.target instanceof HTMLElement
                ? e.target.closest<HTMLElement>(".react-flow__node")
                : null;
            if (!target) return;
            const nodeId = target.dataset.id;
            if (!nodeId) return;
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              if (e.target instanceof HTMLButtonElement) return;
              const first = layout.nodes.find((n) => n.id === nodeId)?.data
                .members[0];
              if (first) setSelected(first.id);
              return;
            }
            const order = layout.nodes,
              index = order.findIndex((n) => n.id === nodeId);
            if (
              index < 0 ||
              !["ArrowLeft", "ArrowRight", "ArrowDown", "ArrowUp"].includes(
                e.key,
              )
            )
              return;
            const next =
              order[
                index + (["ArrowLeft", "ArrowUp"].includes(e.key) ? -1 : 1)
              ];
            if (!next) return;
            e.preventDefault();
            e.stopPropagation();
            setSelected(next.data.members[0].id);
            const el = canvas.current?.querySelector<HTMLElement>(
              '[data-id="' + CSS.escape(next.id) + '"]',
            );
            el?.focus();
          }}
        >
          <ReactFlow
            nodes={layout.nodes}
            edges={layout.edges}
            nodeTypes={nodeTypes}
            onlyRenderVisibleElements
            nodesConnectable={false}
            nodesDraggable={false}
            fitView
          >
            <Background />
            <MiniMap pannable zoomable />
            <Controls showInteractive={false} />
          </ReactFlow>
          <button
            className="fullscreen"
            onClick={() => {
              if (document.fullscreenElement) void document.exitFullscreen();
              else
                void canvas.current
                  ?.requestFullscreen()
                  .catch(() => setOutline(true));
            }}
          >
            {t("Fullscreen", "പൂർണ്ണ സ്ക്രീൻ")}
          </button>
        </div>
      )}
      {selectedPerson && (
        <aside className="family-preview">
          <h2>{nameOf(selectedPerson, ml)}</h2>
          <div className="family-actions">
            <Link to={"/members/" + selected}>
              {t("Open profile", "പ്രൊഫൈൽ തുറക്കുക")}
            </Link>
            {hasChildren && (
              <>
                <button
                  onClick={() => {
                    setExpanded((v) => [...new Set([...v, selected])]);
                    setCollapsed((v) => v.filter((x) => x !== selected));
                  }}
                >
                  {t("Expand descendants", "പിൻതലമുറ കാണുക")}
                </button>
                <button
                  onClick={() =>
                    setCollapsed((v) => [...new Set([...v, selected])])
                  }
                >
                  {t("Collapse descendants", "പിൻതലമുറ മറയ്ക്കുക")}
                </button>
              </>
            )}
            <select
              aria-label={t("Highlight relatives", "ബന്ധുക്കളെ തെളിയിക്കുക")}
              value={highlight}
              onChange={(e) => setHighlight(e.target.value)}
            >
              <option value="">{t("All connections", "എല്ലാ ബന്ധങ്ങളും")}</option>
              <option value="ancestors">
                {t("Highlight ancestors", "പൂർവികരെ തെളിയിക്കുക")}
              </option>
              <option value="descendants">
                {t("Highlight descendants", "പിൻതലമുറയെ തെളിയിക്കുക")}
              </option>
            </select>
          </div>
        </aside>
      )}
    </section>
  );
}
