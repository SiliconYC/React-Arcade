import { Panel } from '@arcade/game-ui';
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
    <Panel title={onboarding.title} onClose={onDismiss}>
      <div className="brick-guide" data-testid="special-guide-modal">
        <div className="flex items-center justify-between gap-2">
          <span className="font-hud-mono text-xs font-bold tracking-wider text-slate-600">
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


        <div className="mt-4 flex flex-col items-center gap-4 sm:flex-row sm:items-start">
          <SpecialBrickDiagram kind={onboarding.kind} />
          <p className="text-sm leading-relaxed text-slate-700">{onboarding.summary}</p>
        </div>

        <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs leading-relaxed text-slate-600">
          <span className="font-bold text-slate-900">小提示：</span>
          {onboarding.tip}
        </div>

        <button
          type="button"
          onClick={onDismiss}
          data-testid="special-guide-dismiss"
          className="mt-5 ui-btn primary"
        >
          我知道了，开始挑战
        </button>
      </div>
    </Panel>
  );
}
