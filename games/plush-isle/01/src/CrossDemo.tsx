import { useLayoutEffect, useRef, useState } from 'react';
import { sound } from './audio';
import type { Cross } from './game/lessons';
import { crossFilm } from './view/cross-stitch';
import type { Sprites } from './view/sprites';

const defaults: Cross = { color: 'F', x: 0, y: 0 };
const names = ['十字形', 'T 形', 'L 形'];

/** 同一个交点规则的三种构图。首次讲解保持刚才的图案和朝向，图鉴重看从十字形开始。 */
export function CrossDemo({ sprites, first = defaults }: { sprites: Sprites; first?: Cross }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const slot = Math.abs(first.x) + Math.abs(first.y);
  const [choice, select] = useState({ index: slot, example: first });
  useLayoutEffect(() => crossFilm(canvas.current!, sprites, choice.example), [sprites, choice]);
  const examples: Cross[] = [defaults, { ...defaults, y: 1 }, { ...defaults, x: 1, y: -1 }];
  examples[slot] = first;
  return <>
    <div className="cross-cloth">
      <canvas width={720} height={720} ref={canvas} role="img"
        aria-label={names[choice.index] + '。横竖两组同色绣片共用一枚，交点和周围八格一起消除。'} />
    </div>
    <div className="cross-choices" role="group" aria-label="选择图形，点按重播">
      {examples.map(({ x, y }, index) => <button key={index} type="button" aria-label={names[index]}
        aria-pressed={choice.index === index} className={'fabric' + (choice.index === index ? ' leaf' : '')}
        onClick={() => { sound.play('pick'); select({ index, example: { color: first.color, x, y } }); }}>
        <span aria-hidden="true">{Array.from({ length: 9 }, (_, i) =>
          <i key={i} className={i % 3 === 1 - x || Math.floor(i / 3) === 1 - y ? 'thread' : ''} />)}</span>
      </button>)}
    </div>
  </>;
}
