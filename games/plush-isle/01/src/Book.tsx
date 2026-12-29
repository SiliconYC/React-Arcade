import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { ChevronLeft, ChevronRight, ChevronsRight } from 'lucide-react';
import { files } from './art';
import { sound } from './audio';

import { albums, stories } from './game/levels';
import type { Episode } from './game/spec';

export function Illustration({ sheet, slot, alt }: { sheet: string; slot: number; alt: string }) {
  const n = albums[sheet];
  const size = 102 * n + '%';
  return <div className="illustration" role="img" aria-label={alt}>
    <img src={files[sheet]} draggable={false} alt="" style={{
      width: size, height: size, left: -1 - slot % n * 102 + '%', top: -1 - Math.floor(slot / n) * 102 + '%',
    }} />
  </div>;
}

export function Book({ story, finish }: { story: string | Episode; finish: () => void }) {
  const episode = typeof story === 'string' ? stories[story] : story;
  const sequence = episode.frames;
  const [page, turn] = useState(0);
  const [, , alt] = sequence[page];
  const last = page === sequence.length - 1;
  const farewell = last && episode.line;
  const finger = useRef<{ id: number; x: number; width: number; time: number } | null>(null);
  const dragged = useRef(false);
  const [offset, shift] = useState<number | null>(null);
  function take(e: PointerEvent<HTMLButtonElement>) {
    if (!e.isPrimary || e.button !== 0 || finger.current) return;
    dragged.current = false;
    e.currentTarget.setPointerCapture(e.pointerId);
    finger.current = { id: e.pointerId, x: e.clientX, width: e.currentTarget.clientWidth, time: e.timeStamp };
  }
  function pull(e: PointerEvent<HTMLButtonElement>) {
    const hand = finger.current;
    if (!hand || hand.id !== e.pointerId) return;
    const dx = e.clientX - hand.x;
    if (Math.abs(dx) > 6) dragged.current = true;
    if (!dragged.current) return;
    const limit = dx > 0 ? page === 0 : last;
    shift(Math.max(-1, Math.min(1, dx / hand.width)) * (limit ? .12 : 1));
  }
  function settle(e: PointerEvent<HTMLButtonElement>, cancelled = false) {
    const hand = finger.current;
    if (!hand || hand.id !== e.pointerId) return;
    finger.current = null;
    shift(null);
    if (cancelled) { dragged.current = true; return; }
    const dx = e.clientX - hand.x;
    if (Math.abs(dx) <= 6) {
      if (!dragged.current) forward();
      return;
    }
    dragged.current = true;
    const flick = e.timeStamp - hand.time < 250;
    if (Math.abs(dx) < hand.width * (flick ? .08 : .22)) return;
    if (dx > 0) back();
    else if (!last) forward();
  }
  function forward() {
    sound.wake();
    sound.play('page');
    if (last) finish();
    else turn(page + 1);
  }
  function back() {
    if (page > 0) { sound.play('page'); turn(page - 1); }
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.repeat || (e.target instanceof HTMLButtonElement && [' ', 'Enter'].includes(e.key))) return;
      if (['Enter', ' ', 'ArrowRight'].includes(e.key)) forward();
      else if (e.key === 'ArrowLeft') back();
      else if (e.key === 'Escape') finish();
      else return;
      e.preventDefault();
    }
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  return <section className="story scene-in" aria-label={episode.title}>
    {!last && <button className="fabric skip" onClick={finish}>跳过<ChevronsRight /></button>}
    <div className="story-stack">
      <button className="print" aria-label={alt} onPointerDown={take} onPointerMove={pull}
        onPointerCancel={e => settle(e, true)} onLostPointerCapture={e => settle(e, true)}
        onPointerUp={e => settle(e)}
        onClick={e => { if (!e.detail) forward(); }}>
        <div className="print-scene">
          <div className="pages" style={{
            transform: 'translate3d(' + ((offset ?? 0) - page) * 100 + '%,0,0)',
            transition: offset === null ? undefined : 'none',
          }}>
            {sequence.map(([sheet, slot, description], k) =>
              <Illustration key={k} sheet={sheet} slot={slot} alt={description} />)}
          </div>
        </div>
      </button>
      <div className="page-controls">
        {farewell && <p className="last-line">{episode.line}</p>}
        {sequence.length > 1 && sequence.length <= 6 && <div className="pips" aria-label={'第 ' + (page + 1) + ' 页，共 ' + sequence.length + ' 页'}>
          {sequence.map((_, i) => <i key={i} className={i === page ? 'now' : ''} />)}
        </div>}
        {sequence.length > 6 && <div className="album-page">{page + 1} / {sequence.length}</div>}
        <div className="page-nav">
          {page > 0 && <button className="fabric round" onClick={back} aria-label="上一页"><ChevronLeft /></button>}
          <button className={'fabric ' + (last ? 'coral' : 'leaf') + ' forward'} onClick={forward}>
            {last ? episode.action : '继续'}<ChevronRight />
          </button>
        </div>
      </div>
    </div>
  </section>;
}
