import { moveTip } from './strokes';
import test from 'node:test';
import assert from 'node:assert/strict';
import { compile } from '../../tools/solver';
import { getCubeTopology } from './cubeTopology';
import { COURSES, getCourseById, loadAndValidateCourses } from './levels';
import { canStep, extendStroke, isPairLinked, lane } from './rules';
import { suggest, type Hint } from './hints';
import { loadProgress, recordCourseSolve } from './storage';
import { dragThreshold, pickAnchor } from './touch';
import { pipeSections, buildSeamlessPathData } from './tubeGeometry';
import type { CourseDataEntry, GameSnapshot, TileId } from './types';

test('32 levels replay in either direction, including paused strokes and crossing order', () => {
  assert.deepEqual(COURSES.map(c => c.id), Array.from({ length: 32 }, (_, i) => i + 1));
  for (const c of COURSES) {
    const topo = getCubeTopology(c.gridSize);
    for (const reverse of [false, true]) {
      const board: GameSnapshot['paths'] = {};
      for (const p of reverse ? [...c.pairs].reverse() : c.pairs) {
        const line = reverse ? [...p.solution].reverse() : p.solution;
        let prefix = [line[0]];
        for (const tile of line.slice(1)) {
          board[p.color] = [prefix];
          const next = extendStroke(c, topo, p, board, prefix, tile);
          assert.ok(next, c.id + ' ' + p.color + ' ' + tile);
          prefix = next;
        }
        assert.ok(isPairLinked(p, prefix));
        board[p.color] = [prefix];
      }
    }
    for (const [id, track] of Object.entries(c.tracks)) {
      const uses = c.pairs.filter(p => p.solution.includes(id as TileId)).length;
      assert.equal(uses, track === 'bridge' ? 2 : 1, 'unused feature in ' + c.id);
    }
  }
});

test('an unvisited crystal blocks the exit and reserves its cell for its color', () => {
  const c = getCourseById(9), [blue, orange] = c.pairs;
  const topo = getCubeTopology(4);
  const shortcut: TileId[] = ['left:1:0','left:1:1','left:1:2'];
  assert.equal(extendStroke(c, topo, blue, {}, shortcut, blue.end), null);
  assert.equal(isPairLinked(blue, [...shortcut, blue.end]), false);
  assert.equal(canStep(c, topo, orange, {}, shortcut, blue.relay!), false);
  const bad: CourseDataEntry = structuredClone(c);
  bad.pairs[0].solution = [...shortcut, blue.end];
  assert.throws(() => loadAndValidateCourses([bad]), /illegal step/);
});

test('a corner accepts only its two ports, including fast swipes', () => {
  const c = getCourseById(17), [blue] = c.pairs;
  const topo = getCubeTopology(4);
  assert.deepEqual([0,1,2,3].map(p => lane('LD', p)), [-1,0,0,-1]);
  assert.equal(extendStroke(c, topo, blue, {}, blue.solution.slice(0,2), 'left:1:2'), null);
  assert.deepEqual(extendStroke(c, topo, blue, {}, [blue.start], 'left:2:1'), blue.solution.slice(0,3));
});

test('bridge rejects turns, preserves the other lane and physically separates pipes', () => {
  const c = getCourseById(21), [blue, orange] = c.pairs;
  const topo = getCubeTopology(4);
  assert.equal(extendStroke(c, topo, blue, {}, blue.solution.slice(0,2), 'left:2:1'), null);
  const board = { blue: [blue.solution] };
  assert.deepEqual(extendStroke(c, topo, orange, board, [orange.start], orange.end), orange.solution);
  const z = [blue, orange].map(p => {
    const { points } = buildSeamlessPathData(p.solution, topo.tiles, 4, true, true, c.tracks)!;
    return Math.max(...points.map(v => v.z));
  });
  assert.ok(z[0] > z[1] + 0.1);
  const bad: CourseDataEntry = structuredClone(c);
  bad.tracks = {};
  assert.throws(() => loadAndValidateCourses([bad]), /illegal step/);
});

test('hints show short segments, respect reversed starts and never edit a board', () => {
  const c = getCourseById(9), [blue] = c.pairs;
  const reverse = [...blue.solution].reverse();
  const paths = {blue: [reverse.slice(0, 2)], green: [c.pairs[2].solution.slice(0, 2)]};
  const before = structuredClone(paths);
  let hint: Hint | null = suggest(c, paths, null);
  assert.deepEqual(hint?.tiles, reverse.slice(1, 4));
  for (let i = 0; i < 20; i++) {
    hint = suggest(c, paths, hint);
    assert.ok(hint && hint.tiles.length <= 3);
  }
  assert.deepEqual(paths, before);
});

test('solver detects a cut, and can solve the last board given only anchors and terrain', () => {
  const first = getCourseById(1).pairs[0];
  const neighbors = getCubeTopology(3).tiles.get(first.start)!.neighbors;
  assert.equal(compile({gridSize: 3, blocked: neighbors, tracks: {}, anchors: [[first.start, first.end]]}).solve(), null);
  const c = getCourseById(32);
  const graph = compile({...c, anchors: c.pairs.map(p => p.relay ? [p.start,p.relay,p.end] : [p.start,p.end])});
  assert.deepEqual(graph.solve()?.lines, c.pairs.map(p => p.solution));
});

test('v1 records survive and v2 keeps its own best scores and last level', () => {
  const old = JSON.stringify({lastCourseId:14, records:{1:{bestMoves:1}}, soundEnabled:false});
  const data = new Map([['prism_link_save_v1', old]]);
  Object.defineProperty(globalThis, 'window', {configurable:true, value:{
    localStorage: {getItem: (k:string) => data.get(k), setItem: (k:string,v:string) => data.set(k,v)},
  }});
  try {
    assert.deepEqual(loadProgress(), {lastCourseId:1,records:{},soundEnabled:false});
    recordCourseSolve(loadProgress(), 1, 6, 20);
    recordCourseSolve(loadProgress(), 1, 8, 15);
    assert.deepEqual(loadProgress().records[1], {bestMoves:6,bestTimeSec:15,solvedCount:2});
    assert.equal(data.get('prism_link_save_v1'), old);
  } finally {
    Reflect.deleteProperty(globalThis, 'window');
  }
});

test('both ends of every reference line can meet without changing earlier snapshots', () => {
  for (const c of COURSES) {
    const topo = getCubeTopology(c.gridSize);
    const board: GameSnapshot['paths'] = {};
    for (const p of c.pairs) {
      const line = p.solution;
      let lo = 0, hi = line.length - 1;
      while (lo < hi) {
        const left = lo <= line.length - 1 - hi;
        const from = left ? line[lo] : line[hi];
        const to = left ? line[++lo] : line[--hi];
        const before = structuredClone(board);
        const move = moveTip(c, topo, p, board, from, to);
        assert.ok(move, c.id + ' ' + p.color + ' ' + from + ' ' + to);
        assert.deepEqual(board, before);
        assert.equal(move.steps, 1);
        board[p.color] = move.parts;
      }
      assert.equal(board[p.color]!.length, 1);
      assert.ok(isPairLinked(p, board[p.color]![0]));
    }
  }
});

test('relay fragment joins two endpoints, rejects bypasses and branching', () => {
  const c = getCourseById(9), p = c.pairs[0], topo = getCubeTopology(4);
  const board: GameSnapshot['paths'] = {};
  const step = (a: number, b: number) => moveTip(c, topo, p, board, p.solution[a], p.solution[b]);
  for (const [a,b] of [[0,1],[5,4],[3,2]]) board.blue = step(a,b)!.parts;
  assert.equal(board.blue!.length, 3);
  assert.equal(step(1,4), null);
  board.blue = step(1,2)!.parts;
  assert.equal(step(4,2), null);
  assert.ok(isPairLinked(p, step(4,3)!.parts[0]));
});

test('touch tolerance prefers direct hits, ignores ambiguity and protects completed lines', () => {
  const c = getCourseById(9);
  const [p, other] = c.pairs;
  const blank = p.solution[1];
  assert.equal(pickAnchor(c, {}, p.start, () => other.start), p.start);
  assert.equal(pickAnchor(c, {}, blank, () => p.start), p.start);
  assert.equal(pickAnchor(c, {}, null, dx => dx < 0 ? other.start : p.start), null);
  assert.equal(pickAnchor(c, {}, c.blocked[0], () => p.start), null);
  assert.equal(pickAnchor(c, {}, null, () => p.relay!), p.relay);
  assert.equal(pickAnchor(c, {blue: [p.solution]}, blank, () => p.start), null);
  assert.equal(pickAnchor(c, {blue: [p.solution.slice(0, 2)]}, null, () => blank), blank);
  assert.ok(dragThreshold(false, true, true) > dragThreshold(false, false, true));
  assert.ok(dragThreshold(true, true, true, true) > dragThreshold(true, true, true));
});

test('relay sockets terminate both pipe sections, including reverse and partial lines', () => {
  for (const c of COURSES) {
    const topo = getCubeTopology(c.gridSize);
    for (const p of c.pairs) {
      if (!p.relay) continue;
      for (const path of [p.solution, [...p.solution].reverse()]) {
        const sections = pipeSections(path, p.relay);
        assert.equal(sections.length, 2);
        assert.equal(sections[0].at(-1), p.relay);
        assert.equal(sections[1][0], p.relay);
        for (const section of sections) {
          assert.deepEqual(pipeSections(section, p.relay), [section]);
          const pipe = buildSeamlessPathData(section, topo.tiles, c.gridSize, true, true, c.tracks)!;
          assert.equal(pipe.junctions.length, 2);
          assert.ok(pipe.points.every(point => Number.isFinite(point.length())));
        }
      }
    }
  }
});
