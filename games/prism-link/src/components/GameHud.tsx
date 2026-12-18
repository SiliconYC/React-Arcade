import { Crosshair, Lightbulb, Pause, RotateCcw, Trophy } from 'lucide-react';
import { CopyBundle } from '../game/i18n';
import { CourseDefinition, InteractionTool, Locale, PairColorId } from '../game/types';
import { PairSymbolIcon } from './PairSymbolIcon';

interface GameHudProps {
  course: CourseDefinition;
  linkedMap: Record<PairColorId, boolean>;
  linkedCount: number;
  moves: number;
  tool: InteractionTool;
  canUndo: boolean;
  solved: boolean;
  victoryDismissed: boolean;
  locale: Locale;
  copy: CopyBundle;
  onToolChange: (tool: InteractionTool) => void;
  onUndo: () => void;
  onHint: () => void;
  onCenter: () => void;
  onPause: () => void;
  onReopenVictory: () => void;
}

export function GameHud({
  course,
  linkedMap,
  linkedCount,
  moves,
  tool,
  canUndo,
  solved,
  victoryDismissed,
  locale,
  copy,
  onToolChange,
  onUndo,
  onHint,
  onCenter,
  onPause,
  onReopenVictory,
}: GameHudProps) {
  const totalPairs = course.pairs.length;
  const courseTitle = locale === 'zh' ? course.nameZh : course.name;

  return (
    <div className="cube-hud">
      {/* Top Bar: Course HUD Card (left) + Pause Button (right) */}
      <div className="cube-info flex items-start justify-between gap-2 w-full max-w-5xl mx-auto">
        <div className="pointer-events-auto rounded-2xl bg-[#12192e]/90 border border-white/12 px-4 py-3 shadow-lg min-w-0 sm:min-w-[248px]">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold tracking-wider text-slate-300/80 uppercase">
            <span>{copy.coursePrefix(course.id)}</span>
            <span aria-hidden="true">·</span>
            <span>{copy.packLabel(course.pack)}</span>
          </div>

          <h1 className="text-lg sm:text-xl font-bold text-white tracking-tight leading-snug mt-0.5">
            {courseTitle}
          </h1>

          <div className="flex items-center gap-2 text-xs sm:text-[13px] text-slate-200/90 mt-1 font-tabular">
            <span>{copy.linkedCount(linkedCount, totalPairs)}</span>
            <span aria-hidden="true" className="text-slate-400">
              ·
            </span>
            <span>{copy.movesCount(moves)}</span>
          </div>

          <div className="flex items-center gap-2 mt-2" aria-label="Pair link progress">
            {course.pairs.map((pair) => (
              <PairSymbolIcon
                key={pair.color}
                color={pair.color}
                linked={!!linkedMap[pair.color]}
                size={16}
              />
            ))}
          </div>
        </div>

        <div className="cube-actions pointer-events-auto flex items-center gap-2">
          {solved && victoryDismissed && (
            <button
              type="button"
              aria-label={copy.viewResult}
              onClick={onReopenVictory}
              className="flex items-center gap-2 rounded-xl bg-[#f2cb4c] hover:bg-[#f7d86e] text-[#131a30] font-semibold text-sm px-4 py-2.5 shadow-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Trophy className="w-4 h-4" />
              <span>{copy.viewResult}</span>
            </button>
          )}

          <button
            type="button"
            aria-label={copy.pause}
            onClick={onPause}
            className="flex items-center gap-2 rounded-xl bg-[#12192e]/90 hover:bg-[#1d2848] border border-white/15 text-slate-100 font-semibold text-sm px-4 py-2.5 shadow-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Pause className="w-4 h-4 fill-current" />
            <span>{copy.pause}</span>
          </button>
        </div>
      </div>

      {/* Bottom Two-Row Control Dock (Faithful to Video) */}
      {(!solved || victoryDismissed) && (
        <div className="cube-dock w-full max-w-[360px] mx-auto flex flex-col gap-2.5">
          {/* Row 1: Draw | Orbit */}
          <div className="pointer-events-auto grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => onToolChange('draw')}
              aria-pressed={tool === 'draw'}
              className={`h-11 sm:h-12 rounded-xl font-semibold text-sm sm:text-[15px] border transition-colors whitespace-nowrap cursor-pointer ${
                tool === 'draw'
                  ? 'bg-[#4b6699] border-[#7798d4] text-white shadow-md'
                  : 'bg-[#141c33]/92 border-white/14 text-slate-200 hover:bg-[#1d2847]'
              }`}
            >
              {copy.draw}
            </button>
            <button
              type="button"
              onClick={() => onToolChange('orbit')}
              aria-pressed={tool === 'orbit'}
              className={`h-11 sm:h-12 rounded-xl font-semibold text-sm sm:text-[15px] border transition-colors whitespace-nowrap cursor-pointer ${
                tool === 'orbit'
                  ? 'bg-[#4b6699] border-[#7798d4] text-white shadow-md'
                  : 'bg-[#141c33]/92 border-white/14 text-slate-200 hover:bg-[#1d2847]'
              }`}
            >
              {copy.orbit}
            </button>
          </div>

          {/* Row 2: Undo | Hint | Center */}
          <div className="pointer-events-auto grid grid-cols-3 gap-2.5">
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              className={`h-14 sm:h-[60px] rounded-xl border flex flex-col items-center justify-center gap-1 text-xs sm:text-[13px] font-semibold transition-colors whitespace-nowrap ${
                canUndo
                  ? 'bg-[#141c33]/92 border-white/14 text-slate-100 hover:bg-[#1d2847] cursor-pointer'
                  : 'bg-[#141c33]/55 border-white/8 text-slate-500 cursor-not-allowed'
              }`}
            >
              <RotateCcw className="w-4 h-4" />
              <span>{copy.undo}</span>
            </button>

            <button
              type="button"
              onClick={onHint}
              disabled={solved}
              className={`h-14 sm:h-[60px] rounded-xl border flex flex-col items-center justify-center gap-1 text-xs sm:text-[13px] font-semibold transition-colors whitespace-nowrap ${
                !solved
                  ? 'bg-[#141c33]/92 border-white/14 text-slate-100 hover:bg-[#1d2847] cursor-pointer'
                  : 'bg-[#141c33]/55 border-white/8 text-slate-500 cursor-not-allowed'
              }`}
            >
              <Lightbulb className="w-4 h-4" />
              <span>{copy.hint}</span>
            </button>

            <button
              type="button"
              onClick={onCenter}
              className="h-14 sm:h-[60px] rounded-xl bg-[#141c33]/92 hover:bg-[#1d2847] border border-white/14 text-slate-100 flex flex-col items-center justify-center gap-1 text-xs sm:text-[13px] font-semibold transition-colors whitespace-nowrap cursor-pointer"
            >
              <Crosshair className="w-4 h-4" />
              <span>{copy.center}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
