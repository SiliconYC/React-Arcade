import { useEffect, useRef, useState, type ReactNode } from 'react';
import { GameIcon, Panel } from '@arcade/game-ui';
import { Check, ChevronLeft, ChevronRight } from 'lucide-react';
import { discover, lessonKey, lessons, readLessons, readRelay, remember, type Encounter, type Lesson } from './game/lessons';
import type { Sprites } from './view/sprites';
import { CrossDemo } from './CrossDemo';
import { LessonIcon, TeachingDemo } from './TeachingDemo';
import { Cabinet, Charm } from './Shelf';
import type { RecordBook } from './progress';
import { sound } from './audio';

type Page = 'index' | 'cabinet' | { entries: Lesson[]; at: number; reviewing: boolean } | null;
type Section = 'shape' | 'item';

export function useGuide() {
  const [page, open] = useState<Page>(null);
  const [known, setKnown] = useState(readLessons);
  const [relay, setRelay] = useState(readRelay);
  const [section, select] = useState<Section>('shape');
  const bookmark = useRef({ scroll: 0, id: '' });
  const pending = useRef(false);
  const showing = page && typeof page === 'object' && !page.reviewing ? page.entries[page.at] : null;
  useEffect(() => {
    // 真正打开的这一页才做记录。刷新或直接关掉应用后也无需重复教学。
    if (showing) {
      remember(showing.id, showing.relay);
      if (showing.relay) setRelay(showing.relay);
      setKnown(prior => new Set(prior).add(showing.id));
    }
  }, [showing]);
  useEffect(() => {
    const sync = (e: StorageEvent) => {
      if (!e.key || lessons.some(l => lessonKey(l.id) === e.key)) {
        setKnown(readLessons());
        setRelay(readRelay());
      }
    };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);

  function encounter(event: Encounter) {
    if (pending.current) return true;
    const entries = discover(event, known);
    if (!entries.length) return false;
    pending.current = true;
    select(entries[0].id.startsWith('item:') ? 'item' : 'shape');
    open({ entries, at: 0, reviewing: false });
    return true;
  }

  function close() {
    if (page === 'index') {
      bookmark.current = { scroll: 0, id: '' };
      open(null);
    }
    else if (page === 'cabinet' || page?.reviewing) open('index');
    else if (page) {
      const at = page.entries.findIndex((entry, i) => i > page.at && !known.has(entry.id));
      pending.current = at >= 0;
      open(at >= 0 ? { ...page, at } : null);
    }
  }
  return { page, known, relay, section, select, bookmark, open, close, encounter };
}

function ClothBook() {
  return <span className="cloth-book" aria-hidden="true"><i className="star" /></span>;
}

export function GuideButton({ show, small = false }: { show: () => void; small?: boolean }) {
  return <button className={'fabric guide-key' + (small ? ' round guide-corner' : '')}
    onClick={show} aria-label="图鉴"><ClothBook />{!small && '图鉴'}</button>;
}

type Props = { guide: ReturnType<typeof useGuide>; sprites: Sprites; book: RecordBook };

function Index({ guide, book, sprites, back }: Props & { back: () => void }) {
  const { known, relay, section, select, bookmark, open } = guide;
  const list = useRef<HTMLDivElement>(null);
  const available = lessons.filter(l => known.has(l.id) && (l.id !== 'combo:relay' || relay))
    .map(l => l.id === 'combo:relay' ? { ...l, relay } : l);
  const items = available.filter(l => l.id.startsWith('item:'));
  const moves = available.filter(l => !l.id.startsWith('item:'));
  const owned = book.collected ?? [];
  const compact = available.length > 2;
  const divided = compact && items.length > 0 && moves.length > 0;
  const pages = divided ? section === 'item' ? items : moves : available;
  useEffect(() => {
    const node = list.current!;
    const { scroll, id } = bookmark.current;
    node.scrollTop = scroll;
    if (id) node.querySelector<HTMLButtonElement>('[data-page="' + id + '"]')?.focus({ preventScroll: true });
  }, [bookmark, section]);

  function turn(id: string, target: Page) {
    sound.play('page');
    bookmark.current = { scroll: list.current?.scrollTop ?? 0, id };
    open(target);
  }
  const cabinet = owned.length > 0 && <button className={compact ? 'fabric cabinet-key' : 'guide-row'}
    aria-label="绣扣盒" data-page="cabinet" onClick={() => turn('cabinet', 'cabinet')}>
    {!compact && <span className="guide-charm"><Charm id={owned[owned.length - 1]} /></span>}
    <strong>绣扣盒</strong><ChevronRight />
  </button>;
  return <Panel title="图鉴" onClose={back}>
    {compact && (divided || cabinet) && <div className="guide-sections" role="group" aria-label="图鉴分类">
      {divided && (['shape', 'item'] as const).map(tab =>
        <button className={'fabric' + (section === tab ? ' leaf' : '')} key={tab}
          aria-pressed={section === tab} onClick={() => {
            sound.play('page');
            bookmark.current = { scroll: 0, id: '' };
            select(tab);
          }}>{tab === 'shape' ? '招式' : '道具'}</button>)}
      {cabinet}
    </div>}
    <div ref={list} className={'guide-pages' + (compact ? ' gallery' : '')}>
      {!pages.length && !owned.length && <div className="guide-empty">
        <ClothBook />
        <p>学会的新招会收在这里</p>
      </div>}
      {pages.map(entry => <button key={entry.id} data-page={entry.id} className="guide-row"
        onClick={() => turn(entry.id, { entries: [entry], at: 0, reviewing: true })}>
        <LessonIcon entry={entry} sprites={sprites} />
        <strong>{entry.title}</strong><span className="fabric leaf"><GameIcon name="play" /></span>
      </button>)}
      {!compact && cabinet}
    </div>
  </Panel>;
}

function LessonPage({ lesson, sprites, back, action, count = 1, at = 0 }: {
  lesson: Lesson; sprites: Sprites; back: () => void; action: ReactNode; count?: number; at?: number;
}) {
  return <Panel title={lesson.title} onClose={back} key={lesson.id}>
    <div className="lesson" data-lesson={lesson.id}>
      {lesson.id === 'shape:puff' ? <CrossDemo sprites={sprites} first={lesson.cross} /> :
        <TeachingDemo sprites={sprites} entry={lesson} />}
      <p>{lesson.caption}</p>
      <button className="fabric leaf panel-action" ref={node => { if (node) node.autofocus = true; }} onClick={back}>
        {action}
      </button>
      {count > 1 && <span className="lesson-index" aria-label={'第' + (at + 1) + '页，共' + count + '页'}>
        {Array.from({ length: count }, (_, n) => <i key={n} className={n === at ? 'current' : ''} />)}
      </span>}
    </div>
  </Panel>;
}

/** 从奖励或从图鉴进来都回到原来选中的绣扣，旧收藏不代替首次教学。 */
export function GuideCabinet({ guide, sprites, book, newly, close }: Props & { newly?: string; close: () => void }) {
  const [id, select] = useState(newly ?? book.collected?.at(-1));
  const [watch, setWatch] = useState(false);
  if (!id) return null;
  const lesson = lessons.find(l => l.id === 'item:' + id && guide.known.has(l.id));
  const turn = (on: boolean) => { sound.play('page'); setWatch(on); };
  if (watch && lesson) return <LessonPage lesson={lesson} sprites={sprites} back={() => turn(false)}
    action={<><ChevronLeft />绣扣盒</>} />;
  return <Cabinet book={book} close={close} newly={newly} id={id} select={select}
    replay={lesson ? () => turn(true) : undefined} />;
}

export function Guide({ guide, sprites, book }: Props) {
  const { page, close, known } = guide;
  if (!page) return null;
  const back = () => { sound.play('page'); close(); };
  if (page === 'cabinet') return <GuideCabinet guide={guide} sprites={sprites} book={book} close={back} />;
  if (page === 'index') return <Index guide={guide} book={book} sprites={sprites} back={back} />;
  const more = page.entries.slice(page.at + 1).some(l => !known.has(l.id));
  return <LessonPage lesson={page.entries[page.at]} sprites={sprites} back={back} count={page.entries.length} at={page.at}
    action={page.reviewing ? <><ChevronLeft />图鉴</> : more ? <>下一页<ChevronRight /></> : <><Check />知道了</>} />;
}
