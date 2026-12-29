import { useEffect, useRef, useState } from 'react';
import { GameIcon, Panel } from '@arcade/game-ui';
import { ArrowDownToLine, ChevronDown, ChevronRight, Grid2X2, Pin, Play, Repeat2, RotateCcw } from 'lucide-react';
import { Sky, useSoundWake } from './App';
import { Illustration } from './Book';
import { FlightView } from './FlightView';
import { sound } from './audio';
import { move } from './game/board';
import { trips } from './game/levels';
import { chooseSample, makeSamples, type Rule, type Sample } from './game/samples';
import type { Pair } from './game/spec';
import { readBook } from './progress';
import type { Sprites } from './view/sprites';

type Cover = 'pause' | 'win' | 'dock' | 'stuck' | null;
const names: Record<Rule, string> = { fixed: '固定', fall: '下落' };

function Album({ samples, sample, choose, close }: {
  samples: Sample[];
  sample: Sample;
  choose: (s: Sample) => void;
  close: () => void;
}) {
  return <Panel title="选一盘" onClose={close}>
    <div className="swatches">
      {samples.map(item => {
        const [sheet, slot] = trips[item.index].spec.photo;
        return <button key={item.label} className={'fabric' + (item === sample ? ' leaf' : '')}
          onClick={() => choose(item)} aria-current={item === sample ? 'true' : undefined}>
          <Illustration sheet={sheet} slot={slot} alt="" />
          <span><b>{item.label}</b>{item.title}</span>
        </button>;
      })}
    </div>
  </Panel>;
}

/** 只读主线的声音偏好。试盘直接选段，不读写续关、风羽奖励或相册。 */
export function Compare({ sprites }: { sprites: Sprites }) {
  const [query] = useState(() => new URLSearchParams(location.search));
  const [samples] = useState(makeSamples);
  const [sample, select] = useState(() => chooseSample(samples, query));
  const [rule, setRule] = useState<Rule>(() => query.get('mode') === 'fixed' ? 'fixed' : 'fall');
  const [round, restart] = useState(0);
  const [cover, show] = useState<Cover>(null);
  const [album, open] = useState(false);
  const [muted, mute] = useState(() => readBook().muted);
  const [steps, setSteps] = useState(0);
  const opening = useRef<Pair | undefined>(undefined);
  const [repeat, keep] = useState<Pair>();
  const { index, leg, label } = sample;
  const trip = trips[index];
  const [sheet, slot, alt] = trip.spec.photo;
  const other = rule === 'fall' ? 'fixed' : 'fall';
  const next = samples[(samples.indexOf(sample) + 1) % samples.length];
  const paused = !!cover || album;
  const win = cover === 'win';

  useSoundWake(true);
  useEffect(() => { sound.mute(muted); }, [muted]);
  useEffect(() => { sound.pause(paused); }, [paused]);
  useEffect(() => {
    document.title = '星砂救援 · ' + label + ' · ' + names[rule];
    if (location.protocol === 'file:') return;
    const url = new URL(location.href);
    url.searchParams.set('compare', String(index + 1));
    url.searchParams.set('leg', String(leg + 1));
    url.searchParams.set('mode', rule);
    history.replaceState(null, '', url);
  }, [index, leg, label, rule]);

  function start(item: Sample, mode = rule) {
    sound.play('click');
    const first = opening.current ?? repeat;
    // 只复现两边都允许的交换。例如纯田字在固定版不能成线，保留该盘自己的演示。
    keep(item === sample && mode !== rule && first && move(item.fixed.board, ...first) ? first : undefined);
    opening.current = undefined;
    setRule(mode);
    select(item);
    restart(n => n + 1);
    open(false);
    show(null);
  }

  const reset = () => start(sample);
  const flip = () => start(sample, other);
  const choose = () => open(true);
  const resume = () => show(null);

  function header(turns: number, busy: boolean, shortfall: number, watch: (p: Pair) => void) {
    return <header className="trial-bar">
      <button className="fabric choose-sample" aria-label={'选关，当前第' + (index + 1) + '关第' + (leg + 1) + '段'}
        aria-haspopup="dialog" onClick={choose}>{label}<ChevronDown /></button>
      <div role="group" aria-label="消除方式" className="rule-switch">
        {(['fixed', 'fall'] as const).map(mode =>
          <button key={mode} className={'fabric' + (mode === rule ? ' leaf' : '')} aria-pressed={mode === rule}
            onClick={() => { if (mode !== rule) start(sample, mode); }}>
            {mode === 'fixed' ? <Pin /> : <ArrowDownToLine />}{names[mode]}
          </button>)}
      </div>
      {turns ? <output className="fabric hand-count">
        {shortfall ? '还差 ' + shortfall + ' 羽' : '已走 ' + turns + ' 手'}
      </output> :
        <button className="fabric watch" disabled={busy} onClick={() => watch(repeat ?? sample.opening[rule])}>
          {repeat ? <Repeat2 /> : <Play fill="currentColor" />}{repeat ? '同一手' : '看一手'}
        </button>}
    </header>;
  }

  return <main className="isle compare" data-rule={rule}>
    <Sky sky={trip.sky} />
    <FlightView key={round} index={index} leg={leg} bonus={0} sprites={sprites} paused={paused}
      muted={muted} onMute={() => { sound.mute(!muted); if (muted) sound.wake(); mute(!muted); }}
      onPause={() => show('pause')} onReplay={reset} onRescue={r => setSteps(r.turns)}
      onFinish={() => show('win')} onDock={stuck => show(stuck ? 'stuck' : 'dock')}
      trial={{ level: sample[rule], header, onOpening: pair => { opening.current = pair; } }} />

    {album && <Album samples={samples} sample={sample} choose={item => start(item)} close={() => open(false)} />}
    {!album && cover === 'pause' && <Panel title="歇一会儿" onClose={resume}>
      <div className="rosette" aria-hidden="true"><span className="flower" /></div>
      <button className="fabric leaf panel-action" onClick={resume}><Play fill="currentColor" />继续游戏</button>
      <div className="actions">
        <button className="fabric" onClick={flip}><Repeat2 />换{names[other]}</button>
        <button className="fabric" onClick={choose}><Grid2X2 />选关</button>
        <button className="fabric" onClick={() => { location.search = '?campaign=1'; }}><GameIcon name="home" />主线</button>
      </div>
    </Panel>}

    {!album && cover && cover !== 'pause' && <Panel title={win ? '星砂出袋啦' : cover === 'stuck' ? '没组合啦' : '风停啦'}>
      <div className="trial-result">
        {win ? <div className="snapshot"><Illustration sheet={sheet} slot={slot} alt={alt} />
          <span className="fabric">{names[rule]} · {steps} 手</span></div> : <div className="dozing-cloud" aria-hidden="true" />}
        <div>
          <button className="fabric leaf panel-action" onClick={win ? () => start(next) : reset}>
            {win ? <>{next.index === index ? '下一段' : '下一盘'}<ChevronRight /></> : <><RotateCcw />再试一次</>}
          </button>
          <div className="actions">
            <button className="fabric" onClick={flip}><Repeat2 />换{names[other]}</button>
            {win && <button className="fabric" onClick={reset}><RotateCcw />重玩</button>}
            <button className="fabric" onClick={choose}><Grid2X2 />选关</button>
          </div>
        </div>
      </div>
    </Panel>}
  </main>;
}
