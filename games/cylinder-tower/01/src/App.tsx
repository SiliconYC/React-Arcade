import React, { useCallback, useEffect, useRef, useState } from 'react';
import { LevelDrawerModal } from './components/LevelDrawerModal';
import { PlayingHud } from './components/PlayingHud';
import { SpecialGuideModal } from './components/SpecialGuideModal';
import { StartScreen, StatusPanel, formatDuration } from '@arcade/game-ui';
import { TowerAudioEngine } from './game/audio';
import { CylindricalTowerEngine } from './game/engine';
import { TowerGesture } from './game/gesture';
import { CAMPAIGN_LEVELS } from './game/levels';
import { loadProgress, saveProgress, type PlayerProgress } from './game/storage';
import { TowerSceneController } from './game/TowerSceneController';
import type {
  GameModeState,
  HudSnapshot,
  LevelDefinition,
  RunSummary,
} from './game/types';

function resolveInitialQueryOptions(): { autostart: boolean; initialStageIdx: number } {
  const params = new URLSearchParams(window.location.search);
  const autostart = params.get('autostart') === '1';
  const reqLevel = params.get('level');
  let initialStageIdx = 0;
  if (reqLevel) {
    const found = CAMPAIGN_LEVELS.findIndex((l) => l.id === reqLevel);
    if (found >= 0) initialStageIdx = found;
  }
  return { autostart, initialStageIdx };
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);

  const [progress, setProgress] = useState<PlayerProgress>(() => loadProgress());
  const progressRef = useRef<PlayerProgress>(progress);
  progressRef.current = progress;

  const initialQuery = useRef(resolveInitialQueryOptions());

  const [selectedStageIdx, setSelectedStageIdx] = useState<number>(
    initialQuery.current.initialStageIdx,
  );
  const [activeLevel, setActiveLevel] = useState<LevelDefinition>(
    CAMPAIGN_LEVELS[initialQuery.current.initialStageIdx] ?? CAMPAIGN_LEVELS[0],
  );
  const [isCustomLevel, setIsCustomLevel] = useState<boolean>(false);

  const [mode, setMode] = useState<GameModeState>(
    initialQuery.current.autostart ? 'playing' : 'title',
  );
  const modeRef = useRef<GameModeState>(mode);
  modeRef.current = mode;

  const [levelDrawerOpen, setLevelDrawerOpen] = useState(false);
  const [levelDrawerTab, setLevelDrawerTab] = useState<'campaign' | 'custom'>('campaign');
  const levelDrawerOpenRef = useRef(false);
  levelDrawerOpenRef.current = levelDrawerOpen;

  // Progressive onboarding modal when entering a level that introduces an unseen special brick
  const [guideOpen, setGuideOpen] = useState<boolean>(() => {
    const startLvl = CAMPAIGN_LEVELS[initialQuery.current.initialStageIdx] ?? CAMPAIGN_LEVELS[0];
    return Boolean(
      initialQuery.current.autostart &&
        startLvl.onboarding &&
        !progress.seenSpecialTutorials.includes(startLvl.onboarding.kind),
    );
  });
  const guideOpenRef = useRef(guideOpen);
  guideOpenRef.current = guideOpen;

  const [runSummary, setRunSummary] = useState<RunSummary | null>(null);

  // Stable simulation & renderer instances (never torn down on HUD re-render)
  const audioRef = useRef<TowerAudioEngine | null>(null);
  const engineRef = useRef<CylindricalTowerEngine | null>(null);
  const gesture = useRef<TowerGesture | null>(null);
  const sceneRef = useRef<TowerSceneController | null>(null);

  if (!audioRef.current) {
    audioRef.current = new TowerAudioEngine(progress.muted);
  }
  if (!engineRef.current) {
    const startLvl = CAMPAIGN_LEVELS[initialQuery.current.initialStageIdx] ?? CAMPAIGN_LEVELS[0];
    engineRef.current = new CylindricalTowerEngine(startLvl, {
      stageIndex: initialQuery.current.initialStageIdx,
      isCustomLevel: false,
      bestScore: progress.bestScores[startLvl.id] ?? 0,
    });
  }

  const [hud, setHud] = useState<HudSnapshot>(() => engineRef.current!.getHudSnapshot());

  // Mirror state machine to document.body.dataset.state immediately
  useEffect(() => {
    document.body.dataset.state = mode;
    document.body.dataset.level = activeLevel.id;
    sceneRef.current?.setMode(mode);
  }, [mode, activeLevel.id]);

  // Pause falling gravity whenever an overlay modal (onboarding guide or level drawer) is open
  useEffect(() => {
    sceneRef.current?.setExternalPause(guideOpen || levelDrawerOpen);
  }, [guideOpen, levelDrawerOpen]);

  // Persist progress whenever it updates
  useEffect(() => {
    saveProgress(progress);
  }, [progress]);

  // Helper to commit end-of-run progress and open victory/defeat modal
  const handleEngineGameOver = useCallback((summary: RunSummary) => {
    setRunSummary(summary);
    setMode('gameover');
    document.body.dataset.state = 'gameover';

    if (summary.outcome === 'victory') {
      audioRef.current?.playVictory();
    } else {
      audioRef.current?.playDefeat();
    }

    setProgress((prev) => {
      const nextBest = {
        ...prev.bestScores,
        [summary.levelId]: Math.max(prev.bestScores[summary.levelId] ?? 0, summary.score),
      };
      const nextCleared =
        summary.outcome === 'victory' && !prev.clearedLevelIds.includes(summary.levelId)
          ? [...prev.clearedLevelIds, summary.levelId]
          : prev.clearedLevelIds;

      const stageIdx = CAMPAIGN_LEVELS.findIndex((l) => l.id === summary.levelId);
      const nextHighest =
        summary.outcome === 'victory' && stageIdx >= 0
          ? Math.min(CAMPAIGN_LEVELS.length - 1, Math.max(prev.highestUnlockedStage, stageIdx + 1))
          : prev.highestUnlockedStage;

      return {
        ...prev,
        bestScores: nextBest,
        clearedLevelIds: nextCleared,
        highestUnlockedStage: nextHighest,
      };
    });
  }, []);

  const gameOverCbRef = useRef(handleEngineGameOver);
  gameOverCbRef.current = handleEngineGameOver;

  // 开始画面复用封面，进入关卡后再初始化 WebGL。
  const showScene = mode !== 'title';
  useEffect(() => {
    if (!showScene) return;
    const container = canvasMountRef.current;
    const engine = engineRef.current;
    const audio = audioRef.current;
    if (!container || !engine || !audio) return;

    let hudAccum = 0;
    let lastHudKey = '';

    const controller = new TowerSceneController(container, engine, audio, (dt) => {
      hudAccum += dt;
      if (hudAccum < 0.1) return; // <= 10 Hz HUD sync
      hudAccum = 0;

      const snap = engine.getHudSnapshot();
      const key = `${snap.levelId}|${snap.speed}|${snap.score}|${snap.clearedRows}|${snap.combo}|${snap.nextPiece}|${snap.nextSpecial ?? ''}|${snap.heldPiece ?? ''}|${snap.heldSpecial ?? ''}|${snap.canHold ? 1 : 0}|${snap.headroomToDeath}|${Math.round(snap.dangerRatio * 20)}|${snap.lastSpecialCallout?.id ?? 0}`;
      if (key !== lastHudKey) {
        lastHudKey = key;
        setHud(snap);
        document.body.dataset.cleared = String(snap.clearedRows);
      }
    });

    engine.setCallbacks({
      getDropPreview: () => gesture.current?.previewRows ?? 0,
      onRowCleared: (ev) => controller.spawnRowClearExplosion(ev),
      onPieceLocked: (ev) => {
        gesture.current = null;
        controller.spawnLockImpact(ev);
      },
      onSpecialTrigger: (ev) => controller.spawnSpecialEffect(ev),
      onRotateTower: () => audio.playRotateTower(),
      onRotatePiece: () => audio.playRotatePiece(),
      onHold: () => {
        gesture.current = null;
        audio.playHold();
      },
      onGameOver: (summary) => gameOverCbRef.current(summary),
    });

    sceneRef.current = controller;
    controller.setMode(modeRef.current);
    controller.setExternalPause(guideOpenRef.current || levelDrawerOpenRef.current);

    return () => {
      controller.dispose();
      sceneRef.current = null;
    };
  }, [showScene]);

  // Core game launch / restart actions
  const launchLevel = useCallback(
    (level: LevelDefinition, stageIdx: number, custom: boolean) => {
      audioRef.current?.unlock();
      (document.activeElement as HTMLElement | null)?.blur?.();

      const engine = engineRef.current;
      if (!engine) return;

      gesture.current = null;
      engine.reset(level, {
        stageIndex: stageIdx,
        isCustomLevel: custom,
        bestScore: progressRef.current.bestScores[level.id] ?? 0,
      });

      setActiveLevel(level);
      setSelectedStageIdx(stageIdx);
      setIsCustomLevel(custom);
      setRunSummary(null);
      setLevelDrawerOpen(false);
      setHud(engine.getHudSnapshot());

      const shouldShowGuide = Boolean(
        level.onboarding &&
          !progressRef.current.seenSpecialTutorials.includes(level.onboarding.kind),
      );
      setGuideOpen(shouldShowGuide);

      sceneRef.current?.syncLevelConfiguration();
      document.body.dataset.state = 'playing';
      setMode('playing');
    },
    [],
  );

  const handleDismissGuide = useCallback(() => {
    audioRef.current?.unlock();
    const onboardingKind = activeLevel.onboarding?.kind;
    setGuideOpen(false);
    if (onboardingKind) {
      setProgress((prev) =>
        prev.seenSpecialTutorials.includes(onboardingKind)
          ? prev
          : {
              ...prev,
              seenSpecialTutorials: [...prev.seenSpecialTutorials, onboardingKind],
            },
      );
    }
    (document.activeElement as HTMLElement | null)?.blur?.();
  }, [activeLevel.onboarding]);

  const handleStartFromTitle = useCallback(() => {
    launchLevel(activeLevel, selectedStageIdx, isCustomLevel);
  }, [activeLevel, selectedStageIdx, isCustomLevel, launchLevel]);

  const handleRestartCurrent = useCallback(() => {
    launchLevel(activeLevel, selectedStageIdx, isCustomLevel);
  }, [activeLevel, selectedStageIdx, isCustomLevel, launchLevel]);

  const handleNextCampaignLevel = useCallback(() => {
    const nextIdx = selectedStageIdx + 1;
    if (nextIdx < CAMPAIGN_LEVELS.length) {
      launchLevel(CAMPAIGN_LEVELS[nextIdx], nextIdx, false);
    } else {
      handleRestartCurrent();
    }
  }, [selectedStageIdx, launchLevel, handleRestartCurrent]);

  const handlePauseToggle = useCallback(() => {
    if (modeRef.current === 'playing') {
      engineRef.current?.setSoftDrop(false);
      document.body.dataset.state = 'paused';
      setHud(engineRef.current!.getHudSnapshot());
      setMode('paused');
    } else if (modeRef.current === 'paused') {
      audioRef.current?.unlock();
      (document.activeElement as HTMLElement | null)?.blur?.();
      document.body.dataset.state = 'playing';
      setMode('playing');
    }
  }, []);

  const handleToggleMute = useCallback(() => {
    const muted = !progressRef.current.muted;
    audioRef.current?.setMuted(muted);
    if (!muted) audioRef.current?.unlock();
    setProgress((prev) => ({ ...prev, muted }));
  }, []);

  const handleSelectCampaignLevel = useCallback(
    (idx: number) => {
      const lvl = CAMPAIGN_LEVELS[idx];
      if (!lvl) return;
      launchLevel(lvl, idx, false);
    },
    [launchLevel],
  );

  const handlePlayCustomLevel = useCallback(
    (level: LevelDefinition, saveToLibrary: boolean) => {
      if (saveToLibrary) {
        setProgress((prev) => {
          const filtered = prev.customLevels.filter((l) => l.id !== level.id);
          return {
            ...prev,
            customLevels: [level, ...filtered].slice(0, 12),
          };
        });
      }
      launchLevel(level, -1, true);
    },
    [launchLevel],
  );

  const handleDeleteCustomLevel = useCallback((id: string) => {
    setProgress((prev) => ({
      ...prev,
      customLevels: prev.customLevels.filter((l) => l.id !== id),
    }));
  }, []);

  // Unified keyboard controls with DAS/repeat hygiene & focus-loss release
  useEffect(() => {
    const heldKeys = new Set<string>();
    let repeatTimer: number | null = null;
    let repeatDir = 0;

    const clearHorizontalRepeat = () => {
      if (repeatTimer !== null) {
        window.clearInterval(repeatTimer);
        repeatTimer = null;
      }
      repeatDir = 0;
    };

    const releaseAll = () => {
      gesture.current = null;
      heldKeys.clear();
      clearHorizontalRepeat();
      engineRef.current?.setSoftDrop(false);
    };

    const startHorizontalRepeat = (dir: number) => {
      clearHorizontalRepeat();
      repeatDir = dir;
      // Short initial delay handled by repeat interval rhythm
      repeatTimer = window.setInterval(() => {
        if (modeRef.current === 'playing' && !levelDrawerOpenRef.current && repeatDir !== 0) {
          engineRef.current?.moveHorizontal(repeatDir);
        } else {
          clearHorizontalRepeat();
        }
      }, 115);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      // Never intercept typing inside the JSON level editor textarea
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'TEXTAREA' || tag === 'INPUT') {
        if (e.key === 'Escape' && levelDrawerOpenRef.current) {
          setLevelDrawerOpen(false);
        }
        return;
      }

      const code = e.code;
      if ((tag === 'BUTTON' || tag === 'A') && (code === 'Enter' || code === 'Space')) return;

      if (levelDrawerOpenRef.current) {
        if (code === 'Escape') {
          e.preventDefault();
          setLevelDrawerOpen(false);
        }
        return;
      }

      if (guideOpenRef.current) {
        if ((code === 'Enter' || code === 'Space' || code === 'Escape') && !e.repeat) {
          e.preventDefault();
          handleDismissGuide();
        }
        return;
      }

      // Title screen Enter / Space handshake
      if (modeRef.current === 'title') {
        if (code === 'Enter' || code === 'Space') {
          e.preventDefault();
          handleStartFromTitle();
        }
        return;
      }

      // Mute toggle works in playing/paused
      if (code === 'KeyM' && !e.repeat) {
        e.preventDefault();
        handleToggleMute();
        return;
      }

      if (code === 'Escape' && modeRef.current === 'paused') return;
      if ((code === 'Escape' || code === 'KeyP') && !e.repeat) {
        if (modeRef.current === 'playing' || modeRef.current === 'paused') {
          e.preventDefault();
          handlePauseToggle();
        }
        return;
      }

      if (code === 'KeyR' && !e.repeat) {
        if (modeRef.current === 'playing' || modeRef.current === 'paused') {
          e.preventDefault();
          handleRestartCurrent();
        }
        return;
      }

      if (modeRef.current !== 'playing') {
        return;
      }

      audioRef.current?.unlock();

      if (code === 'ArrowLeft' || code === 'KeyA') {
        e.preventDefault();
        if (!heldKeys.has(code)) {
          heldKeys.add(code);
          engineRef.current?.moveHorizontal(-1);
          startHorizontalRepeat(-1);
        }
        return;
      }

      if (code === 'ArrowRight' || code === 'KeyD') {
        e.preventDefault();
        if (!heldKeys.has(code)) {
          heldKeys.add(code);
          engineRef.current?.moveHorizontal(1);
          startHorizontalRepeat(1);
        }
        return;
      }

      if (code === 'ArrowUp' || code === 'KeyW' || code === 'KeyX') {
        e.preventDefault();
        if (!e.repeat) {
          engineRef.current?.rotatePiece(1);
        }
        return;
      }

      if (code === 'KeyZ') {
        e.preventDefault();
        if (!e.repeat) {
          engineRef.current?.rotatePiece(-1);
        }
        return;
      }

      if (code === 'ArrowDown' || code === 'KeyS') {
        e.preventDefault();
        heldKeys.add(code);
        engineRef.current?.setSoftDrop(true);
        return;
      }

      if (code === 'KeyC' || code === 'ShiftLeft' || code === 'ShiftRight') {
        e.preventDefault();
        if (!e.repeat) {
          engineRef.current?.holdActivePiece();
        }
        return;
      }

      if (code === 'Space') {
        e.preventDefault();
        if (!e.repeat) {
          engineRef.current?.startHardDrop();
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const code = e.code;
      heldKeys.delete(code);

      if (code === 'ArrowLeft' || code === 'KeyA' || code === 'ArrowRight' || code === 'KeyD') {
        const leftHeld = heldKeys.has('ArrowLeft') || heldKeys.has('KeyA');
        const rightHeld = heldKeys.has('ArrowRight') || heldKeys.has('KeyD');
        if (leftHeld && !rightHeld) {
          startHorizontalRepeat(-1);
        } else if (rightHeld && !leftHeld) {
          startHorizontalRepeat(1);
        } else {
          clearHorizontalRepeat();
        }
      }

      if (code === 'ArrowDown' || code === 'KeyS') {
        if (!heldKeys.has('ArrowDown') && !heldKeys.has('KeyS')) {
          engineRef.current?.setSoftDrop(false);
        }
      }
    };

    const onVisibilityChange = () => {
      audioRef.current?.setHidden(document.hidden);
      if (document.hidden) releaseAll();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', releaseAll);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      clearHorizontalRepeat();
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', releaseAll);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [handleStartFromTitle, handlePauseToggle, handleRestartCurrent, handleToggleMute, handleDismissGuide]);

  const canPlay = mode === 'playing' && !guideOpen && !levelDrawerOpen;
  useEffect(() => {
    if (!canPlay) gesture.current = null;
    audioRef.current?.setPlaying(canPlay);
  }, [canPlay]);

  useEffect(() => {
    const audio = audioRef.current;
    audio?.setHidden(document.hidden);
    return () => audio?.dispose();
  }, []);

  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canPlay || gesture.current || !e.isPrimary || e.button !== 0) return;
    audioRef.current?.unlock();
    gesture.current = new TowerGesture(e);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const cancelGesture = (e: React.PointerEvent<HTMLDivElement>) => {
    if (gesture.current?.owns(e)) gesture.current = null;
  };

  const handleCanvasPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!canPlay || !gesture.current?.owns(e)) return;
    const ending = e.type === 'pointerup';
    const action = gesture.current.update(e, ending);
    if (ending) gesture.current = null;

    if (action === 'drop') engineRef.current?.startHardDrop();
    else if (action === 'rotate') engineRef.current?.rotatePiece(1);
    else if (typeof action === 'number') {
      for (let i = 0; i < Math.abs(action); i++) {
        engineRef.current?.moveHorizontal(Math.sign(action));
      }
    }
  };

  const menu = {
    level: isCustomLevel ? activeLevel.name : '第 ' + activeLevel.id + ' 关 · ' + activeLevel.name,
    muted: progress.muted,
    onSound: handleToggleMute,
    onLevels: () => {
      setLevelDrawerTab('campaign');
      setLevelDrawerOpen(true);
    },
  };
  const hasNextCampaignLevel =
    !isCustomLevel && selectedStageIdx >= 0 && selectedStageIdx + 1 < CAMPAIGN_LEVELS.length;

  return (
    <main onPointerUpCapture={() => { if (canPlay) audioRef.current?.unlock(); }}
      className="tower-layout relative h-full w-full overflow-hidden bg-[#175bb2]">
      {/* Isolated WebGL Canvas Mount — never unmounts on HUD state updates */}
      <div
        ref={canvasMountRef}
        data-testid="tower-canvas"
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handleCanvasPointer}
        onPointerUp={handleCanvasPointer}
        onPointerCancel={cancelGesture}
        onLostPointerCapture={cancelGesture}
        className="tower-stage absolute inset-0 h-full w-full touch-none cursor-grab active:cursor-grabbing"
      />

      {/* Title Screen */}
      {mode === 'title' && (
        <StartScreen {...menu}
          title="旋转高塔"
          cover={import.meta.env.DEV ? '/tower-3d.webp' : '../../../assets/banners/tower-3d.webp'}
          completed={CAMPAIGN_LEVELS.filter(l => progress.clearedLevelIds.includes(l.id)).length}
          total={CAMPAIGN_LEVELS.length}
          rules={[
            '左右滑动转塔，点按旋转方块，快速向下甩落，途中可改向转塔。',
            '填满一圈即可消除。完成目标圈数过关，堆到红线则失败。',
            '点「暂存」收起当前方块，下次可换回来。',
          ]}
          onStart={handleStartFromTitle}
          onCustom={() => {
            setLevelDrawerTab('custom');
            setLevelDrawerOpen(true);
          }}
        />
      )}

      {/* Playing HUD */}
      {(mode === 'playing' || mode === 'paused') && (
        <PlayingHud
          hud={hud}
          muted={progress.muted}
          hasOnboarding={Boolean(activeLevel.onboarding)}
          onOpenGuide={() => setGuideOpen(true)}
          onToggleMute={handleToggleMute}
          onPause={handlePauseToggle}
          onRestart={handleRestartCurrent}
          onMoveLeft={() => engineRef.current?.moveHorizontal(-1)}
          onMoveRight={() => engineRef.current?.moveHorizontal(1)}
          onRotate={() => engineRef.current?.rotatePiece(1)}
          onHardDrop={() => engineRef.current?.startHardDrop()}
          onHold={() => engineRef.current?.holdActivePiece()}
          onSoftDropStart={() => engineRef.current?.setSoftDrop(true)}
          onSoftDropEnd={() => engineRef.current?.setSoftDrop(false)}
        />
      )}

      {/* Progressive Special Brick Onboarding Guide */}
      <SpecialGuideModal
        open={guideOpen && mode === 'playing'}
        levelId={activeLevel.id}
        levelName={activeLevel.name}
        onboarding={activeLevel.onboarding}
        onDismiss={handleDismissGuide}
      />

      {/* Pause / Victory / Defeat Modal */}
      {!levelDrawerOpen && (mode === 'paused' || mode === 'gameover') && (
        <StatusPanel {...menu}
          state={mode === 'paused' ? 'paused' : runSummary?.outcome === 'victory' ? 'victory' : 'defeat'}
          stats={runSummary?.outcome === 'defeat'
            ? { 消除圈数: runSummary.clearedRows + '/' + runSummary.targetRows, 得分: runSummary.score, 最高分: runSummary.bestScore }
            : { 用时: formatDuration(runSummary?.elapsedSec ?? hud.elapsedSec), 得分: runSummary?.score ?? hud.score, 最高连消: runSummary?.maxCombo ?? hud.maxCombo }}
          tip={mode === 'paused' ? '左右滑动转塔，点按旋转方块，快速向下甩落，途中可改向转塔。填满一圈就能消除。'
            : runSummary?.outcome === 'defeat' ? '方块堆到了红线。最后速度为 ' + runSummary.finalSpeed + '。' : undefined}
          onResume={mode === 'paused' ? handlePauseToggle : undefined}
          onRestart={handleRestartCurrent}
          onNext={runSummary?.outcome === 'victory' && hasNextCampaignLevel ? handleNextCampaignLevel : undefined}
        />
      )}

      {/* Data-Driven Campaign Level Selector & Custom JSON Editor */}
      <LevelDrawerModal
        open={levelDrawerOpen}
        initialTab={levelDrawerTab}
        activeLevelId={activeLevel.id}
        highestUnlockedStage={progress.highestUnlockedStage}
        clearedLevelIds={progress.clearedLevelIds}
        bestScores={progress.bestScores}
        customLevels={progress.customLevels}
        onClose={() => setLevelDrawerOpen(false)}
        onSelectCampaignLevel={handleSelectCampaignLevel}
        onPlayCustomLevel={handlePlayCustomLevel}
        onDeleteCustomLevel={handleDeleteCustomLevel}
      />
    </main>
  );
}
