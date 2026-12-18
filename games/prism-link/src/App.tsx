import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CubeCanvas } from './components/CubeCanvas';
import { GameHud } from './components/GameHud';
import { PauseModal, VictoryModal } from './components/GameModals';
import { SelectCubeScreen, TitleOverlay } from './components/Screens';
import { findShortStepPath, getCubeTopology } from './game/cubeTopology';
import { getCopy } from './game/i18n';
import { COURSES, getCourseById } from './game/levels';
import { soundEngine } from './game/sound';
import { loadProgress, recordCourseSolve, saveProgress, SavedProgress } from './game/storage';
import {
  AppScreen,
  CourseDefinition,
  CoursePair,
  GameSnapshot,
  InteractionTool,
  PairColorId,
  TileId,
} from './game/types';

function clonePaths(
  paths: Partial<Record<PairColorId, TileId[]>>,
): Partial<Record<PairColorId, TileId[]>> {
  const copy: Partial<Record<PairColorId, TileId[]>> = {};
  for (const key of Object.keys(paths) as PairColorId[]) {
    const arr = paths[key];
    if (arr) copy[key] = [...arr];
  }
  return copy;
}

function isPairLinked(pair: CoursePair, path: TileId[] | undefined): boolean {
  if (!path || path.length < 2) return false;
  const first = path[0];
  const last = path[path.length - 1];
  return (first === pair.start && last === pair.end) || (first === pair.end && last === pair.start);
}

export default function App() {
  const [progress, setProgress] = useState<SavedProgress>(() => {
    const loaded = loadProgress();
    soundEngine.setEnabled(loaded.soundEnabled);
    return loaded;
  });

  const [screen, setScreen] = useState<AppScreen>('play');
  const [courseId, setCourseId] = useState<number>(() => progress.lastCourseId);
  const [tool, setTool] = useState<InteractionTool>('draw');
  const [paths, setPaths] = useState<Partial<Record<PairColorId, TileId[]>>>({});
  const [activeColor, setActiveColor] = useState<PairColorId | null>(null);
  const [moves, setMoves] = useState(0);
  const [elapsedSec, setElapsedSec] = useState(0);
  const [undoStack, setUndoStack] = useState<GameSnapshot[]>([]);
  const [paused, setPaused] = useState(false);
  const [solved, setSolved] = useState(false);
  const [victoryDismissed, setVictoryDismissed] = useState(false);
  const [centerSignal, setCenterSignal] = useState(0);

  const course: CourseDefinition = useMemo(() => getCourseById(courseId), [courseId]);
  const topology = useMemo(() => getCubeTopology(course.gridSize), [course.gridSize]);
  const blockedSet = useMemo(() => new Set<TileId>(course.blocked), [course.blocked]);
  const copy = useMemo(() => getCopy(progress.locale), [progress.locale]);

  // Fast refs for synchronous pointer stroke handling without React batch lag
  const pathsRef = useRef(paths);
  pathsRef.current = paths;
  const movesRef = useRef(moves);
  movesRef.current = moves;
  const activeColorRef = useRef(activeColor);
  activeColorRef.current = activeColor;
  const solvedRef = useRef(solved);
  solvedRef.current = solved;
  const elapsedRef = useRef(elapsedSec);
  elapsedRef.current = elapsedSec;

  // Snapshot captured at the start of a drag stroke; committed once on first mutation
  const strokeSnapshotRef = useRef<GameSnapshot | null>(null);
  const strokeCommittedRef = useRef(false);

  // Deferred anchor prevents accidental clicks or stray touches from erasing existing lines
  const pendingAnchorRef = useRef<{
    color: PairColorId;
    anchorTile: TileId;
    kind: 'endpoint' | 'path-body';
    hadExistingPath: boolean;
    hasMutated: boolean;
  } | null>(null);
  const lastEndpointTapRef = useRef<{
    color: PairColorId;
    tileId: TileId;
    time: number;
  } | null>(null);

  const linkedMap = useMemo(() => {
    const map = {} as Record<PairColorId, boolean>;
    for (const pair of course.pairs) {
      map[pair.color] = isPairLinked(pair, paths[pair.color]);
    }
    return map;
  }, [course.pairs, paths]);

  const linkedCount = useMemo(
    () => course.pairs.reduce((acc, p) => acc + (linkedMap[p.color] ? 1 : 0), 0),
    [course.pairs, linkedMap],
  );

  // Elapsed timer while actively playing
  useEffect(() => {
    if (screen !== 'play' || paused || solved) return;
    const id = window.setInterval(() => {
      setElapsedSec((prev) => prev + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [screen, paused, solved]);

  const startCourse = useCallback(
    (targetCourseId: number) => {
      setCourseId(targetCourseId);
      setPaths({});
      setActiveColor(null);
      setMoves(0);
      setElapsedSec(0);
      setUndoStack([]);
      setPaused(false);
      setSolved(false);
      setVictoryDismissed(false);
      setTool('draw');
      setScreen('play');
      strokeSnapshotRef.current = null;
      strokeCommittedRef.current = false;
      pendingAnchorRef.current = null;
      lastEndpointTapRef.current = null;

      setProgress((prev) => {
        const next = { ...prev, lastCourseId: targetCourseId };
        saveProgress(next);
        return next;
      });
    },
    [],
  );

  const completeCourse = useCallback(
    (finalMoves: number) => {
      setSolved(true);
      solvedRef.current = true;
      setVictoryDismissed(false);
      setActiveColor(null);
      activeColorRef.current = null;
      soundEngine.playSolved();
      setProgress((prev) => recordCourseSolve(prev, course.id, finalMoves, elapsedRef.current));
    },
    [course.id],
  );

  const commitStrokeUndoIfNeeded = useCallback(() => {
    if (!strokeCommittedRef.current && strokeSnapshotRef.current) {
      const snap = strokeSnapshotRef.current;
      strokeCommittedRef.current = true;
      setUndoStack((prev) => [...prev.slice(-49), snap]);
    }
  }, []);

  const handleTilePointerDown = useCallback(
    (tileId: TileId): boolean => {
      if (screen !== 'play' || paused || solvedRef.current) return false;

      const currentPaths = pathsRef.current;

      // 1. Endpoint tile check — arm without mutating or erasing existing path
      const endpointPair = course.pairs.find((p) => p.start === tileId || p.end === tileId);
      if (endpointPair) {
        const color = endpointPair.color;
        const existing = currentPaths[color];
        strokeSnapshotRef.current = {
          paths: clonePaths(currentPaths),
          moves: movesRef.current,
        };
        strokeCommittedRef.current = false;
        pendingAnchorRef.current = {
          color,
          anchorTile: tileId,
          kind: 'endpoint',
          hadExistingPath: !!(existing && existing.length > 0),
          hasMutated: false,
        };
        activeColorRef.current = color;
        setActiveColor(color);
        soundEngine.playPickup();
        return true;
      }

      // 2. Intermediate or head tile of an existing path
      for (const pair of course.pairs) {
        const existing = currentPaths[pair.color];
        if (!existing) continue;
        const idx = existing.indexOf(tileId);
        if (idx !== -1) {
          // Completed lines are lock-protected on their middle tiles so dragging on the cube orbits safely
          if (isPairLinked(pair, existing)) {
            return false;
          }

          // Incomplete path: arm without truncating until user actually drags
          strokeSnapshotRef.current = {
            paths: clonePaths(currentPaths),
            moves: movesRef.current,
          };
          strokeCommittedRef.current = false;
          pendingAnchorRef.current = {
            color: pair.color,
            anchorTile: tileId,
            kind: 'path-body',
            hadExistingPath: true,
            hasMutated: false,
          };
          activeColorRef.current = pair.color;
          setActiveColor(pair.color);
          soundEngine.playPickup();
          return true;
        }
      }

      return false;
    },
    [course.pairs, paused, screen],
  );

  const handleTilePointerMove = useCallback(
    (tileId: TileId) => {
      const color = activeColorRef.current;
      if (!color || solvedRef.current) return;

      const pair = course.pairs.find((p) => p.color === color);
      if (!pair) return;

      const currentPaths = pathsRef.current;
      const anchor = pendingAnchorRef.current;

      // Determine working base path: if not yet mutated, derive from anchor without having erased old path yet
      let workingPath: TileId[] | undefined;
      if (anchor && !anchor.hasMutated) {
        if (anchor.kind === 'endpoint') {
          workingPath = [anchor.anchorTile];
        } else {
          const existing = currentPaths[color];
          if (!existing) return;
          const idx = existing.indexOf(anchor.anchorTile);
          if (idx === -1) return;
          workingPath = existing.slice(0, idx + 1);
        }
      } else {
        workingPath = currentPaths[color];
      }

      if (!workingPath || workingPath.length === 0) return;

      const head = workingPath[workingPath.length - 1];
      if (head === tileId) return;

      // Backtrack if moving onto an earlier tile of the working path
      const existingIdx = workingPath.indexOf(tileId);
      if (existingIdx !== -1 && existingIdx < workingPath.length - 1) {
        commitStrokeUndoIfNeeded();
        if (anchor) anchor.hasMutated = true;
        const trimmed = workingPath.slice(0, existingIdx + 1);
        const nextPaths = { ...currentPaths, [color]: trimmed };
        pathsRef.current = nextPaths;
        setPaths(nextPaths);
        soundEngine.playBacktrack(trimmed.length);
        return;
      }

      // If this path is already linked (after mutation), do not extend past target endpoint
      if ((!anchor || anchor.hasMutated) && isPairLinked(pair, workingPath)) {
        return;
      }

      const targetEndpoint = workingPath[0] === pair.start ? pair.end : pair.start;

      // Compute occupied tiles from other colors & all other endpoints
      const blockedByOthers = new Set<TileId>();
      for (const other of course.pairs) {
        if (other.color === color) continue;
        blockedByOthers.add(other.start);
        blockedByOthers.add(other.end);
        const otherPath = currentPaths[other.color];
        if (otherPath) {
          for (const t of otherPath) blockedByOthers.add(t);
        }
      }
      const inSelf = new Set<TileId>(workingPath);

      const canEnter = (candidate: TileId): boolean => {
        if (blockedSet.has(candidate)) return false;
        if (blockedByOthers.has(candidate)) return false;
        if (inSelf.has(candidate)) return false;
        return true;
      };

      const stepPath = findShortStepPath(topology, head, tileId, canEnter, 3);
      if (!stepPath || stepPath.length === 0) return;

      // Stop right if target endpoint is reached mid-step
      const trimmedSteps: TileId[] = [];
      for (const s of stepPath) {
        trimmedSteps.push(s);
        if (s === targetEndpoint) break;
      }

      commitStrokeUndoIfNeeded();
      if (anchor) anchor.hasMutated = true;
      lastEndpointTapRef.current = null;

      const nextPath = [...workingPath, ...trimmedSteps];
      const nextPaths = { ...currentPaths, [color]: nextPath };
      const nextMoves = movesRef.current + trimmedSteps.length;

      pathsRef.current = nextPaths;
      movesRef.current = nextMoves;
      setPaths(nextPaths);
      setMoves(nextMoves);

      const justLinked = isPairLinked(pair, nextPath);
      if (justLinked) {
        const allLinked = course.pairs.every((p) => isPairLinked(p, nextPaths[p.color]));
        if (allLinked) {
          completeCourse(nextMoves);
        } else {
          soundEngine.playLink();
        }
      } else {
        soundEngine.playStep(nextPath.length);
      }
    },
    [blockedSet, commitStrokeUndoIfNeeded, completeCourse, course.pairs, topology],
  );

  const handleStrokeEnd = useCallback(() => {
    const anchor = pendingAnchorRef.current;
    const color = activeColorRef.current;

    if (anchor && !anchor.hasMutated) {
      // User tapped without dragging into a valid neighbor: NEVER delete on single click.
      // Support intentional double-tap on an endpoint puck to clear that color's path cleanly.
      if (anchor.kind === 'endpoint' && anchor.hadExistingPath) {
        const now = Date.now();
        const prevTap = lastEndpointTapRef.current;
        if (
          prevTap &&
          prevTap.color === anchor.color &&
          prevTap.tileId === anchor.anchorTile &&
          now - prevTap.time <= 360
        ) {
          commitStrokeUndoIfNeeded();
          const nextPaths = { ...pathsRef.current };
          delete nextPaths[anchor.color];
          pathsRef.current = nextPaths;
          setPaths(nextPaths);
          soundEngine.playBacktrack(1);
          lastEndpointTapRef.current = null;
        } else {
          lastEndpointTapRef.current = {
            color: anchor.color,
            tileId: anchor.anchorTile,
            time: now,
          };
        }
      }
    } else if (color) {
      // If user backtracked all the way back to a single endpoint tile, clean up the dangling 1-tile entry
      const currentPath = pathsRef.current[color];
      if (currentPath && currentPath.length === 1) {
        const nextPaths = { ...pathsRef.current };
        delete nextPaths[color];
        pathsRef.current = nextPaths;
        setPaths(nextPaths);
      }
    }

    pendingAnchorRef.current = null;
    activeColorRef.current = null;
    setActiveColor(null);
    strokeSnapshotRef.current = null;
    strokeCommittedRef.current = false;
  }, [commitStrokeUndoIfNeeded]);

  const handleUndo = useCallback(() => {
    if (undoStack.length === 0) return;
    const last = undoStack[undoStack.length - 1];
    setUndoStack((prev) => prev.slice(0, -1));
    pathsRef.current = last.paths;
    movesRef.current = last.moves;
    setPaths(last.paths);
    setMoves(last.moves);
    setSolved(false);
    solvedRef.current = false;
    setVictoryDismissed(false);
    soundEngine.playClick();
  }, [undoStack]);

  const handleHint = useCallback(() => {
    if (solvedRef.current) return;

    // Pick first unlinked pair (or first pair whose path differs from verified solution)
    const currentPaths = pathsRef.current;
    const targetPair =
      course.pairs.find((p) => !isPairLinked(p, currentPaths[p.color])) ??
      course.pairs.find((p) => {
        const cur = currentPaths[p.color];
        if (!cur || cur.length !== p.solution.length) return true;
        return cur.some((t, i) => t !== p.solution[i]);
      });

    if (!targetPair) return;

    // Save undo snapshot
    setUndoStack((prev) => [
      ...prev.slice(-49),
      { paths: clonePaths(currentPaths), moves: movesRef.current },
    ]);

    const solutionSet = new Set<TileId>(targetPair.solution);
    const nextPaths = clonePaths(currentPaths);

    // Clear any conflicting other paths colliding with the verified hint path
    for (const other of course.pairs) {
      if (other.color === targetPair.color) continue;
      const otherPath = nextPaths[other.color];
      if (otherPath && otherPath.some((t) => solutionSet.has(t))) {
        delete nextPaths[other.color];
      }
    }

    nextPaths[targetPair.color] = [...targetPair.solution];
    const nextMoves = movesRef.current + Math.max(1, targetPair.solution.length - 1);

    pathsRef.current = nextPaths;
    movesRef.current = nextMoves;
    setPaths(nextPaths);
    setMoves(nextMoves);

    const allLinked = course.pairs.every((p) => isPairLinked(p, nextPaths[p.color]));
    if (allLinked) {
      completeCourse(nextMoves);
    } else {
      soundEngine.playLink();
    }
  }, [completeCourse, course.pairs]);

  const handleCenter = useCallback(() => {
    soundEngine.playClick();
    setCenterSignal((n) => n + 1);
  }, []);

  const handleNextCourse = useCallback(() => {
    soundEngine.playClick();
    const idx = COURSES.findIndex((c) => c.id === course.id);
    const nextCourse = COURSES[(idx + 1) % COURSES.length];
    startCourse(nextCourse.id);
  }, [course.id, startCourse]);

  const handleReplay = useCallback(() => {
    soundEngine.playClick();
    startCourse(course.id);
  }, [course.id, startCourse]);

  const handleToggleSound = useCallback(() => {
    setProgress((prev) => {
      const nextSound = !prev.soundEnabled;
      soundEngine.setEnabled(nextSound);
      if (nextSound) soundEngine.playClick();
      const next = { ...prev, soundEnabled: nextSound };
      saveProgress(next);
      return next;
    });
  }, []);

  const handleToggleLocale = useCallback(() => {
    soundEngine.playClick();
    setProgress((prev) => {
      const next: SavedProgress = { ...prev, locale: prev.locale === 'en' ? 'zh' : 'en' };
      saveProgress(next);
      return next;
    });
  }, []);

  // Keyboard shortcuts for smooth desktop play
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (screen !== 'play') return;
      if (e.key === 'Escape') {
        if (!solved) setPaused((p) => !p);
        return;
      }
      if (paused) return;

      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        handleUndo();
        return;
      }
      switch (e.key.toLowerCase()) {
        case 'd':
          setTool('draw');
          break;
        case 'o':
          setTool('orbit');
          break;
        case 'z':
          handleUndo();
          break;
        case 'h':
          handleHint();
          break;
        case 'c':
          handleCenter();
          break;
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleCenter, handleHint, handleUndo, paused, screen, solved]);

  return (
    <main data-screen={screen} className="cube-layout relative w-full h-full overflow-hidden select-none">
      {/* 3D Cube Scene */}
      <CubeCanvas
        course={course}
        paths={paths}
        activeColor={activeColor}
        tool={screen === 'play' && !paused ? tool : 'orbit'}
        autoRotate={screen === 'title' || (solved && !victoryDismissed)}
        centerSignal={centerSignal}
        onTilePointerDown={handleTilePointerDown}
        onTilePointerMove={handleTilePointerMove}
        onStrokeEnd={handleStrokeEnd}
      />

      {/* Gameplay HUD */}
      {screen === 'play' && (
        <GameHud
          course={course}
          linkedMap={linkedMap}
          linkedCount={linkedCount}
          moves={moves}
          tool={tool}
          canUndo={undoStack.length > 0}
          solved={solved}
          victoryDismissed={victoryDismissed}
          locale={progress.locale}
          copy={copy}
          onToolChange={(next) => {
            soundEngine.playClick();
            setTool(next);
          }}
          onUndo={handleUndo}
          onHint={handleHint}
          onCenter={handleCenter}
          onPause={() => {
            soundEngine.playClick();
            setPaused(true);
          }}
          onReopenVictory={() => {
            soundEngine.playClick();
            setVictoryDismissed(false);
          }}
        />
      )}

      {/* Victory Modal ("Cube solved") */}
      {screen === 'play' && solved && !victoryDismissed && (
        <VictoryModal
          course={course}
          moves={moves}
          elapsedSec={elapsedSec}
          locale={progress.locale}
          copy={copy}
          onClose={() => {
            soundEngine.playClick();
            setVictoryDismissed(true);
          }}
          onNextCourse={handleNextCourse}
          onReplay={handleReplay}
          onSelectCube={() => {
            soundEngine.playClick();
            setScreen('select');
          }}
          onTitleScreen={() => {
            soundEngine.playClick();
            setScreen('title');
          }}
        />
      )}

      {/* Pause Modal */}
      {screen === 'play' && paused && (
        <PauseModal
          course={course}
          soundEnabled={progress.soundEnabled}
          locale={progress.locale}
          copy={copy}
          onResume={() => {
            soundEngine.playClick();
            setPaused(false);
          }}
          onRestart={handleReplay}
          onSelectCube={() => {
            soundEngine.playClick();
            setPaused(false);
            setScreen('select');
          }}
          onTitleScreen={() => {
            soundEngine.playClick();
            setPaused(false);
            setScreen('title');
          }}
          onToggleSound={handleToggleSound}
          onToggleLocale={handleToggleLocale}
        />
      )}

      {/* Title Screen */}
      {screen === 'title' && (
        <TitleOverlay
          currentCourseId={course.id}
          solvedCount={Object.keys(progress.records).length}
          soundEnabled={progress.soundEnabled}
          locale={progress.locale}
          copy={copy}
          onPlay={() => {
            soundEngine.playClick();
            setScreen('play');
          }}
          onSelectCube={() => {
            soundEngine.playClick();
            setScreen('select');
          }}
          onToggleSound={handleToggleSound}
          onToggleLocale={handleToggleLocale}
        />
      )}

      {/* Course Selector ("Select Cube") */}
      {screen === 'select' && (
        <SelectCubeScreen
          currentCourseId={course.id}
          records={progress.records}
          locale={progress.locale}
          copy={copy}
          onSelectCourse={(id) => {
            soundEngine.playClick();
            startCourse(id);
          }}
          onBack={() => {
            soundEngine.playClick();
            setScreen('play');
          }}
        />
      )}
    </main>
  );
}
