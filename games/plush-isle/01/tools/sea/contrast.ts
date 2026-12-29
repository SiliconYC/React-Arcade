import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { trips } from '../../src/game/levels';
import { evaluate, graph, probabilities, type Edge, type Node } from './graph';
import { forecast } from './pressure';

/** 另用一组极端选法交叉检查。保持相同的合法交换，不使用最短路线或提示数据。 */
function highest(field: keyof Pick<Edge,'direct'|'size'|'score'|'plan'>) {
  return ({ edges }: Node) => {
    const best = Math.max(...edges.map(e => e[field]));
    const ties = edges.map(e => Number(best - e[field] < 1e-10));
    const n = ties.reduce<number>((a,b) => a+b,0);
    return ties.map(x => x/n);
  };
}

// 只改变看重分数差异的程度，去掉均匀选取的分量，不人为插入失败。
function focus(scale: number) {
  return ({ edges }: Node) => {
    const best = Math.max(...edges.map(e => e.plan));
    const weights = edges.map(e => Math.exp((e.plan-best) * scale));
    const sum = weights.reduce((a,b) => a+b,0);
    return weights.map(v => v/sum);
  };
}

const strategies: Record<string, (n: Node) => number[]> = {
  首轮消除最多: highest('direct'),
  全连消最多: highest('size'),
  眼前目标最高分: highest('score'),
  预看落点: n => probabilities(n,'planner'),
  预看且无均匀分量: focus(.91),
  预看更看重分差: focus(1.82),
  预看始终取最高分: highest('plan'),
};

const data = trips.map(t => {
  const rates: Record<string,number> = {};
  for (const l of t.legs) {
    const g = graph(l);
    for (const [name,distribution] of Object.entries(strategies)) {
      rates[name] = (rates[name] ?? 1) * evaluate(g,distribution).win;
    }
    const withDemo = forecast(g,'planner',true);
    rates.先跟示范再预看 = (rates.先跟示范再预看 ?? 1) * withDemo.win;
  }
  return { number: t.index+1, rates };
});
const table = Object.keys(data[0].rates).map(name => {
  const rates = data.map(t => t.rates[name]);
  const product = (k: number) => rates.slice(0,k).reduce((a,b)=>a*b,1);
  assert.ok(rates.every(r => r>=0 && r<1+1e-9));
  return { name, average: rates.reduce((a,b)=>a+b,0)/rates.length,
    through10: product(10), through24: product(24), through60: product(60),
    never: rates.filter(r => r===0).length };
});
console.table(table);
const file = process.argv.find(a => a.startsWith('--output='))?.slice(9);
if (file) writeFileSync(file,JSON.stringify({table,data})+'\n');
