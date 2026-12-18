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

export function IconRotatePiece() {
  return (
    <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" aria-hidden="true">
      <path
        d="M18.5 11.5A6.5 6.5 0 1 0 16.2 16.6"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M18.5 6.5V11.8H13.3"
        stroke="currentColor"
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
        stroke="currentColor"
        strokeWidth="2.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path d="M6 19.5H18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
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
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
