import { ReactFlow, Background } from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { layoutTree } from "../family/layout";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { edgesFor, rpcPeople } from "../family/data";
import { makeGraph, nameOf, type Person } from "../family/model";

export default function TreePreview() {
  const { i18n, t: tr } = useTranslation(),
    ml = i18n.language.startsWith("ml");
  const graph = useQuery({
    queryKey: ["archive", "tree-preview", ml],
    queryFn: async () => {
      const roots = await rpcPeople("get_tree_roots"),
        byId = new Map<string, Person>(roots.map((p) => [p.id, p]));
      for (const root of roots) {
        const descendants = await rpcPeople("get_descendants", {
          member_id: root.id,
          depth: 1,
        });
        for (const child of descendants) byId.set(child.id, child);
      }
      const relationships = await edgesFor([...byId.keys()]),
        tree = makeGraph([...byId.values()], relationships);
      if (!tree.nodes.length) return { nodes: [], edges: [], roots };
      const result = await layoutTree({
        id: "roots",
        layoutOptions: { "elk.algorithm": "layered", "elk.direction": "DOWN" },
        children: tree.nodes.map((n) => ({ id: n.id, width: 160, height: 50 })),
        edges: tree.edges.map((e) => ({
          id: e.id,
          sources: [e.source],
          targets: [e.target],
        })),
      });
      const positions = new Map(
        result.children?.map((n) => [n.id, { x: n.x || 0, y: n.y || 0 }]),
      );
      return {
        nodes: tree.nodes.map((n) => ({
          id: n.id,
          data: { label: n.people.map((p) => nameOf(p, ml)).join(" · ") },
          position: positions.get(n.id) || { x: 0, y: 0 },
        })),
        edges: tree.edges,
        roots,
      };
    },
  });
  return (
    <section className="archiveSection">
      <h2>{tr("content.earliestGenerations")}</h2>
      {graph.isError ? (
        <button onClick={() => graph.refetch()}>
          {tr("content.retryPreview")}
        </button>
      ) : graph.isPending ? (
        <p role="status">{tr("content.loading")}</p>
      ) : graph.data.nodes.length > 0 ? (
        <div className="archivePreview" aria-hidden="true">
          <ReactFlow
            nodes={graph.data.nodes}
            edges={graph.data.edges}
            fitView
            nodesDraggable={false}
            nodesConnectable={false}
            elementsSelectable={false}
            nodesFocusable={false}
            edgesFocusable={false}
            zoomOnScroll={false}
            zoomOnPinch={false}
            zoomOnDoubleClick={false}
            panOnDrag={false}
          >
            <Background />
          </ReactFlow>
        </div>
      ) : (
        <p>{tr("content.noRootAncestorsHaveBeenRecorded")}</p>
      )}
      <Link to="/tree">{tr("content.viewCompleteFamilyTree")}</Link>
    </section>
  );
}
