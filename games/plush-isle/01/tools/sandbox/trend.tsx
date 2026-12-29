import { useEffect, useRef, useState } from 'react';
import { chapters, trips } from '../../src/game/levels';
import { pct } from './pond';

interface Props {
  rates: number[];
  baseline: number[];
  number: number;
  select: (i: number) => void;
  caption: string;
}
const span = 1000, height = 132, header = 10, footer = 6;

/** 圆点按关卡等距。折线仅连接相邻实测点，保留新道具引入时的缓冲。 */
export function Trend({ rates, baseline, number, select, caption }: Props) {
  const [hover, inspect] = useState<number>();
  const scroll = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = scroll.current!;
    const current = 44 + (el.scrollWidth - 44) * (number + .5) / rates.length;
    if (current < el.scrollLeft + 32 || current > el.scrollLeft + el.clientWidth - 32) {
      el.scrollLeft = current - el.clientWidth / 2;
    }
  }, [number, rates.length]);
  const active = hover ?? number;
  const current = trips[active];
  const step = span / rates.length;
  const x = (i: number) => (i + .5) * step;
  const y = (value: number) => header + (1 - value) * height;
  const line = (values: number[]) => values.map((v, i) => [x(i), y(v)].join(',')).join(' ');
  return <div className="trend">
    <div className="chart-label">
      <span>第 {active + 1} 关　{current.spec.name}</span>
      <span><i />随机 {pct(baseline[active])}</span>
      <span><i />{caption} {pct(rates[active])}</span>
    </div>
    <div className="plot-scroll" ref={scroll}>
      <div className="plot">
        <div className="axis"><span>100%</span><span>50%</span><span>0%</span></div>
        <svg viewBox={'0 0 ' + span + ' ' + (height + header + footer)} preserveAspectRatio="none" aria-hidden="true">
          {chapters.map((c, i) => i % 2 === 0 ? <rect key={c.id} y={0} x={trips.findIndex(t => t.chapter === c) * step}
            width={c.levels.length * step} height="100%" fill="#ede8dc" fillOpacity=".58" /> : null)}
          {[0, .25, .5, .75, 1].map(f => <path key={f} d={'M0,' + y(f) + 'H' + span} stroke="#dcd5c4" strokeDasharray="4 4" />)}
          <rect x={active * step} width={step} height="100%" fill="#b4e2d8" opacity=".62" rx="4" />
          {[baseline, rates].map((series, k) => <g key={k} stroke={k ? '#086558' : '#d26a3c'}>
            <polyline points={line(series)} fill="none" strokeWidth={k ? 2.6 : 2} strokeLinejoin="round" strokeLinecap="round" />
            {series.map((v, i) => <circle key={i} cx={x(i)} cy={y(v)} r={i === active ? 5.2 : 2.4} fill="#fffcf6" strokeWidth="2" />)}
          </g>)}
        </svg>
        <input type="range" min={1} max={rates.length} value={number + 1} aria-label="曲线选关"
          aria-valuetext={'第' + (number + 1) + '关'} onChange={e => { inspect(undefined); select(+e.target.value - 1); }}
          onPointerMove={e => {
            const r = e.currentTarget.getBoundingClientRect();
            inspect(Math.max(0, Math.min(rates.length - 1, Math.floor((e.clientX - r.left) / r.width * rates.length))));
          }}
          onPointerLeave={() => inspect(undefined)} />
        <div className="zones">
          {chapters.map(ch => <button key={ch.id} aria-label={ch.title}
            aria-current={current.chapter === ch} style={{ width: ch.levels.length * 100 / rates.length + '%' }}
            onClick={() => select(trips.findIndex(t => t.chapter === ch))}>
            {ch.levels.length < 5 ? ch.title.slice(0, 2) : ch.title}
          </button>)}
        </div>
      </div>
    </div>
  </div>;
}
