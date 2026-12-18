import React from 'react';
import type { LevelDefinition } from '../game/types';
import { TitleEmblem } from './GameIcons';

interface TitleOverlayProps {
  selectedLevel: LevelDefinition;
  highestUnlockedCount: number;
  totalLevels: number;
  bestScore: number;
  onStart: () => void;
  onOpenLevels: () => void;
  onOpenCustomEditor: () => void;
}

export function TitleOverlay({
  selectedLevel,
  highestUnlockedCount,
  totalLevels,
  bestScore,
  onStart,
  onOpenLevels,
  onOpenCustomEditor,
}: TitleOverlayProps) {
  return (
    <div className="tower-title fixed inset-0 z-20 flex flex-col justify-between overflow-y-auto p-6 sm:p-10 lg:p-14">
      {/* Main negative-space region: left third on desktop, top sky on mobile */}
      <div className="flex max-w-md flex-col items-start gap-6">
        <TitleEmblem />

        <div className="flex flex-col gap-1.5 text-sm text-[#e3effd] hud-text-shadow">
          <div className="flex flex-wrap items-center gap-2 font-hud-mono text-xs text-[#ffdca2]">
            <span>当前关卡 {selectedLevel.id}</span>
            <span aria-hidden="true">·</span>
            <span>{selectedLevel.name}</span>
            {bestScore > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <span>最高 {bestScore}</span>
              </>
            )}
          </div>
          <p className="max-w-xs text-sm leading-relaxed text-white/90">
            旋转 3D 圆柱砖塔，将下落方块精准嵌入塔身刻槽，填满整圈即可引爆碎裂。
          </p>
        </div>

        {/* Primary CTA + Secondary Actions (<= 3 menu actions total) */}
        <div className="tower-menu flex flex-col items-start gap-3 pt-1">
          <button
            type="button"
            data-start="true"
            onClick={onStart}
            className="inline-flex min-h-[48px] items-center justify-center gap-2.5 rounded-lg border-2 border-[#ffe0a6] bg-[#d97b28] px-8 py-3 text-base font-bold tracking-wide text-white shadow-[0_6px_0_#7d3e0c,0_12px_24px_rgba(9,24,52,0.45)] transition-transform duration-150 hover:-translate-y-0.5 hover:bg-[#e58833] active:translate-y-0.5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#ffe0a6] whitespace-nowrap cursor-pointer"
          >
            <span>开始游戏</span>
            <span className="font-hud-mono text-xs text-[#ffe7bc]">Enter</span>
          </button>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={onOpenLevels}
              className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg border border-white/30 bg-[#0d2d5c]/88 px-4 py-2 text-sm font-semibold text-white shadow-[0_4px_12px_rgba(9,24,52,0.35)] transition-colors duration-150 hover:border-[#ffdca2]/70 hover:bg-[#133b75] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white whitespace-nowrap cursor-pointer"
            >
              <span>关卡选择</span>
              <span className="font-hud-mono text-xs text-[#ffdca2]">
                {highestUnlockedCount}/{totalLevels}
              </span>
            </button>

            <button
              type="button"
              onClick={onOpenCustomEditor}
              className="inline-flex min-h-[42px] items-center justify-center rounded-lg border border-white/25 bg-[#0d2d5c]/80 px-4 py-2 text-sm font-semibold text-[#e6f1ff] shadow-[0_4px_12px_rgba(9,24,52,0.3)] transition-colors duration-150 hover:border-[#ffdca2]/70 hover:bg-[#133b75] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white whitespace-nowrap cursor-pointer"
            >
              自定义关卡 JSON
            </button>
          </div>
        </div>
      </div>

      {/* Single flat borderless inline control hint in bottom safe margin */}
      <div className="flex items-center justify-center sm:justify-start">
        <p className="tower-keys text-xs font-medium tracking-wide text-white/85 hud-text-shadow">
          A / D 或 ← / → 旋转圆塔 · W / ↑ 旋转方块 · S / ↓ 加速 · 空格 瞬降 · 拖拽屏幕亦可旋转
        </p>
        <p className="tower-gestures text-xs hud-text-shadow">左右滑动转塔 · 点按旋转方块 · 下滑瞬降</p>
      </div>
    </div>
  );
}
