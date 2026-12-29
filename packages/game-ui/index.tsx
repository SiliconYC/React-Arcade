import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ArrowLeft, ArrowRight, ArrowDownToLine, BookOpen, Check, ChevronDown, ChevronLeft,
  ChevronRight, Crosshair, Grid2X2, House, Pause, Play, RotateCcw, RotateCw, Trophy,
  Undo2, Volume2, VolumeX, X,
} from 'lucide-react';
import './ui.css';
import './play.css';
import './glass.css';

export { GameDock, type DockAction, type DockActions } from './GameDock';
export { installTouchGuards } from './touch';

// 从百川独立导出与 GitHub Pages 的游戏页都回到同一发布目录的首页。
function lobby() {
  return location.pathname.includes('/content/docs/games/') ? '../../../../../' : '../../../';
}

type Result = 'victory' | 'paused' | 'defeat';

export function formatDuration(seconds: number) {
  const total = Math.max(0, Math.floor(seconds));
  return [Math.floor(total / 60), total % 60].map(n => String(n).padStart(2, '0')).join(':');
}

const icons = {
  audioOff: VolumeX, audioOn: Volume2, pause: Pause, repeat: RotateCcw, play: Play,
  cross: X, menuGrid: Grid2X2, home: House, return: Undo2, target: Crosshair,
  left: ChevronLeft, right: ChevronRight, down: ChevronDown, drop: ArrowDownToLine,
  rotate: RotateCw, advance: ArrowRight,
};

export function GameIcon({ name }: { name: keyof typeof icons }) {
  const Icon = icons[name];
  return <Icon aria-hidden="true" fill={name === 'play' || name === 'pause' ? 'currentColor' : 'none'} />;
}

type Action = () => void;
type AudioProps = { muted: boolean; onSound: Action };
type MenuProps = AudioProps & { level: string; onLevels: Action };

function SoundButton({ muted, onSound }: AudioProps) {
  return (
    <button className="ui-icon" aria-label={muted ? '开启音效' : '关闭音效'} onClick={onSound}>
      <GameIcon name={muted ? "audioOff" : "audioOn"} />
    </button>
  );
}

type StartProps = MenuProps & {
  title: string;
  cover: string;
  rules: string[];
  completed: number;
  total: number;
  onStart: Action;
  onCustom?: Action;
};

export function StartScreen(props: StartProps) {
  return (
    <section className="ui-start" aria-label={props.title + '开始画面'}>
      <div className="ui-intro">
        <div className="ui-hero">
          <img src={props.cover} alt="" />
          <a href={lobby()}><ArrowLeft /> 每日玩</a>
          <SoundButton {...props} />
        </div>
        <div className="ui-copy">
          <div className="ui-heading">
            <h1>{props.title}</h1>
            <span>已通关 {props.completed} / {props.total}</span>
          </div>
          <ul>{props.rules.map(rule => <li key={rule}>{rule}</li>)}</ul>
          <p className="ui-level">{props.level}</p>
          <button className="ui-btn primary" data-start="true" onClick={props.onStart}><GameIcon name="play" />开始游戏</button>
          <div className="ui-row">
            <button className="ui-btn" onClick={props.onLevels}><GameIcon name="menuGrid" />选择关卡</button>
            {props.onCustom && <button className="ui-btn" onClick={props.onCustom}>自定义关卡</button>}
          </div>
        </div>
      </div>
    </section>
  );
}

export function Panel({ title, onClose, children, result, wide = false }: {
  title: string; onClose?: Action; children: ReactNode; wide?: boolean; result?: Result;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} data-result={result} aria-label={title} className={wide ? 'ui-panel wide' : 'ui-panel'}
      onCancel={e => { e.preventDefault(); onClose?.(); }}>
      {result === 'victory' && <div aria-hidden="true" className="shards">{Array.from({ length: 16 }, (_, i) => <i key={i} />)}</div>}
      <div className="ui-heading">
        <h2>{title}</h2>
        {onClose && !result && <button className="ui-icon" aria-label="关闭" onClick={onClose}><GameIcon name="cross" /></button>}
      </div>
      {children}
    </dialog>
  );
}

type StatusProps = MenuProps & {
  state: Result;
  stats: Record<string, string | number>;
  tip?: string;
  onResume?: Action;
  onRestart: Action;
  onNext?: Action;
};

export function StatusPanel(props: StatusProps) {
  const { state, onResume, onRestart, onNext, onLevels } = props;
  const paused = state === 'paused';
  const won = state === 'victory';
  const title = paused ? '游戏暂停' : won ? '关卡通过' : '挑战失败';
  return (
    <Panel result={state} title={title} onClose={onResume}>
      <p className="ui-level">{props.level}</p>
      <div className="ui-finish">
        <dl className="ui-stats">
          {Object.entries(props.stats).map(([label, value]) =>
            <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
        </dl>
        {props.tip && <p className="ui-tip">{props.tip}</p>}
        <div className="ui-choices">
          <button onClick={onLevels}><GameIcon name="menuGrid" />选择关卡</button>
          <button className="advance" onClick={paused ? onResume : onNext ?? onRestart}>
            {paused ? <><GameIcon name="play" />继续游戏</>
              : onNext ? <>下一关<GameIcon name="advance" /></> : <><GameIcon name="repeat" />重玩本关</>}
          </button>
          {(paused || onNext) && <button onClick={onRestart}><GameIcon name="repeat" />重玩本关</button>}
        </div>
      </div>
      <div className="ui-tail">
        <a href={lobby()}><GameIcon name="home" />返回大厅</a>
        <SoundButton {...props} />
        {won && onResume && <button className="ui-icon" aria-label="查看魔方" onClick={onResume}><GameIcon name="cross" /></button>}
      </div>
    </Panel>
  );
}

interface Level {
  id: string;
  name: string;
  group: string;
  detail: ReactNode;
  record?: string;
  cleared: boolean;
  current: boolean;
  onSelect: Action;
}

export function LevelPicker({ levels, onClose, children }: {
  levels: Level[]; onClose: Action; children?: ReactNode;
}) {
  const [group, setGroup] = useState('全部');
  const groups = ['全部', ...new Set(levels.map(l => l.group))];
  return (
    <Panel title="选择关卡" onClose={onClose} wide>
      <div className="ui-tabs">
        {groups.map(g => <button key={g} aria-pressed={group === g} onClick={() => setGroup(g)}>{g}</button>)}
      </div>
      <div key={group} className="ui-list">
        {levels.filter(l => group === '全部' || group === l.group).map(l => (
          <button key={l.id} data-testid={'select-level-' + l.id} aria-current={l.current} onClick={l.onSelect}>
            <strong>第 {l.id} 关 · {l.name}</strong>
            {l.cleared && <Check aria-label="已通关" />}
            <span>{l.detail}</span>
            {l.record && <span>{l.record}</span>}
          </button>
        ))}
      </div>
      {children}
    </Panel>
  );
}

export function LevelTitle({ id, name }: { id?: string | number; name: string }) {
  return <h1>{id != null && <b>{String(id).padStart(2, '0')}</b>}{name}</h1>;
}

export function GameActions(props: AudioProps & { onPause: Action; onRestart: Action; onResult?: Action }) {
  return (
    <div className="ui-tools">
      {props.onResult && <button aria-label="查看结算" onClick={props.onResult}><Trophy /></button>}
      <SoundButton {...props} />
      <button aria-label="重玩本关" onClick={props.onRestart}><GameIcon name="repeat" /></button>
      <button aria-label="暂停游戏" onClick={props.onPause}><GameIcon name="pause" /></button>
    </div>
  );
}

export function ControlsHint({ children }: { children: ReactNode }) {
  return <p className="ui-hint"><BookOpen />{children}</p>;
}
