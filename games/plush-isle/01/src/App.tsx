import { useEffect, useState } from 'react';
import { GameIcon, Panel, lobby } from '@arcade/game-ui';
import { BookOpen, ChevronRight, Gift, Grid2X2, Play, RotateCcw, Ribbon, Route } from 'lucide-react';
import { files } from './art';
import type { Sprites } from './view/sprites';
import { sound } from './audio';
import { chapters, trips } from './game/levels';
import { Charm, Shelf, Stars } from './Shelf';
import { items } from './game/items';
import { rewardsOf } from './library';
import { readStop, saveStop } from './stops';
import type { Arrival } from './game/flight';
import { Book, Illustration } from './Book';
import { FlightView } from './FlightView';
import { Guide, GuideButton, GuideCabinet, useGuide } from './Guide';
import { combine, grade, mergeRescues, readBook, record, watchBook, writeBook } from './progress';

export function useSoundWake(resume: boolean) {
  useEffect(() => {
    const wake = () => sound.wake();
    const hidden = () => { if (document.hidden) sound.hide(); else if (resume) sound.wake(); };
    document.addEventListener('visibilitychange', hidden);
    window.addEventListener('pointerdown', wake, true);
    window.addEventListener('keydown', wake, true);
    return () => {
      document.removeEventListener('visibilitychange', hidden);
      window.removeEventListener('pointerdown', wake, true);
      window.removeEventListener('keydown', wake, true);
    };
  }, [resume]);
}

export function Sky({ sky }: { sky: string }) {
  return <div className="sky" aria-hidden="true">
    <div className="distance" style={{ transform: 'translate3d(0,var(--rise,0%),0)' }}>
      <div className="evening" style={{ opacity: sky === 'evening' ? 1 : 0 }} />
      {sky !== 'sky' && sky !== 'evening' &&
        <picture className="painted-sky" key={sky}>
          <source media="(max-aspect-ratio: 4/5)" srcSet={files[sky + '-tall'] ?? files[sky]} />
          <img src={files[sky]} alt="" />
        </picture>}
    </div>
    <div className="sun" />
    {Array.from({ length: 24 }, (_, i) => <i className="spark" key={i} style={{
      top: (7 + i * 43.68 % 85) + '%', left: (1 + i * 31.892 % 98) + '%',
      animationDelay: -i * .716 + 's', animationDuration: (5.7 + i % 7) + 's',
      width: (i % 4 === 1 ? 11 : 4) + 'px',
    }} />)}
  </div>;
}

type Mode = 'home' | 'comic' | 'play';
type Cover = 'pause' | 'result' | 'dock' | 'prize' | 'gift' | null;
const search = new URLSearchParams(location.search);
const initial = Number(search.get('level')) - 1;
const direct = Number.isInteger(initial) && initial >= 0 && initial < trips.length;
const chapter = chapters[Number(search.get('chapter')) - 1];
const starting = direct ? initial : Math.max(0, trips.findIndex(t => t.chapter === chapter));
const opening = !direct && chapter ? trips[starting].spec.entry : undefined;

// Panel 打开原生 dialog 时先选中下一趟。照片上的新绣扣仍可用 Tab 和触屏查看。
function firstAction(node: HTMLButtonElement | null) {
  if (node) node.autofocus = true;
}

function RouteNote({ index, run }: { index: number; run: Arrival }) {
  const { spec, legs } = trips[index];
  if (spec.feature === 'relay') return <div className={'trip ' + (run.relay ? 'ribbon' : '')}>
    <Ribbon />{run.relay ? '双轮连动' : '分段起飞'}
  </div>;
  if (!legs[0].wind && spec.feature !== 'turns') return null;
  const best = run.turns === run.shortest && !run.bonus;
  return <div className={'trip ' + (best ? 'ribbon' : '')}>
    <Route />{run.turns} 手 <span>{best ? '走了近路！' : run.bonus ? '借风到站' : '最短 ' + run.shortest + ' 手'}</span>
  </div>;
}

export function App({ sprites }: { sprites: Sprites }) {
  const [mode, change] = useState<Mode>(opening ? 'comic' :
    direct || chapter || search.get('autostart') === '1' ? 'play' : 'home');
  const [overlay, cover] = useState<Cover>(null);
  const [map, showMap] = useState(false);
  const [scene, setScene] = useState(opening);
  const [index, select] = useState(starting);
  const [arrival, landed] = useState<Arrival>();
  const [rewards, award] = useState<ReturnType<typeof rewardsOf>>();
  const [run, restart] = useState(0);
  const [book, save] = useState(readBook);
  const [parts, keep] = useState<Arrival[]>(() => direct ? readStop(trips[starting]) : []);
  const [bonus, lend] = useState(0);
  const [deficit, forecast] = useState<{ left: number; need: number }>();
  const trip = trips[index];
  const { spec, legs } = trip;
  const leg = parts.length;
  const last = index === trips.length - 1;
  const next = book.rescued.findIndex(s => !s);
  const done = next < 0;
  const fresh = !book.rescued.some(Boolean);
  const guide = useGuide();
  const reading = !!guide.page;
  const paused = map || !!overlay || reading;

  useEffect(() => watchBook(remote => save(local => mergeRescues(remote, local))), []);
  useEffect(() => { sound.mute(book.muted); }, [book.muted]);
  useSoundWake(mode !== 'home');
  useEffect(() => { sound.pause(reading || map || overlay === 'pause' || overlay === 'dock'); }, [overlay, map, reading]);

  function onMute() {
    sound.mute(!book.muted);
    if (book.muted) {
      sound.wake();
      sound.play('click');
    }
    save(writeBook({ ...book, muted: !book.muted }));
  }
  function button(action: () => void) {
    return () => { sound.play('click'); action(); };
  }
  function home() {
    cover(null);
    showMap(false);
    change('home');
  }

  function play(id: number, comic = false, resume = true) {
    const target = trips[id];
    const saved = resume ? readStop(target) : [];
    if (!resume) saveStop(target, []);
    select(id);
    keep(saved);
    lend(0);
    landed(undefined);
    cover(null);
    showMap(false);
    restart(r => r + 1);
    const entry = comic && !saved.length ? target.spec.entry : undefined;
    setScene(entry);
    change(entry ? 'comic' : 'play');
  }

  function bank(part: Arrival) {
    const complete = [...parts, part];
    saveStop(trip, complete);
    if (complete.length < legs.length) return;
    const result = combine(complete);
    landed(result);
    const updated = writeBook(record(book, index, result));
    award(rewardsOf(trip, result, book, updated));
    save(updated);
  }

  function finish(part: Arrival) {
    if (leg + 1 === legs.length) { cover('result'); return; }
    keep([...parts, part]);
    lend(0);
    restart(r => r + 1);
  }

  function advance() {
    const outro = arrival?.relay && spec.bonusOutro ? spec.bonusOutro : spec.outro;
    if (outro) {
      setScene(outro);
      change('comic');
      cover(null);
    } else nextFlight();
  }

  function nextFlight() {
    if (last) home();
    else play(index + 1, true);
  }

  function finishBook() {
    if (scene === spec.entry) change('play');
    else nextFlight();
  }

  function retry(extra: number) {
    cover(null);
    lend(extra);
    restart(r => r + 1);
  }

  function replay() { play(index, false, false); }
  function begin() { play(done ? 0 : next, true); }
  const levels = button(() => showMap(true));
  const showGuide = button(() => guide.open('index'));
  const soundButton = <button className="fabric round sound" onClick={onMute} aria-label={book.muted ? '打开声音' : '关闭声音'}>
    <GameIcon name={book.muted ? 'audioOff' : 'audioOn'} />
  </button>;

  return <main className="isle">
    <Sky sky={mode === 'home' ? 'sky' : trip.sky} />
    {mode === 'home' && <section inert={map || reading} aria-hidden={map || reading} className="welcome scene-in" aria-label="绒绒岛开始画面">
      <div className="cover-balloon"><img src={files.balloon} alt="飞行员姐姐和兔兔乘热气球越过云海" /></div>
      <h1><img src={files.logo} alt="绒绒岛 · 星砂救援" /></h1>
      <div className={done || !fresh && book.rescued.slice(0, chapters[0].levels.length).every(Boolean) ? 'peek contented' : 'peek'} aria-hidden="true" />
      <div className="enter">
        <button data-start="true" className="fabric coral big" onClick={button(begin)}>
          <Play fill="currentColor" />{done ? '再飞一趟' : fresh ? '开始救援' : '继续救援'}
        </button>
        <div className="sub-menu">
          <button className="fabric" onClick={levels}><Grid2X2 />选择关卡</button>
          {!fresh && <button className="fabric" onClick={button(() => play(0, true))}><BookOpen />重温开场</button>}
        </div>
      </div>
      <GuideButton show={showGuide} />
      {lobby() && <a className="fabric return-lobby" href={lobby()} aria-label="返回大厅"><GameIcon name="home" />每日玩</a>}
      {soundButton}
    </section>}

    {mode === 'comic' && scene && <Book key={scene} story={scene} finish={finishBook} />}
    {mode === 'play' && <FlightView key={run} index={index} leg={leg} bonus={bonus}
      sprites={sprites} muted={book.muted} onMute={onMute} onEncounter={guide.encounter}
      onRescue={bank} onDock={(_, gap) => { forecast(gap); cover('dock'); }}
      paused={paused} onPause={() => cover('pause')} onReplay={button(() => retry(bonus))} onFinish={finish} />}

    {map && <Shelf current={mode === 'play' ? index : done ? 0 : next} book={book}
      play={id => play(id)} close={() => showMap(false)} readingGuide={reading} guide={<GuideButton show={showGuide} />} />}

    {!map && !reading && overlay === 'pause' && <Panel title="歇一会儿" onClose={() => cover(null)}>
      <div className="rosette"><GuideButton show={showGuide} /></div>
      <button className="fabric leaf panel-action" onClick={button(() => cover(null))}><Play fill="currentColor" />继续游戏</button>
      <div className="actions">
        <button className="fabric" onClick={button(replay)}><RotateCcw />重玩</button>
        <button className="fabric" onClick={levels}><Grid2X2 />选关</button>
        <button className="fabric" onClick={button(home)}><GameIcon name="home" />首页</button>
      </div>
    </Panel>}

    {!map && !reading && overlay === 'dock' && <Panel title={deficit ? '这条路太远啦' : '风停啦'}>
      <GuideButton show={showGuide} small />
      <div className="shelter">
        <div className="dozing-cloud" aria-hidden="true" />
        <div>
          {deficit && <strong className="wind-gap"><span className="feather" />剩 {deficit.left} 羽 · 至少需 {deficit.need} 羽</strong>}
          <button ref={firstAction} className="fabric leaf panel-action" onClick={button(() => retry(0))}>
            <RotateCcw />{bonus ? '原步数重试' : legs.length > 1 ? '重试本段' : '再试一次'}
          </button>
          <div className="actions">
            <button className="fabric" onClick={button(() => retry(1))}
              aria-label="借风加一羽重试" aria-description="本段在原步数上加一羽，通关得一颗星">
              <span className="feather" />借风 +1
            </button>
            <button className="fabric" onClick={levels}><Grid2X2 />选关</button>
            <button className="fabric" onClick={button(home)}><GameIcon name="home" />首页</button>
          </div>
        </div>
      </div>
    </Panel>}

    {overlay === 'prize' && rewards?.charm && <GuideCabinet book={book} guide={guide} sprites={sprites}
      newly={rewards.charm} close={() => cover('result')} />}
    {overlay === 'gift' && rewards?.gift && <Book story={rewards.gift} finish={() => cover('result')} />}

    {!map && !reading && overlay === 'result' && arrival && <Panel title={legs[0].wind ? spec.name : spec.passenger + '到家啦！'}>
      <GuideButton show={showGuide} small />
      <div className="result">
        <div className="photo">
          <Illustration sheet={spec.photo[0]} slot={spec.photo[1]} alt={spec.photo[2]} />
          {rewards?.charm && <button className="fabric round prize" onClick={button(() => cover('prize'))}
            aria-label={'新绣扣，' + items[rewards.charm].name}>
            <Charm id={rewards.charm} />
          </button>}
          {rewards?.gift && <button className="fabric round coral prize bonus" onClick={button(() => cover('gift'))}
            aria-label="新番外"><Gift /></button>}
        </div>
        <Stars count={grade(trip, arrival)} />
        <RouteNote index={index} run={arrival} />
        <button ref={firstAction} className="fabric coral panel-action" onClick={button(advance)}>
          {spec.forward ?? (last ? '回到绒绒岛' : '下一趟')}<ChevronRight />
        </button>
        <div className="actions">
          <button className="fabric" onClick={button(replay)}><RotateCcw />重玩</button>
          <button className="fabric" onClick={levels}><Grid2X2 />选关</button>
          <button className="fabric" onClick={button(home)}><GameIcon name="home" />首页</button>
        </div>
      </div>
    </Panel>}
    <Guide guide={guide} sprites={sprites} book={book} />
  </main>;
}
