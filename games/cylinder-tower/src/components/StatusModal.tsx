import React from 'react';
import type { GameModeState, RunSummary } from '../game/types';

interface StatusModalProps {
  mode: GameModeState;
  summary: RunSummary | null;
  hasNextCampaignLevel: boolean;
  onResume: () => void;
  onRestart: () => void;
  onNextLevel: () => void;
  onOpenLevels: () => void;
  onReturnTitle: () => void;
}

function formatDuration(sec: number): string {
  const whole = Math.max(0, Math.round(sec));
  const m = Math.floor(whole / 60);
  const s = whole % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function StatusModal({
  mode,
  summary,
  hasNextCampaignLevel,
  onResume,
  onRestart,
  onNextLevel,
  onOpenLevels,
  onReturnTitle,
}: StatusModalProps) {
  if (mode !== 'paused' && mode !== 'gameover') return null;

  const isPaused = mode === 'paused';
  const isVictory = mode === 'gameover' && summary?.outcome === 'victory';

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-[#071832]/72 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="status-modal-title"
    >
      <div className="w-full max-w-md rounded-xl border-2 border-[#e8a352]/65 bg-[#0c274f] p-6 text-white shadow-[0_24px_48px_rgba(4,14,32,0.65)] sm:p-7">
        {/* Header */}
        <div className="flex flex-col gap-1 border-b border-white/12 pb-4">
          <span className="font-hud-mono text-xs font-semibold text-[#ffd999]">
            {summary ? `LEVEL ${summary.levelId} · ${summary.levelName}` : '圆塔方块'}
          </span>
          <h2 id="status-modal-title" className="font-display text-2xl font-bold tracking-tight">
            {isPaused ? '游戏暂停' : isVictory ? '关卡通过' : '触及封顶红线'}
          </h2>
          <p className="text-sm text-[#c8dcf5]">
            {isPaused
              ? '圆塔已静止，随时可以继续或切换关卡。'
              : isVictory
                ? '所有目标环层均已成功引爆消除！'
                : '方块堆叠触及红色封顶警戒线，本局结束。'}
          </p>
        </div>

        {/* Stat Tiles for Victory / Defeat */}
        {!isPaused && summary && (
          <div className="mt-5 grid grid-cols-3 gap-2.5">
            {isVictory ? (
              <>
                <div className="rounded-lg border border-white/12 bg-[#081c3a] p-3 text-center">
                  <div className="text-[11px] font-medium text-[#a9c5e8]">通关用时</div>
                  <div className="font-hud-mono mt-1 text-lg font-bold text-[#ffe2ad]">
                    {formatDuration(summary.elapsedSec)}
                  </div>
                </div>
                <div className="rounded-lg border border-white/12 bg-[#081c3a] p-3 text-center">
                  <div className="text-[11px] font-medium text-[#a9c5e8]">本局得分</div>
                  <div className="font-hud-mono mt-1 text-lg font-bold text-white">
                    {Math.round(summary.score)}
                  </div>
                </div>
                <div className="rounded-lg border border-white/12 bg-[#081c3a] p-3 text-center">
                  <div className="text-[11px] font-medium text-[#a9c5e8]">最高连消</div>
                  <div className="font-hud-mono mt-1 text-lg font-bold text-[#f7b25a]">
                    ×{Math.max(1, summary.maxCombo)}
                  </div>
                </div>
              </>
            ) : (
              <>
                <div className="rounded-lg border border-white/12 bg-[#081c3a] p-3 text-center">
                  <div className="text-[11px] font-medium text-[#a9c5e8]">已消行数</div>
                  <div className="font-hud-mono mt-1 text-lg font-bold text-[#ffe2ad]">
                    {summary.clearedRows}/{summary.targetRows}
                  </div>
                </div>
                <div className="rounded-lg border border-white/12 bg-[#081c3a] p-3 text-center">
                  <div className="text-[11px] font-medium text-[#a9c5e8]">得分 / 最高</div>
                  <div className="font-hud-mono mt-1 text-base font-bold text-white">
                    {Math.round(summary.score)} / {Math.round(summary.bestScore)}
                  </div>
                </div>
                <div className="rounded-lg border border-white/12 bg-[#081c3a] p-3 text-center">
                  <div className="text-[11px] font-medium text-[#a9c5e8]">到达速度</div>
                  <div className="font-hud-mono mt-1 text-lg font-bold text-[#f7b25a]">
                    {String(summary.finalSpeed).padStart(3, '0')}
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* Primary & Secondary Action Buttons */}
        <div className="mt-6 flex flex-col gap-2.5">
          {isPaused ? (
            <button
              type="button"
              onClick={onResume}
              className="min-h-[46px] w-full rounded-lg border-2 border-[#ffe0a6] bg-[#d97b28] px-5 py-2.5 text-sm font-bold text-white shadow-[0_4px_0_#7d3e0c] transition-colors hover:bg-[#e58833] cursor-pointer"
            >
              继续游戏
            </button>
          ) : isVictory && hasNextCampaignLevel ? (
            <button
              type="button"
              data-start="true"
              onClick={onNextLevel}
              className="min-h-[46px] w-full rounded-lg border-2 border-[#ffe0a6] bg-[#d97b28] px-5 py-2.5 text-sm font-bold text-white shadow-[0_4px_0_#7d3e0c] transition-colors hover:bg-[#e58833] cursor-pointer"
            >
              进入下一关
            </button>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={onRestart}
              className="min-h-[46px] w-full rounded-lg border-2 border-[#ffe0a6] bg-[#d97b28] px-5 py-2.5 text-sm font-bold text-white shadow-[0_4px_0_#7d3e0c] transition-colors hover:bg-[#e58833] cursor-pointer"
            >
              {isVictory ? '再玩一次' : '再试一次'}
            </button>
          )}

          <div className="grid grid-cols-2 gap-2.5">
            {(!isPaused && isVictory && hasNextCampaignLevel) || isPaused ? (
              <button
                type="button"
                onClick={onRestart}
                className="min-h-[42px] rounded-lg border border-white/25 bg-[#12366b] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#194687] cursor-pointer"
              >
                重玩本关
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenLevels}
                className="min-h-[42px] rounded-lg border border-white/25 bg-[#12366b] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#194687] cursor-pointer"
              >
                关卡选择
              </button>
            )}

            {isPaused || (isVictory && hasNextCampaignLevel) ? (
              <button
                type="button"
                onClick={onOpenLevels}
                className="min-h-[42px] rounded-lg border border-white/25 bg-[#12366b] px-4 py-2 text-sm font-semibold text-white transition-colors hover:bg-[#194687] cursor-pointer"
              >
                关卡选择
              </button>
            ) : (
              <button
                type="button"
                onClick={onReturnTitle}
                className="min-h-[42px] rounded-lg border border-white/20 bg-[#092042] px-4 py-2 text-sm font-semibold text-[#cde0f7] transition-colors hover:bg-[#12366b] hover:text-white cursor-pointer"
              >
                返回标题
              </button>
            )}
          </div>

          {(isPaused || (isVictory && hasNextCampaignLevel)) && (
            <button
              type="button"
              onClick={onReturnTitle}
              className="min-h-[40px] w-full rounded-lg border border-white/15 bg-transparent px-4 py-2 text-xs font-semibold text-[#b8d2f2] transition-colors hover:bg-white/8 hover:text-white cursor-pointer"
            >
              返回标题画面
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
