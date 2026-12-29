import type { LegSpec } from '../../src/game/spec';
import { items } from '../../src/game/items';
import { swappedCell } from '../../src/game/board';
import { simulate, type Policy } from './sim';

type Mode = 'random' | 'casual' | 'planner' | 'demo' | 'reserve';
type Sample = ReturnType<typeof simulate>;
interface Result extends Sample { exact: number; retries: number }
interface Settled {
  rows: string[]; need: number; done: boolean; regroup: boolean; ties: [number,number][]; pins: [number,string][];
}
interface Opening {
  success: number[]; after: Settled; a: number; b: number; cost: number | null;
  size: number; chain: number; demo: boolean; hit: number[]; fired: string[];
}
interface Section {
  exits: { column: number; min: number }[]; min: number; spec: LegSpec; opening: Opening[]; width: number; height: number;
  states: number; edges: number; wind: number; safe: number;
}
interface Sheet {
  number: number; name: string; chapter: string; min: number; legs: Section[];
  models: Record<Mode,Result>;
}
interface Cohort {
  skill: 'casual' | 'planner'; extra: 0 | 1; journeys: number;
  checkpoints: { stop: number; p50: number; p90: number; lostThreeInRow: number }[];
}
export interface Booklet {
  data: Sheet[]; total: { baseSeed: number; sampleSize: number; states: number; attempts: number };
  voyages: { total: { journeys: number }; data: Cohort[] };
}
export interface Compact { wind: number; cue: boolean; first: number; rows: number[][] }

const byId = <T extends HTMLElement = HTMLElement>(name: string) => document.getElementById(name) as T;
const { data, total, voyages } = JSON.parse(byId('data').textContent!) as Booklet;
const model: Record<Mode,[string,string,number]> = {
  random: ['随机交换','每次在全部合法交换里等概率选择。',0],
  casual: ['看目标','优先消掉压住出口的绣片，兼顾水车、集色和缎带。不预看自动连消。',1],
  planner: ['预看落点','预演本手的连锁和落点，再看下一手能否出砂。',2],
  demo: ['跟首手示范','有教学的航段先跟着小手走一步，之后按看目标策略。',1],
  reserve: ['借风再试','看目标策略，每个限步航段加一羽。用于估计重试后的变化。',1],
};
const direction = { down: '向下', left: '向左', right: '向右', out: '两边分流' };
const colors: Record<string,string> = { H: '红心', F: '蓝花', L: '绿叶', P: '紫蝶', M: '弯月', C: '白云' };
const pct = (p: number) => p && p < .001 ? '<0.1%' : (p * 100).toFixed(1) + '%';
const seed = byId<HTMLInputElement>('seed');
const slide = byId<HTMLInputElement>('select');
const start = byId<HTMLButtonElement>('start');
const svg = document.querySelector('svg')!;
const modeNames = Object.keys(model) as Mode[];
let phase = 0;
let mode: Mode = 'casual', level = 22, leg = 0, selected = 0;
const latest: Partial<Record<Mode, Sample[]>> = {};
const results = () => latest[mode] ?? data.map(t => t.models[mode]);
const per = total.sampleSize;
seed.value = String(total.baseSeed);
start.textContent = '重跑 ' + (per * data.length / 10000) + ' 万局';

function tabs(id: string, options: string[], active: number, change: (k: number) => void) {
  const bar = byId(id);
  bar.replaceChildren(...options.map((name,i) => {
    const btn = document.createElement('button');
    btn.textContent = name;
    btn.setAttribute('aria-pressed', String(active === i));
    btn.onclick = () => change(i);
    return btn;
  }));
}
const metric = (name: string, value: string | number) => '<div><small>' + name + '</small><strong>' + value + '</strong></div>';
function plot() {
  const current = results();
  byId('theory').textContent = model[mode][1];
  const layers: string[] = [], ticks: string[] = [];
  const x = (i: number) => i * 18 + 9;
  const y = (ratio: number) => 206 - ratio * 190;
  for (let i = 0;i <= 4;i++) {
    const h = y(i / 4);
    layers.push('<path class="guide" d="M0 ' + h + ' H1080"/>');
  }
  for (const [i,t] of data.entries()) {
    const value = t.models[mode].exact;
    if (!i || t.chapter !== data[i-1].chapter)
      layers.push('<path class="start" d="M' + (x(i)-9) + ' 0 V210"/>');
    if (i === level) layers.push('<rect x="' + (x(i)-8) + '" y="0" width="16" height="212" rx="6" fill="#c76d3733"/>');
    layers.push('<rect x="' + (x(i)-5) + '" y="' + y(value) + '" width="10" height="' + (206-y(value)) +
      '" rx="4" fill="' + (i===level ? '#ca613a' : '#68aa9c') + '"/>');
  }
  layers.push('<polyline points="' + current.map((s,i) => x(i) + ',' + y(s.rate)).join(' ') + '" />');
  for (const [i, s] of current.entries()) {
    layers.push('<circle cx="'+x(i)+'" cy="'+y(s.rate)+'" r="'+(i===level ? 6 : 3)+'"/>');
    const stride = svg.clientWidth < 530 ? 10 : 5;
    if (i === level || ((i+1)%stride===0 || !i) && Math.abs(i-level) > stride * .44) {
      const step = Math.max(2,Math.min(98,x(i)/10.8));
      ticks.push('<span class="' + (i === level ? 'chosen' : '') + '" style="left:' + step + '%">'+(i+1)+'</span>');
    }
  }
  svg.innerHTML = layers.join('');
  byId('marks').innerHTML = ticks.join('');
  slide.value = String(level+1);
  slide.setAttribute('aria-valuetext', '第' + (level+1) + '关');
  byId('trials').textContent = '逐手模拟　每关 ' + per.toLocaleString('zh-CN') + ' 局';
  const streak = (n: number) => data.slice(0,n).reduce((q,t) => q * t.models[mode].exact,1);
  const first = current.reduce((n,t) => n + t.wins,0) / (per * current.length);
  byId('summary').innerHTML = metric('全关平均首过',pct(first)) + metric('前 10 关连续首过',pct(streak(10))) +
    metric('前 24 关连续首过',pct(streak(24))) + metric('本组模拟手数',current.reduce((n,m) => n + m.steps,0).toLocaleString('zh-CN'));
}

function preview(l: Section) {
  const area = byId('preview');
  const m = l.opening[selected], p = l.spec.pocket!;
  const q = phase === 2 ? m.after : undefined;
  const tiles = q ? q.rows : l.spec.rows;
  const pins = q ? q.pins : l.spec.pins;
  const ties = q ? q.ties : p.bows;
  const stars = p.exits.map(col => {
    const solid = tiles.findIndex(word => word[col-1] !== '.');
    return (solid === -1 ? tiles.length : solid)*10 + col;
  });
  tabs('phase', ['开局','换位','首手后'], phase, i => { phase = i; preview(l); });
  area.setAttribute('aria-label', ['起手两枚绣片','换位后本轮会消除的绣片','连消和落块结束后的棋盘'][phase]);
  area.style.setProperty('--cols',String(l.width));
  const nodes: HTMLElement[] = [];
  for (const [y,line] of tiles.entries()) for (let x = 0; x < line.length; x++) {
    const cell = document.createElement('div'), key = (y+1)*10+x+1;
    const owner = phase === 1 ? swappedCell(key, m.a, m.b) : key;
    const c = tiles[Math.floor(owner / 10) - 1][owner % 10 - 1];
    const marked = phase === 1 ? m.hit.includes(key) : phase === 0 && (key === m.a || key === m.b);
    cell.className = 'piece' + (marked ? ' active' : '');
    if (c !== '.') {
      const patch = document.createElement('i');
      patch.className = 'icon ' + c;
      cell.append(patch);
    } else if (tiles.slice(0,y+1).every(line => line[x] === '.')) cell.classList.add('sand');
    const badge = (cl: string) => {
      const b = document.createElement('i'); b.className = cl; cell.append(b); return b;
    };
    const tie = ties?.find(([pos]) => pos === owner);
    if (tie) badge('bow' + (tie[1] === 2 ? ' double' : ''));
    const pin = pins?.find(([pos]) => pos === owner);
    if (pin && c !== 'B') {
      const { icon } = items[pin[1]];
      badge('pin').style.backgroundPosition = (icon % 4 * 100 / 3) + '% ' + Math.floor(icon / 4) * 50 + '%';
    }
    if (l.spec.route?.wheels?.some(([pos]) => pos===key)) badge('wheel');
    if (stars.includes(key)) badge('sand-star');
    if (y === 0 && stars.includes(x + 1)) badge('sand-star high');
    if (y === l.height-1 && p.exits.includes(x+1)) cell.classList.add('mouth');
    nodes.push(cell);
  }
  area.replaceChildren(...nodes);
  const labels = [direction[p.flow], l.wind ? (l.wind + Number(mode==='reserve')) + ' 羽' : '不限步',
    p.collect && colors[p.collect[0]] + ' × ' + p.collect[1],
    p.bows?.length && '缎带 × ' + p.bows.reduce((n,b) => n + b[1],0),
    l.spec.route?.wheels?.length && '水车 × ' + l.spec.route.wheels.length,
    ...(l.spec.pins ?? []).map(x => items[x[1]].name),
    l.spec.rows.some(r => r.includes('B')) && items.bloom.name];
  byId('goal').textContent = labels.filter(Boolean).join('　');
  byId('mouths').textContent = '各出口最短路线　' + l.exits.map(e=>'第 ' + e.column + ' 列 ' + e.min + ' 手').join('　');
  const action = m.a + ' ↔ ' + m.b;
  const rest = !m.cost ? '风不够' : q?.done ? '出口已通' : '最少还需 ' + (m.cost-1) + ' 手';
  const goal = q && p.collect && q.need ? '　' + colors[p.collect[0]] + '还差 ' + q.need : '';
  const chain = m.fired.length ? m.fired.map(id => items[id].name).join(' → ') : '未发动道具';
  byId('effect').textContent = phase === 1 ? '首轮消 ' + m.hit.length + ' 枚　·　' + chain :
    q ? action + '　·　' + rest + goal + (q.regroup ? '　已重排' : '') :
    '起手 ' + action + '　·　行号在前，列号在后';
}

function detail(reset = true) {
  const t = data[level], record = t.models[mode], sample = results()[level], l = t.legs[leg];
  if (reset) selected = Math.max(0,l.opening.findIndex(m => m.demo));
  byId('title').textContent = '第 ' + (level+1) + ' 关　' + t.name;
  byId('subtitle').textContent = t.chapter + '　·　' + l.width + ' 列 ' + l.height + ' 排　·　' +
    '本段 ' + l.states.toLocaleString('zh-CN') + ' 个局面';
  byId('figures').innerHTML = metric('精确首过',pct(record.exact)) +
    metric('模拟首过',pct(sample.rate)) + metric('95% 区间',sample.ci.map(p=>pct(p)).join(' – ')) +
    metric('全关最短',t.min+' 手');
  tabs('legs', t.legs.map((_,i) => '第 ' + (i+1) + ' 段'), leg, i => { leg = i; detail(); });
  const budget = l.wind ? l.wind + Number(mode==='reserve') : Infinity;
  const strategy = mode === 'reserve' ? 3 : model[mode][2];
  const style = mode === 'demo' || mode === 'reserve' ? model.casual[0] : model[mode][0];
  byId('conditional').textContent = '最少手数含起手。过段率按选定起手后继续用「' + style + '」推算，只统计本段。';
  byId('moves').replaceChildren(...l.opening.map((m,k) => {
    const tr = document.createElement('tr');
    tr.classList.toggle('picked',selected === k);
    const price = m.cost && m.cost <= budget ? m.cost + ' 手' : '风不够';
    tr.innerHTML = '<td><button aria-pressed="' + (selected===k) + '">' + m.a + ' ↔ ' + m.b +
      '</button></td><td>' + m.size + '枚 / ' + m.chain + '轮</td><td>' + price +
      '</td><td>' + pct(m.success[strategy]) + '</td>';
    tr.onclick = () => { selected = k; detail(false); };
    return tr;
  }));
  byId<HTMLAnchorElement>('visit').href = (location.protocol === 'file:' ? '../../../dist/index.html' :
    'http://127.0.0.1:3000/') + '?level=' + (level + 1);
  preview(l);
}
const navigate = (n: number) => {
  level = Math.max(0,Math.min(data.length-1,n));
  leg = 0; plot(); detail();
};
slide.oninput = () => navigate(Number(slide.value) - 1);
function point(e: PointerEvent) {
  const r = svg.getBoundingClientRect();
  const i = Math.floor((e.clientX - r.left) / r.width * data.length);
  if (i !== level) navigate(i);
}
svg.onpointerdown = e => { svg.setPointerCapture(e.pointerId); point(e); };
svg.onpointermove = e => { if (svg.hasPointerCapture(e.pointerId)) point(e); };
byId('prev').onclick = () => navigate(level - 1);
byId('next').onclick = () => navigate(level + 1);
byId('chapters').replaceChildren(...data.flatMap((s,i) => {
  if (s.chapter === data[i-1]?.chapter) return [];
  const b = document.createElement('button');
  b.style.flex = String(data.filter(t=>t.chapter===s.chapter).length);
  b.textContent = s.number === 1 ? '启程' : s.chapter;
  b.onclick = () => navigate(i);
  return [b];
}));
function choose(i: number) {
  mode = modeNames[i];
  tabs('models',modeNames.map(k => model[k][0]),i,choose);
  plot(); detail(false);
}
choose(1); detail();
new ResizeObserver(plot).observe(svg);

// 独立的闯关样本。上方重跑只改变单关数据，这里按真实的分段存档方式重试。
const checkpoints = [10,24,36,48,60];
function compareTrips(which: number) {
  const stop = checkpoints[which];
  tabs('through',checkpoints.map(k => k+' 关'),which,compareTrips);
  byId('scope').textContent = '从第 1 关玩到第 ' + stop + ' 关。每组 ' +
    (voyages.data[0].journeys / 10000) + ' 万趟，失手只重试本段。这组数据单独预生成。';
  byId('retries').replaceChildren(...voyages.data.map(c => {
    const v = c.checkpoints.find(x => x.stop === stop)!;
    const tr = document.createElement('tr');
    const fields = [model[c.skill][0],c.extra ? '借一羽' : '原步数',v.p50+' 次',v.p90+' 次',pct(v.lostThreeInRow)];
    tr.replaceChildren(...fields.map(value => {
      const td = document.createElement('td'); td.textContent = value; return td;
    }));
    return tr;
  }));
}
compareTrips(1);

function unpack(s: Compact, profile: number): Policy {
  const count = s.rows.reduce((n,row) => n + (row.length-1)/5,0);
  const offsets = new Uint32Array(s.rows.length+1), least = new Uint8Array(s.rows.length);
  const to = new Int32Array(count), cdf = new Float64Array(count);
  const shuffle = new Uint8Array(count), combo = new Uint8Array(count);
  let ix = 0;
  s.rows.forEach((r,j) => {
    offsets[j] = ix;
    least[j] = r[0];
    for (let k=1;k<r.length;k+=5) {
      to[ix] = r[k];
      combo[ix] = Math.abs(r[k+1]);
      shuffle[ix] = Number(r[k+1]<0);
      cdf[ix] = r[k+2+profile];
      ix++;
    }
  });
  offsets[s.rows.length] = count;
  return { ...s, offsets, least, to, cdf, shuffle, combo };
}
let loaded: Compact[][] | undefined;
const statusLine = byId('state');
start.onclick = async () => {
  if (!seed.reportValidity() || !Number.isInteger(seed.valueAsNumber)) return;
  start.disabled = true;
  const slot = modeNames.indexOf(mode);
  const group = mode, base = seed.valueAsNumber;
  const next: Sample[] = [];
  statusLine.textContent = '读取路线…';
  try {
    if (!loaded) {
      const bytes = Uint8Array.from(atob(byId('tree').textContent!), c => c.charCodeAt(0));
      const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      loaded = await new Response(stream).json() as Compact[][];
    }
    for (const [k, sheets] of loaded.entries()) {
      const policies = sheets.map(g => unpack(g, model[group][2]));
      const key = ((base + 789221*(k+1) + slot*1717927) >>> 0) || 1;
      next.push(simulate(policies,per,key,group==='demo',group==='reserve'?1:0));
      if (!(k%3)) {
        statusLine.textContent = model[group][0] + '　' + (k+1) + ' / ' + data.length;
        await new Promise(resolve => setTimeout(resolve,1));
      }
    }
    latest[group] = next;
    statusLine.textContent = model[group][0] + '　' + (per * data.length / 10000) + ' 万局完成';
    plot(); detail(false);
  } catch (error) {
    statusLine.textContent = '请在支持 gzip 解压的浏览器中重跑';
    console.error(error);
  } finally { start.disabled = false; }
};
