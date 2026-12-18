import { Pencil, Orbit, Lightbulb } from 'lucide-react';
import { GameActions, LevelTitle, GameIcon } from '@arcade/game-ui';
import { CourseDefinition, InteractionTool, PairColorId } from '../game/types';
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
  muted: boolean;
  onSound: () => void;
  onRestart: () => void;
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
  muted,
  onSound,
  onRestart,
  onToolChange,
  onUndo,
  onHint,
  onCenter,
  onPause,
  onReopenVictory,
}: GameHudProps) {
  const totalPairs = course.pairs.length;

  return (
    <div className="cube-hud">
      {/* Top Bar: Course HUD Card (left) + Pause Button (right) */}
      <div className="cube-info flex items-start justify-between gap-2 w-full max-w-5xl mx-auto">
        <div className="ui-score">
          <LevelTitle id={course.id} name={course.nameZh} />
          <p>已连 {linkedCount}/{totalPairs} · {moves} 步</p>
          <div className="sockets flex flex-wrap mt-1.5" aria-label="连线进度">
            {course.pairs.map((pair) => (
              <PairSymbolIcon
                key={pair.color}
                color={pair.color}
                linked={!!linkedMap[pair.color]}
                size={18}
              />
            ))}
          </div>
        </div>

        <GameActions muted={muted} onSound={onSound} onRestart={onRestart}
          onPause={onPause} onResult={solved && victoryDismissed ? onReopenVictory : undefined} />
      </div>

      {(!solved || victoryDismissed) && (
        <div className="cube-dock ui-dock">
          <button onClick={() => onToolChange('draw')} aria-pressed={tool === 'draw'} aria-label="连线" title="连线"><Pencil /></button>
          <button onClick={() => onToolChange('orbit')} aria-pressed={tool === 'orbit'} aria-label="旋转" title="旋转"><Orbit /></button>
          <button onClick={onUndo} disabled={!canUndo} aria-label="撤销" title="撤销"><GameIcon name="return" /></button>
          <button onClick={onHint} disabled={solved} aria-label="提示" title="提示"><Lightbulb /></button>
          <button onClick={onCenter} aria-label="回正" title="回正"><GameIcon name="target" /></button>
        </div>
      )}
    </div>
  );
}
