import { useState, type ReactNode } from 'react';
import { GameIcon, Panel } from '@arcade/game-ui';
import { BookOpen, ChevronLeft, ChevronRight, Gift } from 'lucide-react';
import { Book, Illustration } from './Book';
import { items } from './game/items';
import { trips } from './game/levels';
import { keepsakes, pagesOf } from './library';
import type { Episode } from './game/spec';
import type { RecordBook } from './progress';
import { sound } from './audio';

export function Stars({ count = 3 }: { count?: number }) {
  return <span className="stars" role="img" aria-label={count + '颗星'}>{[1, 2, 3].map(n =>
    <i className={'star' + (n > count ? ' missing' : '')} key={n} />)}</span>;
}

const pages = pagesOf(trips);

export function Charm({ id }: { id: string }) {
  const { icon } = items[id];
  return <i aria-hidden="true" className="charm" style={{
    backgroundPosition: (icon % 4) * 100 / 3 + '% ' + Math.floor(icon / 4) * 50 + '%',
  }} />;
}

/** 绣样卡由正式配置投影。行列较长的道具用一整排示意，超出范围的部分裁掉。 */
function Sampler({ id, replay }: { id: string; replay?: () => void }) {
  const { pattern, target } = items[id];
  const center = target === 'bottom' ? 7 : 12;
  return <button className="sampler" key={id} disabled={!replay} onClick={replay}
    aria-label={replay ? '重看' + items[id].name + '演示' : items[id].note}>
    {Array.from({ length: 25 }, (_, i) => {
      const r = Math.floor(i / 5) - 2, c = i % 5 - 2;
      const hit = pattern ? pattern[(pattern.length >> 1) + r]?.[(pattern[0].length >> 1) + c] === '+' :
        target === 'row' ? r === 0 : target === 'above' ? c === 0 && r < 0 :
        target === 'bottom' ? i === 17 || i === 22 : i === 3 || i === 16;
      return i === center ? <Charm key={i} id={id} /> :
        <i key={i} className={hit ? 'snip' : ''} />;
    })}
    {replay && <span aria-hidden="true" className="fabric leaf"><GameIcon name="play" /></span>}
  </button>;
}

type CabinetProps = {
  book: RecordBook; close: () => void; newly?: string; replay?: () => void;
  id: string; select: (id: string) => void;
};
export function Cabinet({ book, close, newly, id, select, replay }: CabinetProps) {
  const owned = book.collected ?? [];
  const item = items[id];
  return <Panel title="绣扣盒" onClose={close}>
    <div className="drawer">
      <div className="swatch">
        <Sampler id={id} replay={replay} />
        <div className="swatch-name"><Charm id={id} />
          <strong>{item.name}</strong><span>{item.note}</span>
        </div>
      </div>
      <div className="charms">
        {Object.entries(items).filter(([key]) => owned.includes(key)).map(([key, value]) =>
          <button key={key} className="fabric found"
            aria-label={value.name + '，已收集'}
            aria-pressed={key === id} onClick={() => { sound.play('pick'); select(key); }}>
            <Charm id={key} />
          </button>)}
      </div>
      <div className="drawer-footer"><button className="fabric leaf" onClick={close}>
        {newly ? '收好' : <><ChevronLeft />图鉴</>}
      </button>
        <span>{owned.length} / {Object.keys(items).length}</span></div>
    </div>
  </Panel>;
}

interface ShelfProps {
  guide: ReactNode;
  readingGuide: boolean;
  book: RecordBook;
  current: number;
  play: (index: number) => void;
  close: () => void;
}

export function Shelf({ book, current, play, close, guide, readingGuide }: ShelfProps) {
  const [at, jump] = useState(() => Math.max(0, pages.findIndex(p => p.shown.some(t => t.index === current))));
  const [reading, read] = useState<Episode>();
  const { shown: page, region, title, encore, target } = pages[at];
  const { frames: photos, total, bonus: gift } = keepsakes(pages[at], book);
  const flip = (n: number) => { sound.play('page'); jump((n + pages.length) % pages.length); };
  if (readingGuide) return null;
  if (reading) return <Book story={reading} finish={() => read(undefined)} />;
  return <Panel title={title} onClose={close}>
    <nav aria-label="选择地区" className="areas">
      <button className="round fabric" aria-label="上一地区" onClick={() => flip(at - 1)}><ChevronLeft /></button>
      <div className="map-count"><span>{page[0].index + 1} – {page.at(-1)!.index + 1}</span>
        <span><i className="star" />{total} / {region.length * 3}</span>
      </div>
      <button className="round fabric" aria-label="下一地区" onClick={() => flip(at + 1)}><ChevronRight /></button>
    </nav>
    <div className="routes" key={at}>
      {page.map(({ spec, index }) => {
        const medal = book.medals?.[spec.id];
        const [sheet, slot] = spec.thumbnail ?? spec.photo;
        const passed = book.rescued[index];
        return <button className={'route' + (passed ? ' checked' : '')} key={spec.id}
          aria-current={index === current ? 'step' : undefined}
          aria-label={'第' + (index + 1) + '关，' + spec.name + (passed ? '，已获救，' + (medal?.stars ?? 3) + '星' : '')}
          onClick={() => { sound.play('click'); play(index); }}>
          <div className="thumb">
            <Illustration sheet={sheet} slot={slot} alt={spec.passenger} />
          </div>
          <strong>{index + 1}</strong>
          {passed && <Stars count={medal?.stars} />}
        </button>;
      })}
    </div>
    <div className="actions shelf-actions">
      {guide}
      {!!photos.length && <button className="fabric" onClick={() => {
        sound.play('page'); read({ title, frames: photos, action: '收好' });
      }}><BookOpen />相册</button>}
      {encore && <button className="fabric gift" disabled={!gift} aria-label={gift ? '打开番外' : '番外需要' + target + '颗星'}
        onClick={() => { sound.play('page'); if (gift) read(gift); }}>
        <Gift />{gift ? '番外' : <>{target}<i className="star" /></>}
      </button>}
    </div>
  </Panel>;
}
