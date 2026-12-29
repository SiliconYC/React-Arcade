import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { GameDock, GameIcon, type DockActions } from '@arcade/game-ui';
import { Lightbulb, Undo2 } from 'lucide-react';
import { narration } from './game/feedback';
import type { Arrival } from './game/flight';
import type { Encounter } from './game/lessons';
import { trips, type Flight } from './game/levels';
import type { Pair } from './game/spec';
import type { Sprites } from './view/sprites';
import { Scene } from './view/scene';
import { sound } from './audio';

type Props = {
  index: number;
  leg: number;
  bonus: number;
  sprites: Sprites;
  muted: boolean;
  paused: boolean;
  onMute: () => void;
  onPause: () => void;
  onEncounter?: (event: Encounter) => boolean;
  onRescue: (result: Arrival) => void;
  onFinish: (part: Arrival) => void;
  onDock: (stranded: boolean, deficit?: { left: number; need: number }) => void;
  trial?: {
    level: Flight;
    onOpening: (pair: Pair) => void;
    header: (turns: number, busy: boolean, shortfall: number, watch: (pair: Pair) => void) => ReactNode;
  };
  onReplay: () => void;
};

function report(scene: Scene, trial: boolean) {
  const { game } = scene;
  return {
    canUndo: game.canUndo, canSuggest: game.canSuggest,
    exact: !!game.level.pocket && game.remaining > 1 && game.remaining === game.advice.length,
    turns: game.turns, busy: !!game.swap, remaining: game.remaining, exhausted: game.exhausted,
    finishing: !game.playable && !game.swap, rescued: !!game.outcome,
    message: narration(game, scene.input.selected, trial), shortfall: game.shortfall,
    hint: game.manualHint, nudge: game.nudge && !scene.input.active,
  };
}

type Hud = ReturnType<typeof report>;

export function FlightView(props: Props) {
  const { sprites, index, paused, muted, onMute, onReplay, onPause } = props;
  const { leg, bonus } = props;
  const trip = trips[index];
  const level = props.trial?.level ?? trip.legs[leg];
  const finalLeg = !!props.trial || leg + 1 === trip.legs.length;
  const canvas = useRef<HTMLCanvasElement>(null);
  const active = useRef<Scene | null>(null);
  const args = useRef(props);
  args.current = props;
  const [hud, setHud] = useState<Hud>();

  useLayoutEffect(() => {
    const el = canvas.current!;
    const stage = el.parentElement!;
    const isle = el.closest('main')!;
    const scene = active.current = new Scene(el, sprites, level, index, bonus, !!args.current.trial);
    let frame = 0, prior = 0;
    let saved = false, sent = false;
    let last = '';
    const sync = () => {
      const info = report(scene, !!args.current.trial);
      const serial = JSON.stringify(info);
      if (serial !== last) {
        setHud(info);
        const move = scene.game.swap;
        if (args.current.trial && !info.turns && move?.match && move.a >= 0 && !move.fall)
          args.current.trial.onOpening([move.a, move.b]);
        last = serial;
        isle.style.setProperty('--rise', info.rescued ? '4.1%' : '0%');
      }
    };
    function render(t: number) {
      if (sent) return;
      if (!document.hidden && !args.current.paused) {
        scene.step(prior ? (t - prior) / 1000 : 0, args.current.onEncounter);
        prior = t;
        sync();
        // 首粒出袋即记录。升空动画只推迟弹窗，不能让玩家在动画中离开时丢掉进度。
        if (scene.game.outcome && !saved) {
          saved = true;
          args.current.onRescue(scene.game.arrival);
        }
        if (scene.game.docked && scene.game.dockAge > (scene.game.headwind ? .86 : .42)) {
          sent = true;
          const { remaining, headwind, advice } = scene.game;
          args.current.onDock(scene.game.stranded, headwind ? {
            left: remaining,
            need: Number.isFinite(advice.length) ? advice.length : Math.max(remaining + 1, level.wind! + 2 - scene.game.turns),
          } : undefined);
          return;
        }
        if (scene.game.outcome && scene.game.finishAge > (finalLeg ? 1.92 : 1.33)) {
          sent = true;
          args.current.onFinish(scene.game.arrival);
          return;
        }
      } else prior = 0;
      frame = requestAnimationFrame(render);
    }
    function wakePause() {
      scene.input.cancel();
      prior = 0;
      if (scene.game.started && scene.game.playable && !args.current.paused) args.current.onPause();
    }
    function visibility() {
      if (document.hidden) wakePause();
      prior = 0;
    }
    // 棋盘只靠 Pointer Events 操作。阻止快速划动启动浏览器惯性滚动，
    // 否则下一次点工具栏可能只停掉滚动，收不到 click。
    function touchBoard(e: TouchEvent) {
      if (e.cancelable) e.preventDefault();
    }
    // 挂载当帧就同步可点击范围和 HUD，后台切回或慢设备不必等首次尺寸通知。
    const fit = () => {
      scene.resize();
      const m = scene.layout;
      stage.style.setProperty('--cell', m.unit + 'px');
      stage.style.setProperty('--edge-x', m.x + 'px');
      stage.style.setProperty('--edge-y', m.y + 'px');
      stage.classList.toggle('wide-play', m.short);
    };
    const resize = new ResizeObserver(fit);
    fit();
    resize.observe(stage);
    sync();
    args.current.onEncounter?.({ kind: 'opening', board: level.board, pins: level.pins });
    frame = requestAnimationFrame(render);
    el.addEventListener('touchstart', touchBoard, { passive: false });
    window.addEventListener('blur', wakePause);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      cancelAnimationFrame(frame);
      active.current = null;
      isle.style.removeProperty('--rise');
      el.removeEventListener('touchstart', touchBoard);
      window.removeEventListener('blur', wakePause);
      document.removeEventListener('visibilitychange', visibility);
      resize.disconnect();
    };
  }, [sprites, level, index, bonus, finalLeg]);

  useEffect(() => {
    if (paused) active.current?.input.cancel();
    function key(e: KeyboardEvent) {
      const scene = active.current;
      if (paused || !scene || scene.game.outcome || scene.game.leaving || scene.game.exhausted || e.altKey || e.metaKey || e.ctrlKey) return;
      if (e.key === 'Escape' || e.key.toLowerCase() === 'p') {
        if (!e.repeat) onPause();
      } else if (e.key.toLowerCase() === 'h') hint();
      else if (e.key.toLowerCase() === 'z') undo();
      else if (e.key.toLowerCase() === 'r') onReplay();
      else if (e.target instanceof HTMLButtonElement && [' ', 'Enter'].includes(e.key)) return;
      else if (scene.input.key(e.key)) {
        canvas.current?.focus({ preventScroll: true });
      } else return;
      e.preventDefault();
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  }, [paused, onPause, onReplay]);

  function watch([a, b]: Pair) {
    const scene = active.current;
    if (!scene) return;
    scene.input.cancel();
    scene.game.demonstrate(a, b);
  }
  function hint() {
    const scene = active.current;
    if (!scene) return;
    scene.input.cancel();
    scene.game.suggest();
  }
  function undo() { active.current?.undo(); }
  const pointer = (phase: 'down' | 'move' | 'up') => (e: PointerEvent<HTMLCanvasElement>) => {
    const node = e.currentTarget;
    const scene = active.current;
    if (paused || !scene || !e.isPrimary || (phase === 'down' && e.button !== 0)) return;
    if (phase !== 'down' && !scene.input.active) return;
    const rect = node.getBoundingClientRect();
    const x = e.clientX - rect.left, y = e.clientY - rect.top;
    if (phase === 'down') {
      const m = scene.layout;
      const offset = scene.offsetY;
      const visible = offset ? { ...m, y: m.y + offset * m.unit } : m;
      if (scene.input.down(e.pointerId, x, y, visible)) node.setPointerCapture(e.pointerId);
    } else scene.input[phase](e.pointerId, x, y, scene.layout);
  };
  function cancel(e: PointerEvent<HTMLCanvasElement>) { active.current?.input.cancel(e.pointerId); }

  const actions: DockActions = [
    { label: leg > 0 ? '重玩本段' : '重玩本关', icon: <GameIcon name="repeat" />, onClick: onReplay },
    { label: '撤回一步', icon: <Undo2 />, disabled: !hud?.canUndo, onClick: undo },
    { label: '提示', icon: <Lightbulb />, onClick: hint, disabled: !hud?.canSuggest, pressed: hud?.hint,
      primary: hud?.canSuggest && (level.hints !== 'request' || hud.hint || hud.nudge) },
    { label: muted ? '打开声音' : '关闭声音', icon: <GameIcon name={muted ? 'audioOff' : 'audioOn'} />, onClick: onMute },
    { label: '暂停游戏', icon: <GameIcon name="pause" />, onClick: onPause },
  ];

  return <section inert={paused} data-level={index + 1} data-leg={leg + 1} data-flow={level.pocket?.flow} className={'flight scene-in' + (level.wind ? ' voyage' : '') + (level.height >= 5 || props.trial ? ' deep' : '') + (hud?.finishing ? ' finishing' : '')} aria-label={level.name}>
    {props.trial?.header(hud?.turns ?? 0, !!hud?.busy, hud?.shortfall ?? 0, watch)}
    <div className="stage">
      <canvas tabIndex={0} ref={canvas} aria-busy={hud?.busy} aria-disabled={hud?.finishing}
        onPointerDown={pointer('down')} onPointerMove={pointer('move')} onPointerUp={pointer('up')}
        onPointerCancel={cancel} onLostPointerCapture={cancel}
        onContextMenu={e => e.preventDefault()}
        aria-label={'第' + (index + 1) + '关，' + level.name + '。上下左右推一格，或点两枚相邻绣片。' +
          (level.pocket ? '三连后' + ({down: '下落', left: '向左靠', right: '向右靠', out: '向两边靠'})[level.pocket.flow]
            + '，四连清线，田字飞星，五连清同色，交叉拆周围。' :
            level.falling ? '三连下落，四连清一行或一列，田字飞星。' : '横竖三连松扣。') + '星砂出袋' +
          (level.wind ? '飞往下一站，本段有' + (level.wind + bonus) + '手' +
            (level.pocket && level.pins.some(p => p.item !== 'bloom') ? '。绣扣跟着绣片移动，消掉绣片时发动' : '') +
            (level.board.includes('B') ? '。繁星花向邻格推一格，炸开落点周围' : '') : '就能救出' + level.bunny) + '。方向键和回车选择，H 提示，Z 撤回，Esc 暂停。'} />
      {!props.trial && <div className="level-tag fabric" aria-hidden="true">{index + 1}
        {trip.legs.length > 1 && <div className="legs">
          {trip.legs.map((_, k) => <i key={k} className={k < leg ? 'past' : k === leg ? 'active' : ''} />)}
        </div>}
      </div>}
      {level.wind && hud && <div className={'wind-tag fabric' + (hud.remaining <= 1 ? ' last' : hud.exact ? ' tight' : '')}
        aria-label={'第' + (leg + 1) + '段，共' + trip.legs.length + '段，还剩' + hud.remaining + '手' + (hud.exact ? '，需要每一步都走对' : '')}>
        <span className="feather" /><strong key={hud.remaining}>{hud.remaining}</strong>
        {!props.trial && hud.shortfall > 0 && <span className="shortfall" aria-hidden="true">{Number.isFinite(hud.shortfall) ? '还差 ' + hud.shortfall + ' 羽' : '风不够了'}</span>}
        <div className="wind-pips" aria-hidden="true">{Array.from({ length: level.wind + bonus }, (_, k) =>
          <i key={k} className={k < hud.remaining ? k >= level.wind! ? 'borrowed' : 'full' : ''} />)}</div>
      </div>}
      <div className="narration" aria-live="polite">{hud?.message}</div>
    </div>
    {!paused && !hud?.finishing && <div className={hud?.nudge ? 'tools nudge' : 'tools'}><GameDock actions={actions} /></div>}
  </section>;
}
