import { getCubeTopology } from '../src/game/cubeTopology';
import { compile, random, type Layout } from './solver';
import type { TileId, Track, Tracks } from '../src/game/types';

export interface Recipe {
  gridSize: number;
  pairs: number;
  walls: number;
  relays: number;
  tracks: Track[];
}

// Build candidates with an entrance pocket at each rail. Putting an endpoint
// in the pocket forces passage, even if all other space is left empty.
export function draft(recipe: Recipe, seed: number): Layout | null {
  const rng = random(seed);
  const { gridSize: n, pairs, walls, relays } = recipe;
  const { tiles, tileList } = getCubeTopology(n);
  const pick = <T>(a: T[]) => a[Math.floor(rng() * a.length)];
  const ids = tileList.map(t => t.id);
  const near = (t: TileId) => tiles.get(t)!.neighbors;
  const taken = new Set<TileId>();
  const protectedExits = new Set<TileId>();
  const tracks: Tracks = {};
  const blocked: TileId[] = [];
  const anchors: TileId[][] = [];
  for (const track of recipe.tracks) {
    const pool = tileList.filter(t => t.col && t.row && t.col < n - 1 && t.row < n - 1 &&
      (!anchors.length ? ids.indexOf(t.id) < 3 * n * n : true) &&
      [t.id, ...t.neighbors].every(x => !taken.has(x) && !protectedExits.has(x)));
    if (!pool.length) return null;
    const id = pick(pool).id;
    tracks[id] = track;
    taken.add(id);
    for (const ports of track === 'bridge' ? ['RL', 'DU'] : [track]) {
      const directions = [...ports];
      if (rng() < 0.5) directions.reverse();
      const [start, exit] = directions.map(c => near(id)['RLDU'.indexOf(c)]);
      if (taken.has(start) || taken.has(exit)) return null;
      anchors.push([start]);
      taken.add(start);
      protectedExits.add(exit);
      for (const wall of near(start)) {
        if (!taken.has(wall) && !protectedExits.has(wall)) {
          blocked.push(wall);
          taken.add(wall);
        }
      }
    }
  }

  const free = () => ids.filter(t => !taken.has(t) && !protectedExits.has(t));
  // Avoid trivial neighbors and force at least one visible relay.
  for (let i = 0; i < pairs; i++) {
    const line = anchors[i] ?? [];
    while (line.length < (i < relays ? 3 : 2)) {
      const pool = free().filter(t =>
        (!line.length || !line.some(v => near(v).includes(t))) &&
        !(i === 0 && relays && line.length === 1 && ids.indexOf(t) >= n * n * 3));
      if (!pool.length) return null;
      const nearby = pool.filter(t => line.length && near(line.at(-1)!).some(u => near(u).includes(t) || near(u).some(v => near(v).includes(t))));
      const t = pick(i < relays && nearby.length && rng() < 0.78 ? nearby : pool);
      taken.add(t);
      line.push(t);
    }
    anchors[i] = line;
  }
  while (blocked.length < walls) {
    const id = pick(free());
    if (!id) return null;
    taken.add(id);
    blocked.push(id);
  }
  return { gridSize: n, blocked, tracks, anchors };
}

export function shortlist(recipe: Recipe, start: number, attempts: number) {
  const result = [];
  for (let seed = start; seed < start + attempts; seed++) {
    const board = draft(recipe, seed);
    if (!board) continue;
    const graph = compile(board);
    const quick = graph.measure(40);
    if (quick.minSteps === Infinity) continue;
    let solution;
    try { solution = graph.solve(120); }
    catch { continue; }
    if (!solution) continue;
    const lengths = solution.lines.map(l => l.length - 1);
    if (Math.min(...lengths) < 3 || Math.max(...lengths) > recipe.gridSize * 4.5) continue;
    const steps = lengths.reduce((a, b) => a + b);
    result.push({ seed, ...graph.measure(200), steps, extra: steps - quick.minSteps,
      faces: new Set(solution.lines.flat().map(t => t.split(':')[0])).size });
  }
  return result;
}
