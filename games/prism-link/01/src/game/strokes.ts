import type { CourseDefinition, CoursePair, GameSnapshot, TileId } from './types';
import type { CubeTopology } from './cubeTopology';
import { extendStroke, isPairLinked, lane, portAt } from './rules';

export function moveTip(course: CourseDefinition, topo: CubeTopology, pair: CoursePair,
  board: GameSnapshot['paths'], from: TileId, to: TileId) {
  const parts = board[pair.color] ?? [];
  const current = parts.find(line => line.includes(from));
  const others = parts.filter(line => line !== current);
  const terminal = (id: TileId) => id === pair.start || id === pair.end;
  let path = [from];
  if (current && !terminal(from)) {
    // A relay fragment can grow on either side. Keep the anchored half
    // when resuming in the middle of an unfinished line.
    const oriented = current[0] === from || terminal(current.at(-1)!) ||
      (current.at(-1) !== from && pair.relay && current.indexOf(pair.relay) > current.indexOf(from))
      ? [...current].reverse() : current;
    path = oriented.slice(0, oriented.indexOf(from) + 1);
  }
  const back = path.indexOf(to);
  if (back >= 0) {
    if (back === path.length - 1) return null;
    const shorter = path.slice(0, back + 1);
    if (!terminal(shorter[0]) && pair.relay && !shorter.includes(pair.relay)) return null;
    return { parts: [shorter, ...others], steps: 0, stop: false };
  }
  const hit = others.find(line => line.includes(to));
  if (hit && (terminal(to) || (hit[0] !== to && hit.at(-1) !== to))) return null;
  const next = extendStroke(course, topo, pair, board, path, to, others);
  if (!next) return null;
  const steps = next.length - path.length;
  if (hit) {
    const tail = hit[0] === to ? hit : [...hit].reverse();
    if (lane(course.tracks[to], portAt(topo, to, next.at(-2)!)) !==
        lane(course.tracks[to], portAt(topo, to, tail[1]))) return null;
    next.push(...tail.slice(1));
  }
  if (terminal(next[0]) && terminal(next.at(-1)!) && !isPairLinked(pair, next)) return null;
  if (terminal(next.at(-1)!)) next.reverse();
  return { parts: [next, ...others.filter(line => line !== hit)], steps, stop: !!hit || terminal(to) };
}
