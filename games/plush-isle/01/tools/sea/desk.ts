import assert from 'node:assert/strict';
import { gzipSync } from 'node:zlib';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';
import { action, editorCode, options, playPocket } from '../../src/game/pocket';
import { trips } from '../../src/game/levels';
import { SIDE } from '../../src/game/board';
import { chances, chart, distance, exitRoutes, graph, profiles } from './graph';
import { compilePolicy } from './sim';
import type { Booklet, Compact } from './studio';

const rel = (f: string) => fileURLToPath(new URL(f,import.meta.url));
const read = (f: string) => readFileSync(rel(f),'utf8');
const stats = JSON.parse(read('./report.json'));
const outdated = '试盘室的数据与游戏不同步，请先运行 balance:write';
assert.equal(stats.data.length,trips.length,outdated);
const voyages = JSON.parse(read('./voyages.json')) as Booklet['voyages'];
const matrix: Compact[][] = [];
const summary: Booklet = {
  total: stats.total,
  voyages: { total: voyages.total, data: voyages.data.map(({ skill, extra, journeys, checkpoints }) =>
    ({ skill, extra, journeys, checkpoints })) },
  data: trips.map((t, i) => {
    assert.equal(stats.data[i].id,t.spec.id,outdated);
    assert.equal(stats.data[i].name,t.spec.name,outdated);
    assert.equal(stats.data[i].legs.length,t.legs.length,outdated);
    const sheets: Compact[] = [];
    matrix.push(sheets);
    return {
      ...stats.data[i],
      legs: t.legs.map((l,j) => {
        const g = graph(l);
        const info = stats.data[i].legs[j];
        assert.deepEqual(l.chart, chart(g,true),outdated);
        assert.deepEqual([info.states,info.edges,info.width,info.height,info.wind,info.flow],
          [g.list.length,g.transitions,l.width,l.height,l.wind ?? 0,l.pocket!.flow],outdated);
        const paths = exitRoutes(g);
        assert.equal(paths.size,l.mouths.length,outdated);
        assert.deepEqual(info.exits, l.mouths.map(x => ({ column: x - l.left + 1, min: paths.get(x)!.length })),outdated);
        const routes = [...profiles.map(p => chances(g,p)), chances(g,'casual',l.wind ? l.wind+1 : g.cap)];
        const stored = [...info.rates, info.borrowed];
        assert.ok(routes.every((x,k) => Math.abs(x.win-stored[k]) < 1e-6), outdated);
        const policies = profiles.map(p => compilePolicy(g,p));
        const { wind, cue, first, offsets } = policies[0];
        // 无论采用哪种策略，都不可能从失去胜机的节点继续操作。共用一个欠风终点。
        const valid = g.list.flatMap((n,k) => n.depth + n.min <= g.cap ? [k] : []);
        const ids = new Map(valid.map((k,index) => [k,index]));
        const rows = valid.map(k => {
          const n = g.list[k];
          const data = [n.min];
          for (const [ix,e] of n.edges.entries()) {
            data.push(e.next < 0 ? e.next : ids.get(e.next) ?? valid.length, e.shuffle ? -e.waves : e.waves);
            for (const p of policies) data.push(p.cdf[offsets[k] + ix]);
          }
          return data;
        });
        rows.push([255]);
        sheets.push({ wind, cue, first, rows });
        const initial = g.list[0].state, moves = options(initial);
        const opening = g.list[0].edges.map((e, index) => {
          const a = e.id >> 1, b = a + (e.id % 2 ? SIDE : 1);
          const t = playPocket(l, initial, moves[index]);
          const after = {
            rows: Array.from({ length: l.height }, (_,y) => {
              const start = (l.top+y)*SIDE + l.left;
              return t.board.slice(start, start+l.width);
            }),
            need: t.goals.need, done: t.connected, regroup: !!t.shuffle,
            ties: t.goals.bows.map(z => [editorCode(l,z.cell),z.layers] as [number,number]),
            pins: t.pins.map(p => [editorCode(l,p.cell),p.item] as [number,string]),
          };
          return { a: editorCode(l,a), b: editorCode(l,b), cost: 1 + distance(g.list,e.next), after,
            hit: moves[index].cleared.map(c => editorCode(l, c)),
            fired: moves[index].fired?.map(f => f.item) ?? [],
            size: e.size, chain: e.waves, demo: action(...l.example) === e.id,
            success: routes.map(p => p.opening[index]) };
        });
        return { ...stats.data[i].legs[j], spec: t.spec.legs[j], opening };
      }),
    };
  }),
};
assert.equal(stats.total.exits, trips.reduce((n,t) => n + t.legs.reduce((m,l) => m + l.mouths.length,0),0),outdated);
const tree = gzipSync(JSON.stringify(matrix),{ level: 7 }).toString('base64');
const result = await build({
  configFile: false, logLevel: 'error', publicDir: false,
  build: { write: false, lib: { entry: rel('studio.ts'), name: 'Sandbox', formats: ['iife'] } },
});
const output = Array.isArray(result) ? result[0] : result;
if (!('output' in output) || output.output[0].type !== 'chunk') throw Error('沙箱入口构建失败');
let css = read('studio.css');
for (const name of ['patches','loom','crescent','charms']) {
  const url = readFileSync(rel('../../../../../docs/games/plush-isle/01/art/' + name + '.webp')).toString('base64');
  css = css.replace('@' + name, () => 'data:image/webp;base64,' + url);
}
const code = output.output[0].code;
const escape = (src: string) => src.replace(/<\/script/gi, '<\\/script');
const html = read('studio.html').replace('/*styles*/', () => css)
  .replace('/*summary*/', () => escape(JSON.stringify(summary))).replace('/*matrix*/', () => tree)
  .replace('/*main*/', () => escape(code));
mkdirSync(rel('dist'), { recursive: true });
writeFileSync(rel('dist/index.html'),html);
console.log('星砂试盘室',summary.data.length,'关',Math.round(html.length / 1024),'KiB');
