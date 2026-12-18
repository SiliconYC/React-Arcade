import { readFileSync, writeFileSync } from 'node:fs';
import { getCubeTopology } from '../src/game/cubeTopology';
import { PAIR_COLOR_IDS, type Track, type Tracks } from '../src/game/types';
import { draft, shortlist } from './draft';
import { compile, type Layout } from './solver';

// Hand-authored anchors index the six row-major faces in ALL_FACES order.
function hand(n: number, lines: number[][], walls: number[] = [], rails: [number, Track][] = []): Layout {
  const id = (i: number) => getCubeTopology(n).tileList[i].id;
  const tracks: Tracks = {};
  for (const [i, rail] of rails) tracks[id(i)] = rail;
  return { gridSize: n, anchors: lines.map(l => l.map(id)), blocked: walls.map(id), tracks };
}

function choose(seed: number, gridSize: number, pairs: number, walls: number, relays: number, ...tracks: Track[]) {
  const layout = draft({gridSize, pairs, walls, relays, tracks}, seed);
  if (!layout) throw Error('Invalid seed ' + seed);
  return layout;
}

const boards: [string, Layout][] = [
  ['同色相连', hand(3, [[9,11], [21,23], [0,2]])],
  ['跨过棱边', hand(3, [[12,22],[3,10],[1,20]], [16])],
  ['转到背面', hand(3, [[13,37],[21,48],[3,8],[15,28]], [4,23])],
  ['初环六面', hand(3, [[18,41],[51,42],[27,37],[3,34]], [36,8])],
  ['对跖星轨', hand(3, [[36,23],[2,12],[34,27],[46,41],[13,51]], [45,11,26,39])],
  ['让路', choose(35724,3,4,3,0)],
  ['斜角暗锁', choose(71215,3,5,4,0)],
  ['六面经纬', hand(3, [[27,7],[52,23],[41,29],[12,46],[2,47],[14,5]], [51,20,28])],

  ['必经同色晶体', hand(4, [[20,26,23],[36,47],[4,11],[29,54]], [6,37,24])],
  ['分裂棱镜', hand(4, [[41,9],[37,3,1],[45,43],[24,44],[21,0]], [36,29,6,85,58])],
  ['远岸', choose(142460,4,5,6,1)],
  ['星光接力', choose(213641,4,6,7,2)],
  ['轨道绳结', choose(214005,4,6,7,2)],
  ['三色共鸣', choose(249264,4,6,8,3)],
  ['交错星轨', choose(249503,4,6,8,3)],
  ['琉璃阶台', hand(4, [[31,88],[2,23],[59,3],[78,83],[41,26,75],[32,85]], [35,81,60,19,51,92])],

  ['沿槽转弯', hand(4, [[20,30],[1,39],[40,49],[0,12]], [16,24,71,38], [[21,'LD']])],
  ['定向通道', choose(320445,4,6,8,1,'DU')],
  ['折面织机', choose(355661,4,6,8,1,'LU','RL')],
  ['双轨回廊', choose(356015,4,6,8,1,'LU','RL')],
  ['桥上桥下', hand(4, [[20,23],[17,29],[32,47],[1,11],[40,54]], [16,24,71,18,13,41], [[21,'bridge']])],
  ['凌空飞渡', choose(391539,4,5,8,0,'bridge')],
  ['空中接力', choose(426789,4,6,9,1,'bridge')],
  ['云端立交', choose(462190,4,6,10,1,'bridge','RU')],

  ['五阶迷宫', choose(497811,5,6,12,2,'bridge','DU')],
  ['曲径', choose(538054,5,7,14,2,'bridge','RU')],
  ['折光长廊', choose(571244,5,7,16,3,'bridge','LD','RL')],
  ['双桥映照', choose(609491,5,7,15,2,'bridge','bridge')],
  ['交叠天穹', choose(607906,5,7,15,2,'bridge','bridge')],
  ['棱镜堡垒', choose(643102,5,7,16,3,'bridge','bridge','RD')],
  ['光路交织', choose(536623,5,7,14,2,'bridge','RU')],
  ['无尽之巅', choose(641105,5,7,16,3,'bridge','bridge','RD')],
];

if (process.argv[2] === '--draft') {
  const [, layout] = boards[Number(process.argv[3]) - 1];
  const recipe = { gridSize: layout.gridSize, pairs: layout.anchors.length, walls: layout.blocked.length,
    relays: layout.anchors.filter(l => l.length === 3).length, tracks: Object.values(layout.tracks) as Track[] };
  console.log(recipe);
  console.table(shortlist(recipe, Number(process.argv[4] || 1), 500).slice(0, 20));
  process.exit(0);
}

const courses = boards.map(([nameZh, layout], i) => {
  const { gridSize, tracks, blocked, anchors } = layout;
  const id = i + 1;
  const graph = compile(layout);
  const result = graph.solve();
  if (!result) throw Error('Unsolvable: ' + id);
  const { lines, explored } = result;
  const { wins, minSteps } = graph.measure();
  const steps = lines.flat().length - lines.length;
  console.log(id, nameZh, wins, steps, steps - minSteps, explored);
  const pairs = lines.map((solution, j) => ({
    color: PAIR_COLOR_IDS[j], relay: anchors[j].length === 3 ? anchors[j][1] : undefined, solution,
  }));
  return { id, pack: ['cube3','corner4','meridian4','master5'][Math.floor(i / 8)],
    name: nameZh, nameZh, gridSize, blocked, tracks, pairs };
});
const file = 'src/game/courses.json';
const output = JSON.stringify({ version: 2, courses }, null, 2) + '\n';
if (process.argv.includes('--write')) writeFileSync(file, output);
else if (readFileSync(file, 'utf8').replaceAll('\r\n', '\n') !== output) throw Error('Run pnpm courses --write');
