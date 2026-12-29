import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw, Undo2 } from 'lucide-react';
import { Journey } from '../../src/game/flight';
import { advise } from '../../src/game/hint';
import { items } from '../../src/game/items';
import { HZ } from '../../src/game/sand';
import type { Move } from '../../src/game/board';
import type { Flight } from '../../src/game/levels';
import { BoardPainter } from '../../src/view/board';
import { Gesture } from '../../src/view/gesture';
import type { Layout } from '../../src/view/layout';
import type { Sprites } from '../../src/view/sprites';
import { study } from '../difficulty';
import { cellNumber } from '../wet-run';

export const pct = (n: number) => n > 0 && n < .0001 ? '<0.01%' : (100 * n).toFixed(n > 0 && n < .01 ? 2 : 1) + '%';
const field = (l: Flight) => ({
  width: l.width + 2, height: l.height + 2.1, x: 1, y: .54, unit: 1,
  short: false, flush: false, trim: 0, level: l,
}) satisfies Layout;

/** 画面和手势复用同一套游戏对象。允许走完超过预算的分支，仅在试盘栏里记下欠风。 */
function setup(l: Flight, art: Sprites, prefix: Move[]) {
  const view = new BoardPainter(art, matchMedia('(prefers-reduced-motion: reduce)').matches);
  const layout = field(l);
  const game = new Journey({ ...l, wind: undefined, demonstrate: false },
    { burst: view.burst, spill: view.spill });
  const input = new Gesture(game, () => {});
  // 正式游戏出砂后封住输入。试盘用已走过的前缀重开，允许从终点回退比较另一个分支。
  for (const m of prefix) {
    game.trySwap(m.a, m.b);
    for (let t = 0; t < HZ * 12 && (game.swap || !game.sand.settled); t++) game.step();
  }
  view.clear();
  return { view, layout, game, input, played: prefix.slice() };
}

interface Props {
  l: Flight;
  art: Sprites;
  cap: number;
}

export function Pond({ l, art, cap }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [prefix, reset] = useState<Move[]>([]);
  const [focus, explore] = useState<Move>();
  const [stamp, refresh] = useState('');
  const { view, layout, game: g, input, played } = useMemo(() => setup(l, art, prefix), [l, art, prefix]);
  const ready = g.playable;
  const board = g.board;
  const left = cap - g.turns;
  const budget = l.wind ? left : Infinity;
  const options = useMemo(() => advise(l, board).choices.map(m => {
    const stats = study(l, m.after);
    return { m, stats, best: 1 + stats.shortest };
  }).sort((a, b) => a.best - b.best || a.m.a - b.m.a), [board, l]);

  function replay() { reset([]); explore(undefined); }
  function rewind() {
    if (g.swap || !played.length) return;
    if (g.leaving || g.outcome) {
      reset(played.slice(0, -1));
      explore(undefined);
      return;
    }
    if (!g.canUndo) return;
    played.pop();
    input.cancel();
    view.clear();
    g.undo();
    explore(undefined);
    refresh(g.board);
  }

  useLayoutEffect(() => {
    const el = canvas.current!;
    const ctx = el.getContext('2d')!;
    const unit = 134;
    el.style.setProperty('--pond-width', 410 * layout.width / layout.height + 'px');
    el.width = Math.ceil(layout.width * unit);
    el.height = Math.ceil(layout.height * unit);
    let raf = 0, last = 0, debt = 0, lastKey = '';
    function draw(t: number) {
      if (!document.hidden) {
        debt += last ? Math.min(.2, (t - last) / 1000) : 0;
        last = t;
        while (debt >= 1 / HZ) {
          debt -= 1 / HZ;
          const m = g.swap?.match;
          g.step();
          if (m && !g.swap) played.push(m);
          if (input.active || g.idle > 2.8) g.interrupt();
          view.step(1 / HZ);
        }
        const key = g.board + '/' + g.turns + '/' + g.playable + '/' + g.sand.escaped;
        if (lastKey !== key) { refresh(key); lastKey = key; }
        ctx.save();
        ctx.clearRect(0, 0, el.width, el.height);
        ctx.scale(unit, unit);
        ctx.translate(layout.x, layout.y);
        view.draw(ctx, g, input, debt * HZ, unit, 0);
        ctx.restore();
      } else last = 0;
      raf = requestAnimationFrame(draw);
    }
    function cancel(e: PointerEvent) { input.cancel(e.pointerId); }
    function pointer(e: PointerEvent) {
      if (!e.isPrimary) return;
      const box = el.getBoundingClientRect();
      const x = (e.clientX - box.left) * layout.width / box.width;
      const y = (e.clientY - box.top) * layout.height / box.height;
      if (e.type === 'pointerdown' && e.button === 0) {
        explore(undefined);
        input.preview = undefined;
        if (input.down(e.pointerId, x, y, layout)) el.setPointerCapture(e.pointerId);
      } else if (e.type === 'pointermove') input.move(e.pointerId, x, y, layout);
      else if (e.type === 'pointerup') input.up(e.pointerId, x, y, layout);
    }
    const actions = ['pointerdown', 'pointermove', 'pointerup'] as const;
    for (const key of actions) el.addEventListener(key, pointer);
    el.addEventListener('pointercancel', cancel);
    el.addEventListener('lostpointercapture', cancel);
    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      for (const key of actions) el.removeEventListener(key, pointer);
      el.removeEventListener('pointercancel', cancel);
      el.removeEventListener('lostpointercapture', cancel);
    };
  }, [view, g, input, layout, played]);

  useEffect(() => {
    if (!input.active) input.preview = ready ? focus : undefined;
  }, [input, focus, ready]);

  function tryMove(m: Move) {
    input.cancel();
    input.preview = undefined;
    explore(undefined);
    g.trySwap(m.a, m.b);
    refresh(stamp + '!');
  }

  const stopped = budget < g.advice.length;
  const needed = stopped && Number.isFinite(g.advice.length) ? g.advice.length - budget : 0;
  return <div className="experiment">
    <section className="card table-top">
      <div className="topline">
        <h3>试走 {g.turns} 手</h3>
        <div className="bar">
          <button className="quiet" disabled={!!g.swap || !played.length} onClick={rewind}><Undo2 />退一步</button>
          <button className="quiet" onClick={replay}><RotateCcw />重开</button>
        </div>
      </div>
      <div className="playfield">
        <canvas aria-label="试盘，可直接拖动绣片或点击右侧走法" ref={canvas} />
      </div>
      <div className={'progress' + (stopped ? ' warning' : '')} role="status">
        <span>{g.outcome ? '已出砂 ' + g.sand.escaped + ' 粒' :
          g.leaving ? '已接通，等待出砂' : '最少还需 ' + g.advice.length + ' 手'}</span>
        <b>{stopped ? '至少缺 ' + needed + ' 羽' : l.wind ? '剩 ' + left + ' 羽' : '不限风羽'}</b>
      </div>
    </section>
    <section className="card options">
      <div className="topline">
        <h3>{g.outcome ? '这一段已走通' : g.leaving ? '正在出砂' : '下一手'}</h3>
        <span className="minor">{options.length ? options.length + ' 种交换' : ''}</span>
      </div>
      <div className="readout">
        {options.length > 0 ? <>
          <div className="option head"><span>行列</span><span>连动</span><span>消除</span><span>最少</span><span>随后随机</span></div>
          {options.map(({ m, stats, best }) => {
            const costs = best > budget;
            const names = m.fired?.filter(f => f.extra.length).map(f => items[f.item].name) ?? [];
            return <button key={board + '-' + m.a + '-' + m.b} className={'option' + (costs ? ' costly' : '')}
              disabled={!ready} onClick={() => tryMove(m)} onFocus={() => explore(m)} onBlur={() => explore(undefined)}
              onMouseEnter={() => explore(m)} onMouseLeave={() => explore(undefined)}>
              <b>{cellNumber(l, m.a)} → {cellNumber(l, m.b)}</b>
              <span>{names.length ? names.join(' · ') : '—'}</span>
              <span>{m.cleared.length} 格</span><strong>{best} 手</strong>
              <span>{pct(stats.pass(budget - 1).random)}</span>
            </button>;
          })}
        </> : <div className="landed">
          <strong>{stopped ? '超出风羽预算' : '路线畅通'}</strong>
          <p>走了 {g.turns} 手，最短 {g.shortest} 手。</p>
          <button onClick={replay}>再试一条路线</button>
        </div>}
      </div>
      <p className="note">悬停看范围，点一行或直接划动棋盘。左上角的绣片是 11，向右是 12，向下是 21。最少手数含当前交换。</p>
      <p className="note">末列表示先走这一手，余下各手随机选择合法交换，本段在预算内完成的概率。试盘允许超支，不写入游戏存档。</p>
    </section>
  </div>;
}
