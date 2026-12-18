import React from 'react';
import type { SpecialBrickOnboarding } from '../game/types';
import { SPECIAL_META, SpecialBrickDiagram } from './GameIcons';

interface SpecialGuideModalProps {
  open: boolean;
  levelId: string;
  levelName: string;
  onboarding: SpecialBrickOnboarding | undefined;
  onDismiss: () => void;
}

export function SpecialGuideModal({
  open,
  levelId,
  levelName,
  onboarding,
  onDismiss,
}: SpecialGuideModalProps) {
  if (!open || !onboarding) return null;

  const meta = SPECIAL_META[onboarding.kind];

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#071832]/78 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="special-guide-title"
      data-testid="special-guide-modal"
    >
      <div className="brick-guide w-full max-w-md rounded-xl border-2 border-[#e8a352]/75 bg-[#0c274f] p-6 text-white shadow-[0_24px_54px_rgba(4,14,32,0.72)]">
        <div className="flex items-center justify-between gap-2">
          <span className="font-hud-mono text-xs font-bold tracking-wider text-[#ffdca2]">
            新手指引 · {levelId} {levelName}
          </span>
          <span
            className="font-hud-mono rounded-md border px-2 py-0.5 text-xs font-bold"
            style={{
              backgroundColor: meta.bg,
              borderColor: meta.color,
              color: meta.highlight,
            }}
          >
            {meta.shortLabel}
          </span>
        </div>

        <h2
          id="special-guide-title"
          className="mt-2.5 font-display text-2xl font-bold tracking-tight text-white"
        >
          {onboarding.title}
        </h2>

        <div className="mt-4 flex flex-col items-center gap-4 sm:flex-row sm:items-start">
          <SpecialBrickDiagram kind={onboarding.kind} />
          <p className="text-sm leading-relaxed text-[#e6f1ff]">{onboarding.summary}</p>
        </div>

        <div className="mt-4 rounded-lg border border-white/14 bg-[#091f40] px-3.5 py-2.5 text-xs leading-relaxed text-[#c6dcf7]">
          <span className="font-bold text-[#ffdca2]">小提示：</span>
          {onboarding.tip}
        </div>

        <button
          type="button"
          onClick={onDismiss}
          data-testid="special-guide-dismiss"
          className="mt-5 flex min-h-[46px] w-full items-center justify-center rounded-lg border-2 border-[#ffe0a6] bg-[#d97b28] px-5 py-2.5 text-base font-bold text-white shadow-[0_4px_0_#7d3e0c] transition-colors hover:bg-[#e58833] active:translate-y-0.5 cursor-pointer"
        >
          我知道了，开始挑战
        </button>
      </div>
    </div>
  );
}
