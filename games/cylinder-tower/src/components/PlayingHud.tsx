import { ControlsHint, GameActions, LevelTitle } from '@arcade/game-ui';
import type { HudSnapshot } from '../game/types';
import {
  IconArrow,
  IconHardDrop,
  IconRotatePiece,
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
  return (
    <div onClickCapture={e => {
      if (e.detail && e.target instanceof Element) e.target.closest("button")?.blur();
    }} className="tower-hud pointer-events-none fixed inset-0 z-20 flex flex-col justify-between">
      <div className="tower-stats flex items-start justify-between gap-2">
        <div className="tower-score ui-score">
          <LevelTitle id={hud.isCustomLevel ? undefined : hud.levelId} name={hud.levelName} />
          <p>已消 {hud.clearedRows}/{hud.targetRows} 圈 · 速度 {Math.round(hud.speed)}</p>
          <p>得分 {Math.round(hud.score)} · 红线余量 {hud.headroomToDeath} 格</p>
          <div className="mt-1 h-1 overflow-hidden rounded-full bg-white/20">
            <div className="meter h-full" style={{ width: (100 * hud.clearedRows / hud.targetRows) + '%' }} />
          </div>
          {hud.combo >= 2 && <p>连消 ×{hud.combo}</p>}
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

        <div className="flex shrink-0 flex-col items-end gap-2">
          <GameActions muted={muted} onSound={onToggleMute} onRestart={onRestart} onPause={onPause} />
          <div className="tower-tools flex pointer-events-auto gap-1">
            <button type="button" className="ui-preview" disabled={!hud.canHold}
              title="暂存或交换方块 (C)" aria-label="暂存或交换方块" onClick={onHold}>
              暂存
              {hud.heldPiece ? (
                <NextPieceMiniPreview
                  type={hud.heldPiece}
                  specialKind={hud.heldSpecial}
                  specialCellIndex={hud.heldSpecialCellIndex}
                />
              ) : null}
            </button>
            <div className="ui-preview">
              下个
              <NextPieceMiniPreview
                type={hud.nextPiece}
                specialKind={hud.nextSpecial}
                specialCellIndex={hud.nextSpecialCellIndex}
              />
            </div>

          </div>
        </div>
      </div>

      <div className="flex flex-col items-center gap-2 sm:items-start">
        {/* Touch-friendly ergonomic controls for mobile & tablets */}
        <div className="ui-dock tower-controls pointer-events-auto flex items-center gap-2 sm:hidden">
          <button
            type="button"
            tabIndex={-1}
            aria-label="向左旋转圆塔"
            onClick={(e) => {
              e.currentTarget.blur();
              onMoveLeft();
            }}
            className="flex items-center justify-center"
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
            className="flex items-center justify-center"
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
            className="flex items-center justify-center"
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
            className="ui-primary flex items-center justify-center"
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
            className="flex items-center justify-center"
          >
            <IconArrow dir="right" />
          </button>
        </div>

        {/* Quiet desktop inline control hint over calm left cobalt sky */}
        <ControlsHint>← → 转塔 · ↑ 旋转 · ↓ 加速 · 空格瞬降 · C 暂存 · P 暂停</ControlsHint>
      </div>
    </div>
  );
}
