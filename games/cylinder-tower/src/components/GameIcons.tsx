import React from 'react';
import { getPieceBoundingBox, getPieceCells } from '../game/pieces';
import type { ActiveSpecialKind, PieceType } from '../game/types';

export const SPECIAL_META: Record<
  ActiveSpecialKind,
  {
    label: string;
    shortLabel: string;
    badgeChar: 'B' | 'X' | 'P' | 'G';
    color: string;
    highlight: string;
    border: string;
    bg: string;
  }
> = {
  bomb: {
    label: '爆破砖',
    shortLabel: '爆破 B',
    badgeChar: 'B',
    color: '#ff542e',
    highlight: '#ffc1ad',
    border: '#7d1b06',
    bg: '#421309',
  },
  laser: {
    label: '纵雷砖',
    shortLabel: '纵雷 X',
    badgeChar: 'X',
    color: '#30dcff',
    highlight: '#ccf7ff',
    border: '#08536b',
    bg: '#0a2d3d',
  },
  prism: {
    label: '虹光砖',
    shortLabel: '虹光 P',
    badgeChar: 'P',
    color: '#c96bff',
    highlight: '#f2d9ff',
    border: '#55177a',
    bg: '#2c1045',
  },
  gold: {
    label: '耀金砖',
    shortLabel: '耀金 G',
    badgeChar: 'G',
    color: '#ffd43b',
    highlight: '#fff3ba',
    border: '#805a06',
    bg: '#3d2a07',
  },
};

/**
 * Custom architectural emblem SVG for the Title Screen lockup.
 */
export function TitleEmblem() {
  return (
    <div className="flex flex-col items-start gap-2">
      <div className="flex items-center gap-3.5">
        <svg
          viewBox="0 0 64 64"
          className="h-14 w-14 shrink-0 drop-shadow-[0_6px_14px_rgba(9,24,52,0.5)]"
          aria-hidden="true"
        >
          {/* Outer hollow cylinder silhouette */}
          <ellipse cx="32" cy="14" rx="20" ry="7" fill="#4f280a" stroke="#ffd28a" strokeWidth="2.5" />
          <path
            d="M12 14 L10 52 C10 56.5 19.8 60 32 60 C44.2 60 54 56.5 54 52 L52 14"
            fill="#d98436"
            stroke="#5c2d0c"
            strokeWidth="2.4"
            strokeLinejoin="round"
          />
          {/* Carved masonry grid lines */}
          <path
            d="M11.4 26 C18 29.2 46 29.2 52.6 26 M10.8 38 C18 41.2 46 41.2 53.2 38 M10.3 49 C18 52.2 46 52.2 53.7 49"
            fill="none"
            stroke="#7d3f12"
            strokeWidth="1.6"
          />
          <path
            d="M21 19 L20 58 M32 21 L32 59.5 M43 19 L44 58"
            fill="none"
            stroke="#7d3f12"
            strokeWidth="1.6"
          />
          {/* Iconic carved zig-zag gap notch on front face */}
          <path
            d="M26 20 L38 20 L38 33 L44 33 L44 45 L32 45 L32 57 L26 57 L26 40 L32 40 L32 30 L26 30 Z"
            fill="#193b6b"
            stroke="#5c2d0c"
            strokeWidth="1.5"
          />
          {/* Falling golden T-piece hovering above the rim */}
          <g transform="translate(22, 1)">
            <rect x="6" y="0" width="7" height="7" rx="1.2" fill="#ffe09e" stroke="#6e3408" strokeWidth="1.4" />
            <rect x="0" y="7" width="7" height="7" rx="1.2" fill="#f7b25a" stroke="#6e3408" strokeWidth="1.4" />
            <rect x="6.5" y="7" width="7" height="7" rx="1.2" fill="#f7b25a" stroke="#6e3408" strokeWidth="1.4" />
            <rect x="13" y="7" width="7" height="7" rx="1.2" fill="#f7b25a" stroke="#6e3408" strokeWidth="1.4" />
          </g>
        </svg>

        <div className="flex flex-col">
          <h1 className="font-display text-4xl font-bold tracking-tight text-white hud-text-shadow sm:text-5xl">
            圆塔方块
          </h1>
          <span className="font-hud-mono text-xs font-semibold tracking-[0.26em] text-[#ffdca2] hud-text-shadow">
            CYLINDER TOWER
          </span>
        </div>
      </div>
    </div>
  );
}

/**
 * Renders the upcoming/held polyomino piece in crisp masonry blocks, highlighting any special brick cell.
 */
export function NextPieceMiniPreview({
  type,
  specialKind,
  specialCellIndex = 0,
}: {
  type: PieceType;
  specialKind?: ActiveSpecialKind | null;
  specialCellIndex?: number;
}) {
  const cells = getPieceCells(type, 0);
  const box = getPieceBoundingBox(type, 0);
  const cellSize = 11;
  const gap = 2;
  const step = cellSize + gap;
  const totalW = box.width * step - gap;
  const totalH = box.height * step - gap;
  const pad = 6;
  const viewW = Math.max(48, totalW + pad * 2);
  const viewH = Math.max(36, totalH + pad * 2);
  const offsetX = (viewW - totalW) * 0.5;
  const offsetY = (viewH - totalH) * 0.5;

  return (
    <svg
      viewBox={`0 0 ${viewW} ${viewH}`}
      className="h-9 w-12 shrink-0"
      aria-label={`方块预览 ${type}`}
    >
      {cells.map((c, idx) => {
        const x = offsetX + (c.dc - box.minC) * step;
        const y = offsetY + (box.maxR - c.dr) * step;
        const isSpec = Boolean(specialKind) && idx === specialCellIndex;
        const specStyle = isSpec && specialKind ? SPECIAL_META[specialKind] : null;
        return (
          <g key={idx}>
            <rect
              x={x}
              y={y}
              width={cellSize}
              height={cellSize}
              rx={2}
              fill={specStyle ? specStyle.color : '#f4a84e'}
              stroke={specStyle ? specStyle.border : '#5c2b0a'}
              strokeWidth={1.4}
            />
            <rect
              x={x + 1.5}
              y={y + 1.5}
              width={cellSize - 3}
              height={2.2}
              rx={0.8}
              fill={specStyle ? specStyle.highlight : '#ffe4b5'}
              opacity={0.82}
            />
            {isSpec && (
              <polygon
                points={`${x + cellSize * 0.5},${y + 3.1} ${x + cellSize - 3.1},${y + cellSize * 0.5} ${x + cellSize * 0.5},${y + cellSize - 3.1} ${x + 3.1},${y + cellSize * 0.5}`}
                fill="#ffffff"
                opacity={0.95}
              />
            )}
          </g>
        );
      })}
    </svg>
  );
}

/**
 * Concise visual diagram illustrating what each Special Brick does when its ring clears.
 */
export function SpecialBrickDiagram({ kind }: { kind: ActiveSpecialKind }) {
  const meta = SPECIAL_META[kind];
  return (
    <svg
      viewBox="0 0 180 100"
      className="h-24 w-44 shrink-0 rounded-lg border border-white/15 bg-[#081c3a] p-1.5"
      aria-hidden="true"
    >
      {/* Subtle 5x3 brick row backdrop */}
      {[0, 1, 2].map((row) =>
        [0, 1, 2, 3, 4].map((col) => {
          const bx = 22 + col * 28;
          const by = 14 + row * 24;
          const isCenter = row === 2 && col === 2;
          return (
            <rect
              key={`${row}-${col}`}
              x={bx}
              y={by}
              width={24}
              height={20}
              rx={3}
              fill={isCenter ? meta.color : row === 2 ? '#e39444' : '#5878a3'}
              fillOpacity={isCenter ? 1 : row === 2 ? 0.92 : 0.48}
              stroke="#0c203d"
              strokeWidth={1.4}
            />
          );
        }),
      )}

      {/* Center glowing crystal */}
      <polygon
        points="90,65 97,72 90,79 83,72"
        fill="#ffffff"
        stroke={meta.border}
        strokeWidth={1.2}
      />

      {/* Signature action overlay */}
      {kind === 'bomb' && (
        <g stroke="#ff825c" strokeWidth="2.4" strokeLinecap="round" fill="none">
          <path d="M90 60 L90 22 M78 62 L52 28 M102 62 L128 28" />
          <circle cx="90" cy="46" r="26" stroke="#ff542e" strokeDasharray="5 4" strokeWidth="2" />
        </g>
      )}
      {kind === 'laser' && (
        <g>
          <rect x="85" y="8" width="10" height="58" rx="4" fill="#30dcff" fillOpacity="0.68" />
          <path d="M90 60 L90 8 M84 16 L90 8 L96 16" stroke="#d4fbff" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" fill="none" />
        </g>
      )}
      {kind === 'prism' && (
        <g>
          <rect x="20" y="13" width="140" height="22" rx="4" fill="#c96bff" fillOpacity="0.32" stroke="#e9b8ff" strokeWidth="2" strokeDasharray="5 3" />
          <path d="M28 24 L152 24" stroke="#f7e3ff" strokeWidth="2" />
        </g>
      )}
      {kind === 'gold' && (
        <g>
          <rect x="18" y="60" width="144" height="24" rx="4" fill="none" stroke="#ffd43b" strokeWidth="2.4" />
          <text
            x="90"
            y="45"
            textAnchor="middle"
            fill="#ffe680"
            fontSize="20"
            fontWeight="bold"
            fontFamily="monospace"
          >
            +2 行 · ×2.5
          </text>
        </g>
      )}
    </svg>
  );
}

export function IconSound({ muted }: { muted: boolean }) {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
      <path
        d="M4 9.5V14.5H8L13.5 19V5L8 9.5H4Z"
        fill="#ffe0a8"
        stroke="#241307"
        strokeWidth="1.6"
        strokeLinejoin="round"
      />
      {muted ? (
        <path
          d="M16.5 9.5L21 14M21 9.5L16.5 14"
          stroke="#ff8a70"
          strokeWidth="2.2"
          strokeLinecap="round"
        />
      ) : (
        <>
          <path
            d="M16.8 8.8C18.1 10.2 18.1 13.8 16.8 15.2"
            stroke="#ffe0a8"
            strokeWidth="2"
            strokeLinecap="round"
          />
          <path
            d="M19.5 6.3C21.8 8.9 21.8 15.1 19.5 17.7"
            stroke="#ffe0a8"
            strokeWidth="2"
            strokeLinecap="round"
            opacity="0.8"
          />
        </>
      )}
    </svg>
  );
}

export function IconPause() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
      <rect x="6" y="5" width="4.5" height="14" rx="1.4" fill="#ffe0a8" stroke="#241307" strokeWidth="1.5" />
      <rect x="13.5" y="5" width="4.5" height="14" rx="1.4" fill="#ffe0a8" stroke="#241307" strokeWidth="1.5" />
    </svg>
  );
}

export function IconRestart() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
      <path
        d="M5.5 12A6.5 6.5 0 1 1 7.6 16.8"
        stroke="#ffe0a8"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M5.5 6.8V12.2H10.8"
        stroke="#ffe0a8"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function IconRotatePiece() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
      <path
        d="M18.5 11.5A6.5 6.5 0 1 0 16.2 16.6"
        stroke="#fff3d6"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M18.5 6.5V11.8H13.3"
        stroke="#fff3d6"
        strokeWidth="2.2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function IconHardDrop() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
      <path
        d="M12 4V15M12 15L7.5 10.5M12 15L16.5 10.5"
        stroke="#fff3d6"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M6 19.5H18" stroke="#ffd285" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export function IconArrow({ dir }: { dir: 'left' | 'right' | 'down' }) {
  const rot = dir === 'left' ? 0 : dir === 'right' ? 180 : -90;
  return (
    <svg
      viewBox="0 0 24 24"
      className="h-5 w-5"
      style={{ transform: `rotate(${rot}deg)` }}
      fill="none"
      aria-hidden="true"
    >
      <path
        d="M15 5.5L8.5 12L15 18.5"
        stroke="#fff3d6"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
