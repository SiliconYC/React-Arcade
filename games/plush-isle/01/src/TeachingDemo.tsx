import { useLayoutEffect, useRef, useState } from 'react';
import { GameIcon } from '@arcade/game-ui';
import { RotateCcw } from 'lucide-react';
import { sound } from './audio';
import { Charm } from './Shelf';
import type { Lesson } from './game/lessons';
import { demoColor, example, itemOf } from './game/teaching';
import { teachingFilm } from './view/teaching-film';
import { drawPatch, type Sprites } from './view/sprites';

type Props = { entry: Lesson; sprites: Sprites };
/** 每张缩略图以相同格宽等比缩小。竖四连也用四枚圆润的原绣片，首次教学跟随玩家配出的图案。 */
function ShapeIcon({ entry, sprites }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { id, color } = entry;
  useLayoutEffect(() => {
    if (id === 'combo:relay') return;
    const ctx = canvas.current!.getContext('2d')!;
    const kind = color ?? (id === 'shape:puff' ? 'F' : demoColor(id));
    const points = id === 'shape:puff' ? [[0,-1], [-1,0], [0,0], [1,0], [0,1]] :
      id === 'shape:square' ? [[-.5,-.5], [.5,-.5], [-.5,.5], [.5,.5]] :
        Array.from({ length: id === 'shape:prism' ? 5 : 4 }, (_, i) =>
          id === 'shape:column' ? [0, i - 1.5] : [i - (id === 'shape:prism' ? 2 : 1.5), 0]);
    const step = 184 / (id === 'shape:puff' ? 3 : id === 'shape:square' ? 2 : points.length);
    ctx.clearRect(0, 0, 192, 192);
    for (const [x, y] of points) drawPatch(ctx, sprites, kind, 96 + x * step, 96 + y * step, step * .96);
    if (id === 'shape:prism') {
      ctx.globalAlpha = .68;
      for (const [x,y] of [[40, 40], [152, 152]]) drawPatch(ctx, sprites, kind, x, y, step * .96);
      ctx.globalAlpha = 1;
    }
  }, [id, color, sprites]);
  return <span className="guide-mini" aria-hidden="true"><canvas width={192} height={192} ref={canvas} /></span>;
}

export function LessonIcon({ entry, sprites }: Props) {
  const item = itemOf(entry);
  if (item) return <span className="guide-charm" aria-hidden="true"><Charm id={item} /></span>;
  if (entry.relay) return <span className="guide-charm paired" aria-hidden="true">
    <Charm id={entry.relay.first.item} /><Charm id={entry.relay.next.item} />
  </span>;
  return <ShapeIcon entry={entry} sprites={sprites} />;
}

function describe(entry: Lesson) {
  if (entry.id === 'shape:square') return '凑成同色田字。布星选这两列中剩余绣片较少的非空列，拆最底一枚。一样多选左列。';
  if (entry.id === 'item:bloom') return '整朵花与邻格交换，无需三连。在新位置消掉自身和周围八格。被打中也能发动。';
  if (itemOf(entry)) return '小绣扣跟着绣片移动，消掉带扣的绣片就会发动。' + entry.title + '，' + entry.caption;
  return entry.title + '。' + entry.caption;
}

export function TeachingDemo({ sprites, entry }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const control = useRef<ReturnType<typeof teachingFilm> | null>(null);
  const [stopped, setPaused] = useState(false);
  const [vertical, change] = useState(!!entry.vertical);
  const five = entry.id === 'shape:prism';
  useLayoutEffect(() => {
    const film = teachingFilm(canvas.current!, sprites, example({ ...entry, vertical }));
    control.current = film;
    return () => { film.pause(); control.current = null; };
  }, [sprites, entry, vertical]);

  function replay(direction = vertical) {
    sound.play('pick');
    if (direction === vertical) control.current?.play(true);
    else change(direction);
    setPaused(false);
  }
  function pause() {
    sound.play('pick');
    if (stopped) control.current?.play();
    else control.current?.pause();
    setPaused(!stopped);
  }
  return <>
    <div className="cross-cloth">
      <canvas ref={canvas} width={720} height={720} role="img" aria-label={describe(entry)} />
    </div>
    <div className="film-controls" role="group" aria-label="演示控制">
      {five ? [false, true].map(v =>
        <button className={'fabric' + (v === vertical ? ' leaf' : '')} key={Number(v)}
          aria-label={v ? '竖排五连' : '横排五连'} aria-pressed={v === vertical} onClick={() => replay(v)}>
          <span aria-hidden="true" className={'five-stitches' + (v ? ' standing' : '')}>
            {Array.from({ length: 5 }, (_, n) => <i key={n} />)}
          </span>
        </button>) : <>
        <button className="fabric" aria-label="重播演示" onClick={() => replay()}><RotateCcw /></button>
        <LessonIcon entry={entry} sprites={sprites} />
      </>}
      <button className="fabric" aria-label={stopped ? '继续演示' : '暂停演示'} onClick={pause}>
        <GameIcon name={stopped ? 'play' : 'pause'} />
      </button>
    </div>
  </>;
}
