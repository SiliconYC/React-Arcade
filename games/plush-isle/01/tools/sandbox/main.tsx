import { createRoot } from 'react-dom/client';
import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, SquarePen } from 'lucide-react';
import { allLegs, compileLeg, trips } from '../../src/game/levels';
import type { LegSpec } from '../../src/game/spec';
import { materials } from './materials';
import mark from '../../../../../docs/games/plush-isle/01/art/regatta.webp';
import { sprites, type Sprites } from '../../src/view/sprites';
import { decisions, study, withinThree } from '../difficulty';
import { Pond, pct } from './pond';
import { Trend } from './trend';
import { Editor } from './editor';
import './sheet.css';

const modes = {
  downhill: ['看砂路', '先看是否出砂，再看砂能流到多深、接通了几个轮斗和几格布口。'],
  lookahead: ['预看两手', '能出砂就直接通过，否则比较再走一步能到达的砂路。'],
  charm: ['追绣扣', '先比绣扣额外消掉几格，再比总消除数。'],
  largest: ['消得多', '优先选消除格数最多的一手，计入所有绣扣连动。'],
  mix: ['混合选路', '每一步有 55% 的概率选最短分支，余下随机。'],
  precise: ['熟练选路', '每一步有 80% 的概率选最短分支，余下随机。'],
};
type Mode = keyof typeof modes;
const packs = trips.map(t => t.legs.map(l => study(l)));
const choices = [-1, 0, 1];
const demo = Math.max(0, trips.findIndex(t => t.legs.length > 1));
const start = Number(location.hash.slice(1)) - 1;

function Lab({ art }: { art: Sprites }) {
  const [index, navigate] = useState(Number.isInteger(start) && trips[start] ? start : demo);
  const [leg, turn] = useState(0);
  const [delta, change] = useState(0);
  const [mode, setMode] = useState<Mode>('precise');
  const [retry, compare] = useState(false);
  const [form, edit] = useState(false);
  const [drafts, load] = useState<Record<string, LegSpec>>({});
  const trip = trips[index];
  const key = trip.spec.id + '/' + leg;
  const data = useMemo(() => trips.map((t, i) => t.legs.map((l, k) => {
    const spec = drafts[t.spec.id + '/' + k];
    if (!spec) return { l, stats: packs[i][k] };
    const revised = compileLeg(spec, l.name, l.bunny);
    return { l: revised, stats: study(revised) };
  })), [drafts]);
  const curves = useMemo(() => data.map(d => {
    let random = 1, forecast = 1;
    const parts = d.map(({ l, stats }) => {
      const cap = l.wind ? Math.max(1, l.wind + delta) : stats.longest;
      const normal = stats.pass(cap);
      const rates = retry ? withinThree(normal) : normal;
      random *= rates.random;
      forecast *= rates[mode];
      return { l, stats, cap, rates };
    });
    return { parts, random, forecast, possible: parts.every(s => s.cap >= s.stats.shortest) };
  }), [data, delta, mode, retry]);
  const selected = curves[index];
  const { l, stats, cap, rates } = selected.parts[leg];
  const forks = decisions(l, cap);
  const through = Math.min(10, curves.length);
  const run = curves.slice(0, through).reduce((p, c) => p * c.forecast, 1);
  const impossible = curves.filter(r => !r.possible).length;
  const caption = modes[mode][0];
  function pick(i: number) { navigate(i); turn(0); }
  function reset() { load({}); change(0); }

  return <main>
    <header>
      <div className="brand" style={{ backgroundImage: 'url(' + mark + ')' }} />
      <div><h1>固定盘试盘室</h1><p>历史存档　{trips.length} 关 · {allLegs.length} 段</p></div>
      <div className="bar">
        {(Object.keys(drafts).length > 0 || delta !== 0) && <button onClick={reset}>恢复原配</button>}
        <button className="primary" onClick={() => edit(true)}><SquarePen />编辑本段</button>
      </div>
    </header>

    <section className="card overview">
      <div className="topline">
        <h2>通过率</h2>
        <div className="switch" role="group" aria-label="每段尝试次数">
          <button aria-pressed={!retry} onClick={() => compare(false)}>首轮</button>
          <button aria-pressed={retry} onClick={() => compare(true)}>每段至多三次</button>
        </div>
        <div className="switch" role="group" aria-label="所有限手段的风羽调整">
          {choices.map((n, i) => <button key={n} aria-pressed={n === delta} onClick={() => change(n)}>
            {['少一羽', '原配', '多一羽'][i]}</button>)}
        </div>
        <select value={mode} aria-label="选路策略" onChange={e => setMode(e.target.value as Mode)}>
          {Object.entries(modes).map(([k, m]) => <option key={k} value={k}>{m[0]}</option>)}
        </select>
      </div>
      <Trend rates={curves.map(c => c.forecast)} baseline={curves.map(c => c.random)}
        number={index} select={pick} caption={caption} />
      <p className="note">
        <b className={impossible ? 'warning' : ''}>{impossible ? impossible + ' 关风羽不足' : '全部关卡可解'}</b>
        <b className="streak">前 {through} 关{retry ? '全部通过' : '零重试通关'} {pct(run)}</b>
        {modes[mode][1]} {retry ? '重试只重开本段，风羽不增加。' : '每段都一次通过才算成功。'}仅模拟独立选路。
      </p>
    </section>

    <div className="navigator">
      <div className="bar">
        <button disabled={!index} aria-label="上一关" onClick={() => pick(index - 1)}><ChevronLeft /></button>
        <select value={index} onChange={e => pick(+e.currentTarget.value)} aria-label="选择关卡">
          {trips.map(t => <option key={t.spec.id} value={t.index}>第 {t.index + 1} 关　{t.spec.name}</option>)}
        </select>
        <button disabled={index === trips.length - 1} aria-label="下一关" onClick={() => pick(index + 1)}><ChevronRight /></button>
      </div>
      {selected.parts.length > 1 && <div className="switch">
        {selected.parts.map((_, n) => <button key={n} onClick={() => turn(n)} aria-pressed={leg === n}>
          第 {n + 1} 段</button>)}
      </div>}
      <strong className="chapter">{drafts[key] ? '试排中 · ' : ''}{trip.chapter.title}</strong>
    </div>
    <div className="card stats">
      <div><span>本段手数</span><b>{stats.shortest}–{stats.longest}</b></div>
      <div><span>本段风羽</span><b className={cap < stats.shortest ? 'warning' : ''}>{l.wind ? cap : '不限'}</b></div>
      <div><span>可用首手</span><b>{stats.first.length}</b></div>
      <div><span>关键选择</span><b>{Number.isFinite(forks) ? forks : '—'}</b></div>
      <div><span>完整走法</span><b>{stats.paths}</b></div>
      <div><span>本段随机</span><b>{pct(rates.random)}</b></div>
      <div><span>本段{caption}</span><b>{pct(rates[mode])}</b></div>
      <div><span>整关{caption}</span><b>{pct(selected.forecast)}</b></div>
    </div>
    <Pond key={key + JSON.stringify(drafts[key])} art={art} l={l} cap={cap} />
    {form && <Editor spec={drafts[key] ?? trip.spec.legs[leg]} close={() => edit(false)}
      apply={spec => { load({ ...drafts, [key]: spec }); change(0); edit(false); }} />}
  </main>;
}

const root = createRoot(document.getElementById('lab')!);
materials().then(art => root.render(<Lab art={sprites(art)} />)).catch(() => root.render(<p>试盘美术载入失败，请重新构建。</p>));
