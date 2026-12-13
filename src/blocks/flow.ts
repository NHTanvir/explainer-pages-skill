import { oneOf, parseAttrs, SpecError } from "../attrs.ts";
import { escapeHtml } from "../escape.ts";
import { round, svgText, textWidth, wrap } from "../text.ts";
import { contentLines, parseArrowLine } from "./arrows.ts";

const SHAPES = ["box", "pill", "db", "decision"] as const;
const TONES = ["plain", "info", "good", "warn", "bad"] as const;
type Shape = (typeof SHAPES)[number];
type Tone = (typeof TONES)[number];
export type Direction = "LR" | "TB";

export interface FlowNode { name: string; shape: Shape; tone: Tone; lines: string[]; x: number; y: number; w: number; h: number }
export interface FlowEdge { from: number; to: number; label: string; dashed: boolean }
export interface Flow { nodes: FlowNode[]; edges: FlowEdge[] }

const MAX_NODES = 150;
const MAX_EDGES = 300;

export function parseFlow(body: string): Flow {
  const nodes: FlowNode[] = [];
  const edges: FlowEdge[] = [];
  const index = new Map<string, number>();
  for (const line of contentLines(body)) {
    const { parts, dashed, label } = parseArrowLine(line);
    const ids = parts.map(({ name, options }) => {
      let id = index.get(name);
      if (id === undefined) {
        id = nodes.push({ name, shape: "box", tone: "plain", lines: [], x: 0, y: 0, w: 0, h: 0 }) - 1;
        index.set(name, id);
      }
      const node = nodes[id]!;
      const attrs = parseAttrs(options, ["shape", "tone"]);
      node.shape = oneOf("shape", attrs.shape, SHAPES, node.shape);
      node.tone = oneOf("tone", attrs.tone, TONES, node.tone);
      return id;
    });
    if (label && ids.length === 1) throw new SpecError(`"${line}" has a label but no arrow: write A -> B: label`);
    // In a chain the label belongs to the last arrow.
    for (let i = 1; i < ids.length; i++)
      edges.push({ from: ids[i - 1]!, to: ids[i]!, dashed: dashed[i - 1]!, label: i === ids.length - 1 ? label : "" });
  }
  if (nodes.length === 0) throw new SpecError("the flow is empty: write lines like A -> B: label");
  if (nodes.length > MAX_NODES || edges.length > MAX_EDGES)
    throw new SpecError(`the flow is too big to read (${nodes.length} nodes, ${edges.length} arrows): split it, the limit is ${MAX_NODES} and ${MAX_EDGES}`);
  for (const node of nodes) {
    node.lines = wrap(node.name, 24);
    node.w = Math.max(72, Math.max(...node.lines.map((line) => textWidth(line))) + (node.shape === "decision" ? 60 : 32));
    node.h = node.lines.length * 19 + (node.shape === "db" ? 34 : 24);
  }
  return { nodes, edges };
}

/** Which edges point backwards in a depth-first walk. Turning them around leaves no cycle. */
function backEdges(count: number, edges: FlowEdge[]): Set<number> {
  const out: number[][] = Array.from({ length: count }, () => []);
  edges.forEach((edge, i) => out[edge.from]!.push(i));
  const state = new Uint8Array(count); // 0 new, 1 on the current path, 2 finished
  const next = new Uint32Array(count);
  const back = new Set<number>();
  for (let root = 0; root < count; root++) {
    if (state[root]) continue;
    const stack = [root];
    state[root] = 1;
    while (stack.length > 0) {
      const node = stack.at(-1)!;
      const edge = out[node]![next[node]!++];
      if (edge === undefined) {
        state[node] = 2;
        stack.pop();
        continue;
      }
      const to = edges[edge]!.to;
      if (state[to] === 1) back.add(edge);
      else if (state[to] === 0) {
        state[to] = 1;
        stack.push(to);
      }
    }
  }
  return back;
}

/** Longest path from a source, for a graph without cycles. */
function ranks(count: number, links: [number, number][]): number[] {
  const rank = new Array<number>(count).fill(0);
  const open = new Array<number>(count).fill(0);
  const out: number[][] = Array.from({ length: count }, () => []);
  for (const [a, b] of links) {
    out[a]!.push(b);
    open[b]!++;
  }
  const queue = open.flatMap((n, i) => (n === 0 ? [i] : []));
  for (const a of queue) for (const b of out[a]!) {
    rank[b] = Math.max(rank[b]!, rank[a]! + 1);
    if (--open[b]! === 0) queue.push(b);
  }
  return rank;
}

/** A place in the layout: a node, an edge label, or the point where a long edge passes a layer. */
interface Slot { main: number; cross: number; pos: number; order: number; prev: number[]; next: number[]; real: boolean }

const GAP = 26; // between two layers; there is always a label layer between two node layers
const MARGIN = 16;
const ARROW = 8;

export interface FlowLayout { width: number; height: number; paths: string[]; heads: string[]; labels: { lines: string[]; x: number; y: number; w: number; h: number }[] }

/** Places the nodes (sets x and y) and returns the edges. Nodes and labels never overlap: each has its own slot. */
export function layoutFlow({ nodes, edges }: Flow, dir: Direction): FlowLayout {
  const LR = dir === "LR";
  const loops = edges.filter((e) => e.from === e.to);
  const links = edges.filter((e) => e.from !== e.to);
  const back = backEdges(nodes.length, links);
  const forward = links.map((e, i): [number, number] => (back.has(i) ? [e.to, e.from] : [e.from, e.to]));
  const rank = ranks(nodes.length, forward);
  const loopSpace = (id: number) => {
    const own = loops.filter((e) => e.from === id);
    return own.length === 0 ? 0 : LR ? 26 + own.length * 18 : 34 + Math.max(...own.map((e) => textWidth(e.label, 12)));
  };

  // Loop labels sit under or beside their node, so the node is made at least as wide or as high.
  for (const e of loops) {
    const node = nodes[e.from]!;
    if (LR) node.w = Math.max(node.w, textWidth(e.label, 12));
    else node.h = Math.max(node.h, 18 * loops.filter((other) => other.from === e.from).length);
  }

  const slots: Slot[] = nodes.map((node, id) => ({
    main: LR ? node.w : node.h, cross: (LR ? node.h : node.w) + 2 * loopSpace(id), pos: 0, order: 0, prev: [], next: [], real: true,
  }));
  const layers: number[][] = Array.from({ length: 2 * Math.max(...rank) + 1 }, () => []);
  nodes.forEach((_, id) => layers[2 * rank[id]!]!.push(id));
  const labels: FlowLayout["labels"] = [];
  const labelSlot: number[] = [];
  // Every edge becomes a chain of slots, one for each layer that it crosses.
  const chains = links.map((edge, i) => {
    const [from, to] = forward[i]!;
    const chain = [from];
    const start = 2 * rank[from]!;
    const end = 2 * rank[to]!;
    const middle = start + 2 * Math.floor((end - start) / 4) + 1;
    for (let layer = start + 1; layer < end; layer++) {
      const slot: Slot = { main: 0, cross: 4, pos: 0, order: 0, prev: [], next: [], real: false };
      const id = slots.push(slot) - 1;
      if (layer === middle && edge.label) {
        const lines = wrap(edge.label, 26);
        const box = { lines, x: 0, y: 0, w: Math.max(...lines.map((l) => textWidth(l, 12))) + 10, h: lines.length * 16 + 4 };
        slot.main = LR ? box.w : box.h;
        slot.cross = LR ? box.h : box.w;
        labelSlot[labels.push(box) - 1] = id;
      }
      layers[layer]!.push(id);
      chain.push(id);
    }
    chain.push(to);
    for (let k = 1; k < chain.length; k++) {
      slots[chain[k - 1]!]!.next.push(chain[k]!);
      slots[chain[k]!]!.prev.push(chain[k - 1]!);
    }
    return chain;
  });

  const mean = (ids: number[], key: "order" | "pos", own: number) =>
    ids.length === 0 ? own : ids.reduce((sum, id) => sum + slots[id]![key], 0) / ids.length;
  const sweep = (visit: (layer: number[], side: "prev" | "next") => void) => {
    for (const layer of layers) visit(layer, "prev");
    for (const layer of layers.toReversed()) visit(layer, "next");
  };
  const number = (layer: number[]) => layer.forEach((id, i) => (slots[id]!.order = i));
  layers.forEach(number);
  // Barycenter: order each layer by the average place of its neighbours, so that fewer edges cross.
  for (let i = 0; i < 4; i++) sweep((layer, side) => {
    const key = new Map(layer.map((id) => [id, mean(slots[id]![side], "order", slots[id]!.order)]));
    layer.sort((a, b) => key.get(a)! - key.get(b)! || slots[a]!.order - slots[b]!.order);
    number(layer);
  });
  const distance = (a: Slot, b: Slot) => (a.cross + b.cross) / 2 + (a.real && b.real ? 28 : 16);
  for (let i = 0; i < 6; i++) sweep((layer, side) => {
    const all = layer.map((id) => slots[id]!);
    const wish = all.map((slot) => mean(slot[side], "pos", slot.pos));
    const low = [...wish];
    const high = [...wish];
    for (let k = 1; k < all.length; k++) low[k] = Math.max(low[k]!, low[k - 1]! + distance(all[k - 1]!, all[k]!));
    for (let k = all.length - 2; k >= 0; k--) high[k] = Math.min(high[k]!, high[k + 1]! - distance(all[k]!, all[k + 1]!));
    // Both keep the distances, so their average does too, and it has no drift to one side.
    all.forEach((slot, k) => (slot.pos = (low[k]! + high[k]!) / 2));
  });

  const top = Math.min(...slots.map((slot) => slot.pos - slot.cross / 2)) - MARGIN;
  for (const slot of slots) slot.pos -= top;
  const crossSize = Math.max(...slots.map((slot) => slot.pos + slot.cross / 2)) + MARGIN;
  const begin: number[] = [];
  const finish: number[] = [];
  let at = MARGIN;
  layers.forEach((layer, i) => {
    begin[i] = at;
    finish[i] = at + Math.max(0, ...layer.map((id) => slots[id]!.main));
    at = finish[i]! + GAP;
  });
  const mainSize = at - GAP + MARGIN;
  const xy = (main: number, cross: number) => (LR ? `${round(main)} ${round(cross)}` : `${round(cross)} ${round(main)}`);
  const place = (box: { x: number; y: number; w: number; h: number }, id: number, layer: number) => {
    const main = (begin[layer]! + finish[layer]!) / 2;
    box.x = (LR ? main : slots[id]!.pos) - box.w / 2;
    box.y = (LR ? slots[id]!.pos : main) - box.h / 2;
  };
  nodes.forEach((node, id) => place(node, id, 2 * rank[id]!));
  layers.forEach((layer, i) => layer.forEach((id) => {
    const label = labelSlot.indexOf(id);
    if (label >= 0) place(labels[label]!, id, i);
  }));

  // Edges that share a side of a node get their own ports, in the order of where they go.
  const port = (chain: number[], atStart: boolean): number => {
    const id = chain.at(atStart ? 0 : -1)!;
    const beside = (c: number[]) => slots[c.at(atStart ? 1 : -2)!]!.pos;
    const same = chains.filter((c) => c.at(atStart ? 0 : -1) === id).sort((a, b) => beside(a) - beside(b));
    const size = LR ? nodes[id]!.h : nodes[id]!.w;
    const step = Math.min(18, (size * 0.7) / same.length);
    return slots[id]!.pos + (same.indexOf(chain) - (same.length - 1) / 2) * step;
  };
  const head = (main: number, cross: number, sign: 1 | -1) =>
    `<path class="head" d="M${xy(main, cross)}L${xy(main - sign * ARROW, cross - 4.5)}L${xy(main - sign * ARROW, cross + 4.5)}Z"/>`;
  /** How far the outline is behind the side of its box at this port: shapes with slanted or round sides. */
  const inset = (id: number, cross: number): number => {
    const node = nodes[id]!;
    const part = Math.min(1, Math.abs(cross - slots[id]!.pos) / ((LR ? node.h : node.w) / 2));
    if (LR && node.shape === "decision") return 18 * part;
    return !LR && node.shape === "db" ? 7 * (1 - Math.sqrt(1 - part * part)) : 0;
  };
  const heads: string[] = [];
  const paths = chains.map((chain, i) => {
    const size = (id: number) => (LR ? nodes[id]!.w : nodes[id]!.h);
    const first = 2 * rank[chain[0]!]!;
    const last = 2 * rank[chain.at(-1)!]!;
    const reversed = back.has(i);
    let cross = port(chain, true);
    const target = port(chain, false);
    const start = (begin[first]! + finish[first]! + size(chain[0]!)) / 2 - inset(chain[0]!, cross);
    const end = (begin[last]! + finish[last]! - size(chain.at(-1)!)) / 2 + inset(chain.at(-1)!, target);
    let d = `M${xy(start + (reversed ? ARROW - 1 : 0), cross)}`;
    for (let k = 1; k < chain.length; k++) {
      const a = finish[first + k - 1]!;
      const b = begin[first + k]!;
      const goal = k === chain.length - 1 ? target : slots[chain[k]!]!.pos;
      const half = (a + b) / 2;
      d += `L${xy(Math.max(a, start + (reversed && k === 1 ? ARROW - 1 : 0)), cross)}C${xy(half, cross)} ${xy(half, goal)} ${xy(b - (k === chain.length - 1 && !reversed ? ARROW - 1 : 0), goal)}`;
      cross = goal;
    }
    d += `L${xy(end - (reversed ? 0 : ARROW - 1), target)}`;
    heads.push(reversed ? head(start, port(chain, true), -1) : head(end, target, 1));
    return `<path class="edge${links[i]!.dashed ? " dashed" : ""}" d="${d}"/>`;
  });
  // An arrow from a node to itself is drawn beside the node, in space that was kept free for it.
  nodes.forEach((node, id) => {
    const own = loops.filter((e) => e.from === id);
    if (own.length === 0) return;
    const side = LR ? node.y + node.h : node.x + node.w;
    const centre = LR ? node.x + node.w / 2 : node.y + node.h / 2;
    const point = (along: number, away: number) => (LR ? `${round(centre + along)} ${round(side + away)}` : `${round(side + away)} ${round(centre + along)}`);
    paths.push(`<path class="edge${own[0]!.dashed ? " dashed" : ""}" d="M${point(-12, 0)}C${point(-14, 24)} ${point(14, 24)} ${point(12, 7)}"/>`);
    heads.push(`<path class="head" d="M${point(12, 0)}L${point(7.5, 8)}L${point(16.5, 8)}Z"/>`);
    own.forEach((edge, k) => {
      if (!edge.label) return;
      const w = textWidth(edge.label, 12);
      labels.push({ lines: [edge.label], w, h: 16, x: LR ? centre - w / 2 : side + 28, y: LR ? side + 22 + k * 18 : centre - 8 + (k - (own.length - 1) / 2) * 18 });
    });
  });
  return { width: LR ? mainSize : crossSize, height: LR ? crossSize : mainSize, paths, heads, labels };
}

function drawNode(node: FlowNode): string {
  const { x, y, w, h } = node;
  const p = (...values: number[]) => values.map(round).join(" ");
  const shape =
    node.shape === "db" ? `<path d="M${p(x, y + 7)}v${p(h - 14)}a${p(w / 2)} 7 0 0 0 ${p(w)} 0v${p(14 - h)}a${p(w / 2)} 7 0 0 0 ${p(-w)} 0a${p(w / 2)} 7 0 0 0 ${p(w)} 0"/>`
    : node.shape === "decision" ? `<path d="M${p(x, y + h / 2)}L${p(x + 18, y)}H${p(x + w - 18)}L${p(x + w, y + h / 2)}L${p(x + w - 18, y + h)}H${p(x + 18)}Z"/>`
    : `<rect x="${round(x)}" y="${round(y)}" width="${round(w)}" height="${round(h)}" rx="${node.shape === "pill" ? round(h / 2) : 8}"/>`;
  return `<g class="node ${node.tone}">${shape}${svgText(node.lines, x + w / 2, y + h / 2 + (node.shape === "db" ? 6 : 0), 14, "name")}</g>`;
}

export function renderFlow(body: string, attrs: Record<string, string>): string {
  const flow = parseFlow(body);
  const layout = layoutFlow(flow, oneOf("dir", attrs.dir, ["LR", "TB"], "LR"));
  const says = flow.edges.map((e) => `${flow.nodes[e.from]!.name} to ${flow.nodes[e.to]!.name}${e.label ? ` (${e.label})` : ""}`);
  const labels = layout.labels.map((l) =>
    `<rect class="label-bg" x="${round(l.x)}" y="${round(l.y)}" width="${round(l.w)}" height="${round(l.h)}" rx="3"/>${svgText(l.lines, l.x + l.w / 2, l.y + l.h / 2, 12, "label")}`);
  const width = Math.ceil(layout.width);
  const height = Math.ceil(layout.height);
  return `<svg role="img" aria-label="${escapeHtml(`Flow diagram: ${says.join("; ") || flow.nodes.map((n) => n.name).join(", ")}`)}" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    layout.paths.join("") + layout.heads.join("") + labels.join("") + flow.nodes.map(drawNode).join("") + "</svg>";
}
