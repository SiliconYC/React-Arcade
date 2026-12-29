import { getCubeTopology } from '../src/game/cubeTopology';
import { lane } from '../src/game/rules';
import type { TileId, Tracks } from '../src/game/types';

export interface Layout {
  gridSize: number;
  blocked: TileId[];
  tracks: Tracks;
  // [start, end] or [start, relay, end]
  anchors: TileId[][];
}

export function random(seed: number) {
  return () => (seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) / 2 ** 32;
}

function shuffle<T>(a: T[], rand: () => number) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

// Each lane is a separate graph vertex. A relay splits its line into two
// demands which may meet only at the relay. No solution data enters the search.
export function compile(layout: Layout) {
  const { gridSize, blocked, tracks, anchors } = layout;
  const { tileList, tiles } = getCubeTopology(gridSize);
  const ids = tileList.map(t => t.id);
  const size = ids.length;
  const index = new Map(ids.map((id, i) => [id, i]));
  const vertex = (id: TileId, neighbor: TileId) => {
    const slot = lane(tracks[id], tiles.get(id)!.neighbors.indexOf(neighbor));
    return slot < 0 ? -1 : index.get(id)! + slot * size;
  };
  const graph: number[][] = Array.from({ length: size * 2 }, () => []);
  for (const t of tileList) {
    for (const n of t.neighbors) {
      const a = vertex(t.id, n), b = vertex(n, t.id);
      if (a >= 0 && b >= 0) graph[a].push(b);
    }
  }
  const reserved = new Uint8Array(graph.length);
  for (const t of [...blocked, ...anchors.flat()]) reserved[index.get(t)!] = 1;
  const demands = anchors.flatMap((path, color) => path.slice(1).map((t, i) =>
    ({ color, start: index.get(path[i])!, end: index.get(t)! })));
  const prev = new Int32Array(graph.length);
  const queue = new Int32Array(graph.length);
  const route = (i: number, used: Uint8Array, rand?: () => number) => {
    const { start, end } = demands[i];
    prev.fill(-1);
    queue[0] = start;
    let tail = 1;
    for (let head = 0; head < tail; head++) {
      const v = queue[head];
      const ns = rand ? shuffle([...graph[v]], rand) : graph[v];
      for (const n of ns) {
        if (n === end) {
          const path = [end, v];
          while (path.at(-1) !== start) path.push(prev[path.at(-1)!]);
          return path.reverse();
        }
        if (!used[n] && prev[n] < 0) {
          prev[n] = v;
          queue[tail++] = n;
        }
      }
    }
    return null;
  };
  const merge = (paths: number[][]) => {
    const lines = anchors.map((): TileId[] => []);
    paths.forEach((path, i) => {
      const line = lines[demands[i].color];
      line.push(...path.slice(line.length ? 1 : 0).map(v => ids[v % size]));
    });
    return lines;
  };

  // Conflict-based search. Split on a shared vertex, rerouting one side in
  // each branch. Reaching the budget means unknown, never "unsolvable".
  function solve(limit = 1500, depthFirst = false): { lines: TileId[][]; explored: number } | null {
    const initial = demands.map((_, i) => route(i, reserved));
    if (initial.some(p => !p)) return null;
    const stack = [{ cost: 0, paths: initial as number[][], bans: demands.map(() => reserved) }];
    let explored = 0;
    while (stack.length) {
      if (++explored > limit) {
        if (!depthFirst) return solve(limit, true);
        throw Error('Search budget exceeded');
      }
      const { paths, bans } = stack.pop()!;
      const seen = new Map<number, number>();
      let conflict: [number, number][] | undefined;
      outer: for (const [i, path] of paths.entries()) {
        for (const v of path.slice(1, -1)) {
          // A single color cannot use both decks, even on different legs.
          const twin = (v + size) % (2 * size);
          const j = seen.get(v);
          const k = seen.get(twin);
          if (j !== undefined) {
            conflict = [[i, v], [j, v]];
            break outer;
          }
          if (k !== undefined && demands[k].color === demands[i].color) {
            conflict = [[i, v], [k, twin]];
            break outer;
          }
          seen.set(v, i);
        }
      }
      if (!conflict) return { lines: merge(paths), explored };
      const children = conflict.flatMap(([i, v]) => {
        const used = bans[i].slice();
        used[v] = 1;
        const path = route(i, used);
        if (!path) return [];
        const next = { cost: 0, paths: [...paths], bans: [...bans] };
        next.paths[i] = path;
        next.bans[i] = used;
        return [next];
      });
      if (depthFirst) {
        stack.push(...children.sort((a, b) => a.paths.flat().length - b.paths.flat().length));
        continue;
      }
      for (const child of children) {
        child.cost = child.paths.reduce((s, p) => s + p.length, 0);
        let lo = 0, hi = stack.length;
        while (lo < hi) {
          const mid = (lo + hi) >>> 1;
          if (stack[mid].cost >= child.cost) lo = mid + 1;
          else hi = mid;
        }
        stack.splice(lo, 0, child);
      }
    }
    return null;
  }

  function measure(trials = 1000, seed = 20261219) {
    const rand = random(seed);
    let wins = 0;
    const routes = demands.map((_, i) => route(i, reserved));
    if (routes.some(r => !r)) return { wins, minSteps: Infinity };
    const minSteps = routes.reduce((sum, path) => sum + path!.length - 1, 0);
    const byPair = anchors.map((_, c) => demands.flatMap((d, i) => d.color === c ? [i] : []));
    trialsLoop: for (let t = 0; t < trials; t++) {
      const used = reserved.slice();
      for (const legs of shuffle([...byPair], rand)) {
        const visited = new Set<number>();
        for (const i of legs) {
          const path = route(i, used, rand);
          if (!path) continue trialsLoop;
          for (const v of path.slice(1, -1)) {
            if (visited.has(v % size)) continue trialsLoop;
            visited.add(v % size);
            used[v] = 1;
          }
        }
      }
      wins++;
    }
    return { wins, minSteps };
  }
  return { solve, measure };
}
