/**
 * The passive-tree view: you in the centre, four category segments around you,
 * area hubs branching off each segment, then tasks branching outwards.
 * Keystones (bucket list) sit on the outer rim.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import { select } from 'd3-selection';
import { zoom, zoomIdentity, type ZoomBehavior } from 'd3-zoom';
import 'd3-transition';
import type { Area, Category, SigilEvent, Task } from '../types';
import { CATEGORIES, TIERS } from '../types';
import { needsAttention, progressOf } from '../xp';
import { Icon, PATHS, areaIconKey } from './Icon';

interface Props {
  tasks: Task[];
  areas: Area[];
  events: SigilEvent[];
  level: { level: number; pct: number };
  name: string;
  onOpen: (id: string) => void;
  /** A sheet is covering the tree: hold completion animations until it closes. */
  paused?: boolean;
}

/** Tasks whose completion light has already played (kept across visits to the Web view). */
const pulsed = new Set<string>();
const PULSE_WINDOW_MS = 60_000;

interface Pulse { id: string; d: string; x: number; y: number; dur: number }

const QUAD: Record<Category, [number, number]> = {
  need_do: [-90, 0],
  want_do: [0, 90],
  want_buy: [90, 180],
  need_buy: [180, 270],
};
/** Jewel tones for the four segments: deep (inner edge), main, and light (where light comes through). */
const GEM: Record<Category, { deep: string; main: string; light: string }> = {
  need_do: { deep: '#33050e', main: '#8a1530', light: '#c0344f' }, // ruby
  want_do: { deep: '#052a18', main: '#14663f', light: '#2d9a63' }, // emerald
  want_buy: { deep: '#200e36', main: '#542b7c', light: '#8659b8' }, // amethyst
  need_buy: { deep: '#071a38', main: '#173f80', light: '#3a70bc' }, // sapphire
};

const CENTER_R = 44;
const SEG_IN = 58;
const SEG_OUT = 96;
/** The gold plate behind the segments: from just outside the XP ring to just outside the segments. */
const GOLD_IN = CENTER_R + 10;
const GOLD_OUT = SEG_OUT + 7;
const HUB_R = 150;
const TASK_R0 = 215;
const RING_GAP = 50;
const NODE_SPACING = 34;
const RECENT_DONE_MS = 14 * 86400_000;

const rad = (d: number) => (d * Math.PI) / 180;
const pol = (r: number, deg: number): [number, number] => [r * Math.cos(rad(deg)), r * Math.sin(rad(deg))];

function annulus(r0: number, r1: number, a0: number, a1: number): string {
  const [x0, y0] = pol(r1, a0);
  const [x1, y1] = pol(r1, a1);
  const [x2, y2] = pol(r0, a1);
  const [x3, y3] = pol(r0, a0);
  const large = a1 - a0 > 180 ? 1 : 0;
  return `M${x0},${y0} A${r1},${r1} 0 ${large} 1 ${x1},${y1} L${x2},${y2} A${r0},${r0} 0 ${large} 0 ${x3},${y3} Z`;
}

/** A full ring (donut) between two radii. */
function ringPath(r0: number, r1: number): string {
  const c = (r: number) => `M${r},0 A${r},${r} 0 1 1 ${-r},0 A${r},${r} 0 1 1 ${r},0 Z`;
  return `${c(r1)} ${c(r0)}`;
}

function arcPath(r: number, a0: number, a1: number, reverse: boolean): string {
  const [sx, sy] = pol(r, reverse ? a1 : a0);
  const [ex, ey] = pol(r, reverse ? a0 : a1);
  return `M${sx},${sy} A${r},${r} 0 0 ${reverse ? 0 : 1} ${ex},${ey}`;
}

/** A ring that looks cut into the background: dark groove with a faint lit lower edge. */
function Engraved({ r }: { r: number }) {
  return (
    <>
      <circle r={r} className="eng-lo" />
      <circle r={r} className="eng-hi" transform="translate(0,0.9)" />
    </>
  );
}

/** Evenly spaced tick marks around a circle, drawn as one dashed stroke. */
function Ticks({ r, count, major }: { r: number; count: number; major?: boolean }) {
  const c = 2 * Math.PI * r;
  const mark = major ? 1.4 : 0.8;
  return <circle r={r} className={`ticks ${major ? 'major' : ''}`} strokeDasharray={`${mark} ${c / count - mark}`} />;
}

/** The engraved star-chart behind the tree. Pans and zooms with it. */
function Backdrop({ radius }: { radius: number }) {
  const rim = radius - 40;
  const bezel = radius + 18;
  return (
    <g className="backdrop" aria-hidden="true">
      <defs>
        <radialGradient id="bg-glow">
          <stop offset="0" stopColor="#c9a35a" stopOpacity="0.13" />
          <stop offset="0.3" stopColor="#c9a35a" stopOpacity="0.05" />
          <stop offset="1" stopColor="#c9a35a" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle r={bezel + 12} fill="url(#bg-glow)" />

      {/* quadrant dividers */}
      {[-90, 0, 90, 180].map((a) => {
        const [x1, y1] = pol(SEG_OUT + 10, a);
        const [x2, y2] = pol(bezel - 8, a);
        return <line key={a} x1={x1} y1={y1} x2={x2} y2={y2} className="divider" />;
      })}

      {/* rings the tree is built on */}
      <Engraved r={HUB_R} />
      <Engraved r={TASK_R0} />
      <Engraved r={rim} />

      {/* outer dial */}
      <Engraved r={bezel - 8} />
      <Ticks r={bezel} count={144} />
      <Ticks r={bezel} count={24} major />
      <Engraved r={bezel + 8} />
    </g>
  );
}

/** Blend a hex colour towards another (t = 0 keeps a, t = 1 gives b). */
function mix(a: string, b: string, t: number): string {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [x, y] = [p(a), p(b)];
  return '#' + x.map((v, i) => Math.round(v + (y[i] - v) * t).toString(16).padStart(2, '0')).join('');
}

const DONE_GREEN = '#8fd14f';

/** Faint eight-point star engraved behind your name: two overlapping squares. */
const SIGIL_STAR = (() => {
  const sq = (rot: number) =>
    'M' + [0, 90, 180, 270].map((a) => pol(31, a + rot).map((v) => v.toFixed(2)).join(',')).join(' L') + ' Z';
  return `${sq(0)} ${sq(45)}`;
})();

/** Shared gradients for the metal rims, gems and glows. */
function Metals() {
  const tiers = [...TIERS.map((t) => ({ id: t.id, c: t.color })), { id: 'done', c: DONE_GREEN }];
  return (
    <defs>
      <linearGradient id="metal-gold" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#f6e0a6" />
        <stop offset="0.25" stopColor="#c9a35a" />
        <stop offset="0.5" stopColor="#5e4422" />
        <stop offset="0.74" stopColor="#d9b46a" />
        <stop offset="1" stopColor="#6e5028" />
      </linearGradient>
      <linearGradient id="metal-bronze" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#d9b678" />
        <stop offset="0.35" stopColor="#8a6a3c" />
        <stop offset="0.6" stopColor="#3e2e18" />
        <stop offset="1" stopColor="#9c7a45" />
      </linearGradient>
      <radialGradient id="node-socket" cx="0.4" cy="0.35">
        <stop offset="0" stopColor="#231c13" />
        <stop offset="1" stopColor="#0b0907" />
      </radialGradient>
      <radialGradient id="node-gem-idle" cx="0.35" cy="0.3">
        <stop offset="0" stopColor="#b8955a" />
        <stop offset="1" stopColor="#3d2f1b" />
      </radialGradient>
      <radialGradient id="node-gem-attn" cx="0.35" cy="0.3">
        <stop offset="0" stopColor="#ffd28a" />
        <stop offset="0.55" stopColor="#e3a04a" />
        <stop offset="1" stopColor="#6e4416" />
      </radialGradient>
      <radialGradient id="node-gem-done" cx="0.35" cy="0.3">
        <stop offset="0" stopColor="#e9ffc9" />
        <stop offset="0.45" stopColor="#8fd14f" />
        <stop offset="1" stopColor="#2c4a17" />
      </radialGradient>
      <radialGradient id="node-glow-done">
        <stop offset="0" stopColor="#8fd14f" stopOpacity="0.4" />
        <stop offset="0.5" stopColor="#8fd14f" stopOpacity="0.1" />
        <stop offset="1" stopColor="#8fd14f" stopOpacity="0" />
      </radialGradient>
      <linearGradient id="gold-plate" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#d6b46c" />
        <stop offset="0.28" stopColor="#8f6c36" />
        <stop offset="0.5" stopColor="#e2c27e" />
        <stop offset="0.74" stopColor="#7d5c2b" />
        <stop offset="1" stopColor="#b8914c" />
      </linearGradient>
      <radialGradient id="centre-face" cx="0.45" cy="0.4">
        <stop offset="0" stopColor="#2b2116" />
        <stop offset="0.7" stopColor="#15100b" />
        <stop offset="1" stopColor="#0a0806" />
      </radialGradient>
      {CATEGORIES.map((c) => (
        // Gem body: deep at the inner edge, glowing brighter towards the outside.
        <radialGradient key={c.id} id={`seg-${c.id}`} gradientUnits="userSpaceOnUse" cx="0" cy="0" r={SEG_OUT}>
          <stop offset={SEG_IN / SEG_OUT} stopColor={GEM[c.id].deep} />
          <stop offset="0.78" stopColor={GEM[c.id].main} />
          <stop offset="0.93" stopColor={GEM[c.id].light} />
          <stop offset="1" stopColor={GEM[c.id].main} />
        </radialGradient>
      ))}
      {/* Sheen on each gem: lit from the top-left, slightly shaded bottom-right. */}
      <linearGradient id="gem-sheen" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stopColor="#ffffff" stopOpacity="0.22" />
        <stop offset="0.38" stopColor="#ffffff" stopOpacity="0.05" />
        <stop offset="0.55" stopColor="#ffffff" stopOpacity="0" />
        <stop offset="1" stopColor="#000000" stopOpacity="0.22" />
      </linearGradient>
      <radialGradient id="hub-glow">
        <stop offset="0" stopColor="#c9a35a" stopOpacity="0.24" />
        <stop offset="0.5" stopColor="#c9a35a" stopOpacity="0.06" />
        <stop offset="1" stopColor="#c9a35a" stopOpacity="0" />
      </radialGradient>
      <radialGradient id="hub-face" cx="0.4" cy="0.35">
        <stop offset="0" stopColor="#2a2116" />
        <stop offset="1" stopColor="#0d0a07" />
      </radialGradient>
      <radialGradient id="hub-core" cx="0.38" cy="0.32">
        <stop offset="0" stopColor="#f8e2a8" />
        <stop offset="0.6" stopColor="#c9a35a" />
        <stop offset="1" stopColor="#6b4f26" />
      </radialGradient>
      {tiers.map(({ id, c }) => (
        <g key={id}>
          <linearGradient id={`ks-metal-${id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={mix(c, '#ffffff', 0.55)} />
            <stop offset="0.3" stopColor={c} />
            <stop offset="0.55" stopColor={mix(c, '#000000', 0.55)} />
            <stop offset="0.78" stopColor={mix(c, '#ffffff', 0.2)} />
            <stop offset="1" stopColor={mix(c, '#000000', 0.4)} />
          </linearGradient>
          <linearGradient id={`ks-gem-${id}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={mix(c, '#ffffff', 0.6)} />
            <stop offset="0.45" stopColor={c} />
            <stop offset="1" stopColor={mix(c, '#000000', 0.5)} />
          </linearGradient>
          <radialGradient id={`ks-glow-${id}`}>
            <stop offset="0" stopColor={c} stopOpacity="0.3" />
            <stop offset="0.45" stopColor={c} stopOpacity="0.09" />
            <stop offset="1" stopColor={c} stopOpacity="0" />
          </radialGradient>
          <radialGradient id={`ks-face-${id}`} cx="0.42" cy="0.36">
            <stop offset="0" stopColor={mix(c, '#0e0b08', 0.72)} />
            <stop offset="1" stopColor="#0c0a07" />
          </radialGradient>
        </g>
      ))}
    </defs>
  );
}

/** A pointed spike radiating out from the frame at `a` degrees. */
function spike(a: number, base: number, tip: number, w: number): string {
  const dw = ((w / base) * 180) / Math.PI;
  const pts = [pol(tip, a), pol(base, a + dw), pol(base - 3, a), pol(base, a - dw)];
  return 'M' + pts.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' L') + ' Z';
}

const CARDINAL = [-90, 0, 90, 180];
const DIAGONAL = [-45, 45, 135, -135];
/** How far each tier's ornament reaches from the centre (Common → Mythic). */
const ORNAMENT_REACH = [28, 30, 32, 35, 40];

/** Behind-the-frame spikes: more and longer for rarer tiers. */
function OrnamentBack({ rank, tierId }: { rank: number; tierId: string }) {
  const metal = `url(#ks-metal-${tierId})`;
  if (rank < 2) return null;
  return (
    <g className="ks-orn">
      {rank === 4 &&
        Array.from({ length: 8 }, (_, i) => -67.5 + i * 45).map((a) => (
          <path key={'m' + a} d={spike(a, 21, 28, 2.6)} fill="url(#metal-gold)" />
        ))}
      {rank >= 3 && DIAGONAL.map((a) => <path key={'d' + a} d={spike(a, 21, rank === 4 ? 31 : 30, 3.6)} fill="url(#metal-gold)" />)}
      {CARDINAL.map((a) => (
        <path key={'c' + a} d={spike(a, 21, ORNAMENT_REACH[rank] - (rank === 4 ? 3 : 0), 4.6)} fill={metal} />
      ))}
    </g>
  );
}

/** Over-the-frame studs and rings. */
function OrnamentFront({ rank }: { rank: number }) {
  return (
    <g className="ks-orn">
      {rank === 0 && CARDINAL.map((a) => {
        const [x, y] = pol(26.5, a);
        return <circle key={a} cx={x} cy={y} r={1.3} fill="url(#metal-gold)" />;
      })}
      {rank === 1 && CARDINAL.map((a) => {
        const [x, y] = pol(26.5, a);
        return <path key={a} d={`M${x},${y - 3.4} L${x + 3.4},${y} L${x},${y + 3.4} L${x - 3.4},${y} Z`} fill="url(#metal-gold)" />;
      })}
      {rank === 2 && DIAGONAL.map((a) => {
        const [x, y] = pol(25.5, a);
        return <circle key={a} cx={x} cy={y} r={1.5} fill="url(#metal-gold)" />;
      })}
      {rank === 4 && (
        <>
          <circle r={38.5} className="ks-halo-ring" />
          <Ticks r={38.5} count={32} />
        </>
      )}
    </g>
  );
}

type Pt = [number, number];
/** `route`: the points from the centre out to this node, for the completion light. */
interface NodeT { task: Task; x: number; y: number; angle: number; ring: number; progress: number | null; attention: string | null; route: Pt[] }
interface HubT { id: string; name: string; x: number; y: number; angle: number; cat: Category; route: Pt[] }
interface EdgeT { x1: number; y1: number; x2: number; y2: number; lit: boolean }

function layout(tasks: Task[], areas: Area[], events: SigilEvent[], showAllDone: boolean) {
  const now = Date.now();
  const visible = tasks.filter(
    (t) => t.category && (t.status !== 'done' || showAllDone || t.keystone || now - (t.completedAt ?? 0) < RECENT_DONE_MS),
  );
  const areaOrder = new Map(areas.map((a, i) => [a.id, i]));
  const areaName = new Map(areas.map((a) => [a.id, a.name]));

  const nodes: NodeT[] = [];
  const keystones: NodeT[] = [];
  const hubs: HubT[] = [];
  const edges: EdgeT[] = [];
  let maxR = TASK_R0;

  type Group = { cat: Category; areaId: string; slice: [number, number]; normal: Task[]; keys: Task[] };
  const groups: Group[] = [];

  for (const c of CATEGORIES) {
    const inCat = visible.filter((t) => t.category === c.id);
    const byArea = new Map<string, Task[]>();
    for (const t of inCat) {
      const k = t.areaId && areaName.has(t.areaId) ? t.areaId : '_general';
      byArea.set(k, [...(byArea.get(k) ?? []), t]);
    }
    const keys = [...byArea.keys()].sort((a, b) => (areaOrder.get(a) ?? 99) - (areaOrder.get(b) ?? 99));
    const [q0, q1] = QUAD[c.id];
    const pad = 5;
    const span = q1 - q0 - pad * 2;
    const total = keys.reduce((s, k) => s + Math.max(1.5, byArea.get(k)!.length), 0);
    let a = q0 + pad;
    keys.forEach((k) => {
      const w = (span * Math.max(1.5, byArea.get(k)!.length)) / total;
      const list = byArea.get(k)!;
      const sortFn = (x: Task, y: Task) =>
        (x.status === 'done' ? 1 : 0) - (y.status === 'done' ? 1 : 0) || y.importance - x.importance || x.createdAt - y.createdAt;
      groups.push({
        cat: c.id,
        areaId: k,
        slice: [a, a + w],
        normal: list.filter((t) => !t.keystone).sort(sortFn),
        keys: list.filter((t) => t.keystone).sort(sortFn),
      });
      a += w;
    });
  }

  for (const g of groups) {
    const [a0, a1] = g.slice;
    const mid = (a0 + a1) / 2;
    const idx = hubs.filter((h) => h.cat === g.cat).length;
    const hubR = HUB_R + (idx % 2) * 26;
    const [hx, hy] = pol(hubR, mid);
    const [sx, sy] = pol(GOLD_OUT - 4, mid); // starts just under the gold rim
    const hubRoute: Pt[] = [pol(CENTER_R + 7, mid), [sx, sy], [hx, hy]];
    hubs.push({ id: g.areaId, name: areaName.get(g.areaId) ?? 'General', x: hx, y: hy, angle: mid, cat: g.cat, route: hubRoute });
    const anyDone = [...g.normal, ...g.keys].some((t) => t.status === 'done');
    edges.push({ x1: sx, y1: sy, x2: hx, y2: hy, lit: anyDone });

    // Fill rings outward.
    const rings: NodeT[][] = [];
    let i = 0;
    let ring = 0;
    const sliceRad = rad(a1 - a0);
    while (i < g.normal.length) {
      const r = TASK_R0 + ring * RING_GAP;
      const cap = Math.max(1, Math.floor((sliceRad * r) / NODE_SPACING));
      const chunk = g.normal.slice(i, i + cap);
      const step = (a1 - a0) / chunk.length;
      rings.push(
        chunk.map((task, j) => {
          const ang = a0 + step * (j + 0.5);
          const [x, y] = pol(r, ang);
          return { task, x, y, angle: ang, ring, progress: progressOf(task, events), attention: needsAttention(task), route: [] as Pt[] };
        }),
      );
      maxR = Math.max(maxR, r);
      i += cap;
      ring += 1;
    }
    rings.forEach((list, ri) => {
      for (const n of list) {
        let parent: { x: number; y: number; route: Pt[] } = { x: hx, y: hy, route: hubRoute };
        if (ri > 0) {
          parent = rings[ri - 1].reduce((best, p) => (Math.abs(p.angle - n.angle) < Math.abs(best.angle - n.angle) ? p : best));
        }
        n.route = [...parent.route, [n.x, n.y]];
        edges.push({ x1: parent.x, y1: parent.y, x2: n.x, y2: n.y, lit: n.task.status === 'done' });
        nodes.push(n);
      }
    });
    (g as Group & { rings: NodeT[][] }).rings = rings;
  }

  // Keystones on the outer rim.
  const rimR = Math.max(maxR + 78, 300);
  for (const g of groups as (Group & { rings: NodeT[][] })[]) {
    if (!g.keys.length) continue;
    const [a0, a1] = g.slice;
    const step = (a1 - a0) / g.keys.length;
    const hub = hubs.find((h) => h.id === g.areaId && h.cat === g.cat)!;
    g.keys.forEach((task, j) => {
      const ang = a0 + step * (j + 0.5);
      const [x, y] = pol(rimR, ang);
      const outer = g.rings.length ? g.rings[g.rings.length - 1] : [];
      const parent = outer.length
        ? outer.reduce((best, p) => (Math.abs(p.angle - ang) < Math.abs(best.angle - ang) ? p : best))
        : { x: hub.x, y: hub.y, route: hub.route };
      edges.push({ x1: parent.x, y1: parent.y, x2: x, y2: y, lit: task.status === 'done' });
      keystones.push({ task, x, y, angle: ang, ring: 99, progress: progressOf(task, events), attention: null, route: [...parent.route, [x, y]] });
    });
  }

  return { nodes, keystones, hubs, edges, radius: rimR + 40 };
}

export default function WebView({ tasks, areas, events, level, name, onOpen, paused = false }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const gRef = useRef<SVGGElement>(null);
  const contentRef = useRef<SVGGElement>(null);
  const userMoved = useRef(false);
  const zoomRef = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [labels, setLabels] = useState(false);
  const data = useMemo(() => layout(tasks, areas, events, showAll), [tasks, areas, events, showAll]);
  const radiusRef = useRef(data.radius);
  radiusRef.current = data.radius;

  /** Fit everything drawn (nodes and their names, not the backdrop) inside the clear part of the screen. */
  const fit = (animate = true) => {
    const svg = svgRef.current;
    if (!svg || !zoomRef.current) return;
    const { width, height } = svg.getBoundingClientRect();
    // Room for the buttons at the top and the nav bar at the bottom.
    const pad = { top: 60, bottom: 104, x: 10 };
    const availW = Math.max(1, width - pad.x * 2);
    const availH = Math.max(1, height - pad.top - pad.bottom);
    const box = contentRef.current?.getBBox();
    const baseK = (Math.min(width, height) / (radiusRef.current * 2)) * 1.18;
    const maxK = baseK * 1.5; // so a small tree doesn't fill the screen with giant nodes
    let t = zoomIdentity.translate(width / 2, height / 2).scale(baseK);
    if (box && box.width > 0 && box.height > 0) {
      const k = Math.min(availW / box.width, availH / box.height, maxK);
      const cx = box.x + box.width / 2;
      const cy = box.y + box.height / 2;
      t = zoomIdentity.translate(pad.x + availW / 2 - cx * k, pad.top + availH / 2 - cy * k).scale(k);
    }
    const sel = select(svg);
    if (animate) sel.transition().duration(450).call(zoomRef.current.transform, t);
    else sel.call(zoomRef.current.transform, t);
  };

  const focusQuadrant = (c: Category) => {
    const svg = svgRef.current;
    if (!svg || !zoomRef.current) return;
    const { width, height } = svg.getBoundingClientRect();
    const [a0, a1] = QUAD[c];
    const [cx, cy] = pol(radiusRef.current * 0.5, (a0 + a1) / 2);
    const k = Math.min(width, height) / (radiusRef.current * 1.15);
    const t = zoomIdentity.translate(width / 2 - cx * k, height / 2 - cy * k).scale(k);
    select(svg).transition().duration(550).call(zoomRef.current.transform, t);
  };

  useEffect(() => {
    const svg = svgRef.current!;
    const z = zoom<SVGSVGElement, unknown>()
      .scaleExtent([0.25, 6])
      .on('zoom', (ev) => {
        if (ev.sourceEvent) userMoved.current = true;
        gRef.current?.setAttribute('transform', ev.transform.toString());
        const showLabels = ev.transform.k * (radiusRef.current / 300) > 1.9 || ev.transform.k > 2.2;
        setLabels((cur) => (cur !== showLabels ? showLabels : cur));
      });
    zoomRef.current = z;
    select(svg).call(z).on('dblclick.zoom', null);
    fit(false);
    // Label widths change once the Cinzel font has loaded.
    document.fonts?.ready.then(() => {
      if (!userMoved.current) fit(false);
    });
    const onResize = () => fit(false);
    window.addEventListener('resize', onResize);
    return () => {
      window.removeEventListener('resize', onResize);
      select(svg).on('.zoom', null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Tasks load a moment after the view appears: keep it fitted until you pan or zoom yourself.
  useEffect(() => {
    if (!userMoved.current) fit(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data]);

  // Completion light: travels from the centre along the lines to a newly completed task.
  const [pulses, setPulses] = useState<Pulse[]>([]);
  useEffect(() => {
    if (paused) return;
    const now = Date.now();
    const fresh = [...data.nodes, ...data.keystones].filter(
      (n) => n.task.status === 'done' && now - (n.task.completedAt ?? 0) < PULSE_WINDOW_MS && !pulsed.has(n.task.id),
    );
    if (!fresh.length) return;
    fresh.forEach((n) => pulsed.add(n.task.id));
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const added = fresh.map((n) => {
      let len = 0;
      for (let i = 1; i < n.route.length; i++) len += Math.hypot(n.route[i][0] - n.route[i - 1][0], n.route[i][1] - n.route[i - 1][1]);
      const d = 'M' + n.route.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' L');
      return { id: n.task.id, d, x: n.x, y: n.y, dur: Math.min(2, Math.max(1.1, 0.7 + len / 360)) };
    });
    setPulses((cur) => [...cur, ...added]);
    const longest = Math.max(...added.map((p) => p.dur));
    // Not cleared on re-render: data changes again right after a completion (new event), and the pulse must still be removed.
    setTimeout(() => setPulses((cur) => cur.filter((p) => !added.includes(p))), (longest + 1.2) * 1000);
  }, [data, paused]);

  const ringC = 2 * Math.PI * (CENTER_R + 7);
  const empty = !data.nodes.length && !data.keystones.length;

  return (
    <div className="web-wrap">
      <svg ref={svgRef} className={`web ${labels ? 'show-labels' : ''}`}>
        <g ref={gRef}>
          <Metals />
          <Backdrop radius={data.radius} />
          <g ref={contentRef}>

          {/* edges (drawn before the gold plate, so their inner ends tuck under its rim) */}
          {data.edges.filter((e) => e.lit).map((e, i) => (
            <line key={'g' + i} x1={e.x1} y1={e.y1} x2={e.x2} y2={e.y2} className="edge-glow" />
          ))}
          {data.edges.map((e, i) => (
            <line key={i} x1={e.x1} y1={e.y1} x2={e.x2} y2={e.y2} className={`edge ${e.lit ? 'lit' : ''}`} />
          ))}

          {/* completion light */}
          {pulses.map((p) => (
            <g key={'p' + p.id} className="pulse" style={{ ['--dur' as string]: `${p.dur}s` }}>
              <path d={p.d} pathLength={1} className="pulse-glow" />
              <path d={p.d} pathLength={1} className="pulse-core" />
            </g>
          ))}

          {/* gold plate the segments sit in */}
          <path d={ringPath(GOLD_IN, GOLD_OUT)} fill="url(#gold-plate)" fillRule="evenodd" className="gold-plate" />
          <circle r={GOLD_OUT} className="gold-plate-rim" stroke="url(#metal-gold)" />
          <circle r={GOLD_IN} className="gold-plate-inner" />

          {/* category segments */}
          {CATEGORIES.map((c) => {
            const [a0, a1] = QUAD[c.id];
            const bottom = a0 >= 0 && a1 <= 180;
            const pathId = `seg-label-${c.id}`;
            return (
              <g key={c.id} className="segment" onClick={() => focusQuadrant(c.id)}>
                <path d={annulus(SEG_IN, SEG_OUT, a0 + 2.5, a1 - 2.5)} className="seg-sunk" />
                <path d={annulus(SEG_IN, SEG_OUT, a0 + 2.5, a1 - 2.5)} fill={`url(#seg-${c.id})`} stroke="url(#metal-gold)" className="seg-body" />
                <path d={annulus(SEG_IN, SEG_OUT, a0 + 2.5, a1 - 2.5)} fill="url(#gem-sheen)" className="seg-sheen" />
                <path d={annulus(SEG_IN + 3, SEG_OUT - 3, a0 + 4.4, a1 - 4.4)} className="seg-inset" />
                <path d={arcPath(SEG_OUT - 4.5, a0 + 9, a0 + 9 + (a1 - a0) * 0.32, false)} className="seg-glint" />
                <path id={pathId} d={arcPath((SEG_IN + SEG_OUT) / 2 + (bottom ? 5 : -5), a0 + 4, a1 - 4, bottom)} fill="none" stroke="none" />
                <text className="seg-label">
                  <textPath href={`#${pathId}`} startOffset="50%" textAnchor="middle">
                    {c.label}
                  </textPath>
                </text>
              </g>
            );
          })}

          {/* area hubs */}
          {data.hubs.map((h) => {
            const icon = areaIconKey(h.name);
            return (
              <g key={h.cat + h.id} className="hub" transform={`translate(${h.x},${h.y})`}>
                <circle r={30} fill="url(#hub-glow)" />
                <circle r={13} fill="url(#hub-face)" />
                <circle r={13} className="hub-rim" stroke="url(#metal-gold)" />
                <circle r={10.4} className="hub-hair" />
                {icon ? (
                  <path d={PATHS[icon]} className="hub-icon" transform="translate(-7.2,-7.2) scale(0.6)" />
                ) : (
                  <circle r={3.6} fill="url(#hub-core)" />
                )}
                <text y={26} className="hub-label">{h.name}</text>
              </g>
            );
          })}

          {/* tasks */}
          {data.nodes.map((n) => {
            const r = 7 + n.task.importance * 1.4;
            const done = n.task.status === 'done';
            const pc = 2 * Math.PI * (r + 4);
            return (
              <g
                key={n.task.id}
                className={`node ${done ? 'done' : ''} ${n.attention ? 'attn' : ''}`}
                transform={`translate(${n.x},${n.y})`}
                onClick={() => onOpen(n.task.id)}
              >
                {done && <circle r={r + 14} fill="url(#node-glow-done)" className="node-glow" />}
                <circle r={r + 10} className="hit" />
                <g className="node-frame">
                  <circle r={r} fill="url(#node-socket)" />
                  <circle r={r} className="node-rim" stroke={n.attention && !done ? undefined : 'url(#metal-bronze)'} />
                  <circle r={r * 0.46} fill={`url(#node-gem-${done ? 'done' : n.attention ? 'attn' : 'idle'})`} className="node-gem" />
                  {n.task.recurrence && <circle cy={-r} r={1.8} className="recur-dot" />}
                </g>
                {n.progress !== null && !done && (
                  <>
                    <circle r={r + 4} className="prog-track" />
                    <circle r={r + 4} className="prog" strokeDasharray={`${pc * n.progress} ${pc}`} transform="rotate(-90)" />
                  </>
                )}
                <text y={r + 14} className="node-label">{n.task.title.length > 22 ? n.task.title.slice(0, 21) + '…' : n.task.title}</text>
              </g>
            );
          })}

          {/* keystones */}
          {data.keystones.map((n) => {
            const tier = TIERS.find((t) => t.id === n.task.keystone)!;
            const done = n.task.status === 'done';
            const glow = done ? 'done' : tier.id;
            const rank = TIERS.indexOf(tier);
            const reach = ORNAMENT_REACH[rank];
            return (
              <g
                key={n.task.id}
                className={`node keystone ${done ? 'done' : ''}`}
                transform={`translate(${n.x},${n.y})`}
                onClick={() => onOpen(n.task.id)}
                style={{ ['--tier' as string]: tier.color }}
              >
                <circle r={44} fill={`url(#ks-glow-${glow})`} className="ks-glow" />
                {done && <circle r={29} className="halo" />}
                <circle r={Math.max(32, reach + 2)} className="hit" />
                <g className="ks-frame">
                  <OrnamentBack rank={rank} tierId={tier.id} />
                  <circle r={23} fill={`url(#ks-face-${tier.id})`} />
                  <circle r={23.5} className="ks-rim-gold" stroke="url(#metal-gold)" />
                  <circle r={20.6} className="ks-rim" stroke={`url(#ks-metal-${tier.id})`} />
                  <circle r={16.4} className="ks-inner" />
                  <path d="M0,-10 L10,0 L0,10 L-10,0 Z" fill={`url(#ks-gem-${glow})`} className="ks-gem" />
                  <path d="M-10,0 L0,-10 L0,0 Z" className="ks-facet" />
                  <OrnamentFront rank={rank} />
                </g>
                <text y={reach + 13} className="node-label ks-label">{n.task.title.length > 26 ? n.task.title.slice(0, 25) + '…' : n.task.title}</text>
              </g>
            );
          })}

          {/* flare where the light arrives */}
          {pulses.map((p) => (
            <g key={'f' + p.id} transform={`translate(${p.x},${p.y})`} className="flare-wrap">
              <circle r={12} className="flare" style={{ animationDelay: `${p.dur - 0.1}s` }} />
            </g>
          ))}

          {/* centre */}
          <g className="centre" onClick={() => fit()}>
            <circle r={CENTER_R + 7} className="xp-track" />
            {level.pct > 0 && (
              <circle r={CENTER_R + 7} className="xp-ring" strokeDasharray={`${ringC * level.pct} ${ringC}`} transform="rotate(-90)" />
            )}
            <circle r={CENTER_R} fill="url(#centre-face)" />
            <path d={SIGIL_STAR} className="centre-sigil" />
            <circle r={CENTER_R - 5} className="centre-hair" />
            <Ticks r={CENTER_R - 5} count={48} />
            <circle r={CENTER_R} className="centre-rim" stroke="url(#metal-gold)" />
            <text y={-4} className="centre-name">{name}</text>
            <text y={16} className="centre-lv">Lv {level.level}</text>
          </g>
          </g>
        </g>
      </svg>

      <div className="web-tools">
        <button className="chip" onClick={() => fit()} aria-label="Fit to screen">
          <Icon name="fit" size={16} />
        </button>
        <button className={`chip ${showAll ? 'on' : ''}`} onClick={() => setShowAll((v) => !v)}>
          {showAll ? 'All done tasks' : 'Done: last 14 days'}
        </button>
      </div>
      {empty && <div className="web-empty">Tap + to add your first task. It grows here.</div>}
    </div>
  );
}
