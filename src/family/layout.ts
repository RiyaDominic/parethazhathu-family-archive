import ELK, { type ElkNode } from "elkjs/lib/elk-api.js";
import workerUrl from "elkjs/lib/elk-worker.min.js?url";

let engine: InstanceType<typeof ELK> | undefined;
export function layoutTree(graph: ElkNode) {
  engine ??= new ELK({ workerUrl, workerFactory: (url) => new Worker(url!) });
  return engine.layout(graph);
}
