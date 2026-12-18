import React from 'react';
import type { HudSnapshot } from '../game/types';
import {
  IconArrow,
  IconHardDrop,
  IconPause,
  IconRestart,
  IconRotatePiece,
  IconSound,
  NextPieceMiniPreview,
  SPECIAL_META,
} from './GameIcons';

interface PlayingHudProps {
  hud: HudSnapshot;
  muted: boolean;
  hasOnboarding?: boolean;
  onOpenGuide?: () => void;
  onToggleMute: () => void;
  onPause: () => void;
  onRestart: () => void;
  onMoveLeft: () => void;
  onMoveRight: () => void;
  onRotate: () => void;
  onHardDrop: () => void;
  onHold: () => void;
  onSoftDropStart: () => void;
  onSoftDropEnd: () => void;
}

export function PlayingHud({
  hud,
  muted,
  hasOnboarding = false,
  onOpenGuide,
  onToggleMute,
  onPause,
  onRestart,
  onMoveLeft,
  onMoveRight,
  onRotate,
  onHardDrop,
  onHold,
  onSoftDropStart,
  onSoftDropEnd,
}: PlayingHudProps) {
  const speedText = String(Math.round(hud.speed)).padStart(3, '0');
  const progressPct = Math.min(100, Math.round((hud.clearedRows / Math.max(1, hud.targetRows)) * 100));

  return (
    <div className="tower-hud pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-3.5 sm:p-6">
      {/* Top Perimeter Clusters — faithful to the clean video layout */}
      <div className="tower-stats flex items-start justify-between gap-2 sm:gap-4">
        {/* Top-Left: Level + Progress + Score */}
        <div className="tower-score flex min-w-0 flex-col gap-1 sm:gap-1.5">
          <div className="tower-level flex items-baseline gap-2">
            <span className="font-hud-mono truncate text-base font-bold tracking-tight text-white hud-text-shadow sm:text-2xl">
              level: {hud.levelId}
            </span>
            <span className="hidden truncate text-xs font-semibold text-[#ffe0a8] hud-text-shadow sm:inline">
              {hud.levelName}
            </span>
          </div>

          {/* World-matched ceramic progress bar */}
          <div className="tower-progress flex items-center gap-2">
            <div
              className="h-1.5 w-20 overflow-hidden rounded-full border border-[#5c2d0c]/80 bg-[#0b274d]/75 sm:h-2 sm:w-36"
              aria-label={`消除进度 ${hud.clearedRows} / ${hud.targetRows}`}
            >
              <div
                className="h-full origin-left bg-[#f5a74c] transition-transform duration-200"
                style={{ transform: `scaleX(${progressPct / 100})` }}
              />
            </div>
            <span className="font-hud-mono whitespace-nowrap text-[11px] font-bold text-[#ffe5b8] hud-text-shadow sm:text-xs">
              {hud.clearedRows}/{hud.targetRows}行
            </span>
          </div>

          <div className="tower-points flex flex-wrap items-center gap-x-2.5 text-[11px] font-semibold text-white/95 hud-text-shadow sm:text-xs">
            <span className="font-hud-mono whitespace-nowrap">得分 {Math.round(hud.score)}</span>
            {hud.combo >= 2 && (
              <span className="font-display whitespace-nowrap font-bold text-[#ffd26a]">
                连消 ×{hud.combo}
              </span>
            )}
            <span
              className={`font-hud-mono whitespace-nowrap font-bold ${
                hud.headroomToDeath <= 1
                  ? 'text-[#ff786b]'
                  : hud.headroomToDeath <= 2
                    ? 'text-[#ffb56b]'
                    : 'text-[#cde2ff]'
              }`}
            >
              红线余量 {hud.headroomToDeath}格
            </span>
          </div>

          {hasOnboarding && onOpenGuide && (
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onOpenGuide();
              }}
              className="pointer-events-auto mt-0.5 self-start rounded-lg border border-[#ffd89c]/45 bg-[#0c2a54]/86 px-2.5 py-1 text-[11px] font-semibold text-[#ffe4b5] shadow-[0_3px_8px_rgba(9,24,52,0.35)] transition-colors hover:border-[#ffdca2] hover:bg-[#153e78] cursor-pointer"
            >
              新砖指引
            </button>
          )}

          {hud.lastSpecialCallout && (
            <div
              className="mt-0.5 flex items-center gap-1.5 self-start rounded-lg border px-2 py-0.5 text-[11px] font-bold shadow-[0_3px_8px_rgba(9,24,52,0.4)]"
              style={{
                backgroundColor: SPECIAL_META[hud.lastSpecialCallout.kind].bg,
                borderColor: SPECIAL_META[hud.lastSpecialCallout.kind].color,
                color: SPECIAL_META[hud.lastSpecialCallout.kind].highlight,
              }}
            >
              <span className="font-hud-mono">
                [{SPECIAL_META[hud.lastSpecialCallout.kind].badgeChar}]
              </span>
              <span>{hud.lastSpecialCallout.label}</span>
              <span className="text-white/90">· {hud.lastSpecialCallout.detail}</span>
            </div>
          )}
        </div>

        {/* Top-Right: Speed + Utility Buttons + Compact Next Piece */}
        <div className="tower-speed flex shrink-0 flex-col items-end gap-1.5 sm:gap-2">
          <span className="font-hud-mono whitespace-nowrap text-base font-bold tracking-tight text-white hud-text-shadow sm:text-2xl">
            speed: {speedText}
          </span>

          <div className="tower-tools pointer-events-auto flex items-center gap-1.5 sm:gap-2">
            {/* Compact Hold / Swap Piece Button */}
            <button
              type="button"
              tabIndex={-1}
              aria-label="暂存/交换方块 (C)"
              title="暂存/交换方块 [C]"
              onClick={(e) => {
                e.currentTarget.blur();
                onHold();
              }}
              className={`flex h-9 min-w-9 items-center justify-center gap-1 rounded-lg border px-2 py-0.5 shadow-[0_4px_10px_rgba(9,24,52,0.35)] transition-colors sm:h-10 sm:gap-1.5 sm:px-2.5 cursor-pointer ${
                hud.canHold
                  ? 'border-[#ffd89c]/40 bg-[#0c2a54]/84 hover:border-[#ffdca2] hover:bg-[#153e78]'
                  : 'border-white/15 bg-[#091f40]/75 opacity-60'
              }`}
            >
              <span className="hidden whitespace-nowrap text-[11px] font-semibold text-[#c9e1ff] sm:inline">
                暂存
              </span>
              {hud.heldPiece ? (
                <NextPieceMiniPreview
                  type={hud.heldPiece}
                  specialKind={hud.heldSpecial}
                  specialCellIndex={hud.heldSpecialCellIndex}
                />
              ) : (
                <span className="font-hud-mono text-[11px] font-bold text-[#9ec0e6]">C</span>
              )}
            </button>

            {/* Compact Next Piece Preview */}
            <div
              className="flex h-9 items-center gap-1 rounded-lg border border-[#ffd89c]/35 bg-[#0c2a54]/84 px-2 py-0.5 shadow-[0_4px_10px_rgba(9,24,52,0.35)] sm:h-10 sm:gap-1.5 sm:px-2.5"
              title="下一个方块"
            >
              <span className="hidden whitespace-nowrap text-[11px] font-semibold text-[#ffdca2] sm:inline">
                下个
              </span>
              <NextPieceMiniPreview
                type={hud.nextPiece}
                specialKind={hud.nextSpecial}
                specialCellIndex={hud.nextSpecialCellIndex}
              />
            </div>

            <button
              type="button"
              tabIndex={-1}
              aria-label={muted ? '开启音效 (M)' : '静音 (M)'}
              title={muted ? '开启音效 [M]' : '静音 [M]'}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleMute();
              }}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#ffd89c]/35 bg-[#0c2a54]/84 shadow-[0_4px_10px_rgba(9,24,52,0.35)] transition-colors hover:border-[#ffdca2] hover:bg-[#153e78] sm:h-10 sm:w-10 cursor-pointer"
            >
              <IconSound muted={muted} />
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="重新开始 (R)"
              title="重新开始 [R]"
              onClick={(e) => {
                e.currentTarget.blur();
                onRestart();
              }}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#ffd89c]/35 bg-[#0c2a54]/84 shadow-[0_4px_10px_rgba(9,24,52,0.35)] transition-colors hover:border-[#ffdca2] hover:bg-[#153e78] sm:h-10 sm:w-10 cursor-pointer"
            >
              <IconRestart />
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="暂停游戏 (P)"
              title="暂停游戏 [P]"
              onClick={(e) => {
                e.currentTarget.blur();
                onPause();
              }}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-[#ffd89c]/35 bg-[#0c2a54]/84 shadow-[0_4px_10px_rgba(9,24,52,0.35)] transition-colors hover:border-[#ffdca2] hover:bg-[#153e78] sm:h-10 sm:w-10 cursor-pointer"
            >
              <IconPause />
            </button>
          </div>
        </div>
      </div>

      {/* Bottom Perimeter: Touch buttons on mobile, whisper-quiet left-aligned sky hint on desktop */}
      <div className="flex flex-col items-center gap-2 sm:items-start">
        {/* Touch-friendly ergonomic controls for mobile & tablets */}
        <div className="tower-controls pointer-events-auto flex items-center gap-2 sm:hidden">
          <button
            type="button"
            tabIndex={-1}
            aria-label="向左旋转圆塔"
            onClick={(e) => {
              e.currentTarget.blur();
              onMoveLeft();
            }}
            className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#ffd89c]/45 bg-[#0c2a54]/88 active:bg-[#d97b28]"
          >
            <IconArrow dir="left" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="旋转方块"
            onClick={(e) => {
              e.currentTarget.blur();
              onRotate();
            }}
            className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#ffd89c]/45 bg-[#0c2a54]/88 active:bg-[#d97b28]"
          >
            <IconRotatePiece />
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="加速下落"
            onPointerDown={(e) => {
              e.currentTarget.blur();
              onSoftDropStart();
            }}
            onPointerUp={onSoftDropEnd}
            onPointerLeave={onSoftDropEnd}
            onPointerCancel={onSoftDropEnd}
            className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#ffd89c]/45 bg-[#0c2a54]/88 active:bg-[#d97b28]"
          >
            <IconArrow dir="down" />
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="瞬间下落"
            onClick={(e) => {
              e.currentTarget.blur();
              onHardDrop();
            }}
            className="flex h-12 w-14 items-center justify-center rounded-xl border border-[#ffe0a6]/70 bg-[#d97b28]/95 active:bg-[#e58833]"
          >
            <IconHardDrop />
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="向右旋转圆塔"
            onClick={(e) => {
              e.currentTarget.blur();
              onMoveRight();
            }}
            className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#ffd89c]/45 bg-[#0c2a54]/88 active:bg-[#d97b28]"
          >
            <IconArrow dir="right" />
          </button>
        </div>

        {/* Quiet desktop inline control hint over calm left cobalt sky */}
        <p className="tower-keys hidden text-xs font-medium text-white/88 hud-text-shadow sm:block">
          ← / → 转塔 · ↑ 旋转 · ↓ 加速 · 空格 瞬降 · C 暂存 · P 暂停
        </p>
      </div>
    </div>
  );
}
