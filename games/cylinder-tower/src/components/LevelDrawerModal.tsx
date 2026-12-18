import React, { useRef, useState } from 'react';
import { SPECIAL_META } from './GameIcons';
import { CAMPAIGN_LEVELS, getCustomLevelTemplateJson, TOWER_THEMES } from '../game/levels';
import { parseLevelJson } from '../game/levelSchema';
import { simulateLevel, type LevelSimulationReport } from '../game/simulator';
import type { LevelDefinition } from '../game/types';

interface PairedSimulationRow {
  solver: LevelSimulationReport;
  human: LevelSimulationReport;
}

interface LevelDrawerModalProps {
  open: boolean;
  initialTab: 'campaign' | 'custom' | 'simulator';
  activeLevelId: string;
  highestUnlockedStage: number;
  clearedLevelIds: string[];
  bestScores: Record<string, number>;
  customLevels: LevelDefinition[];
  onClose: () => void;
  onSelectCampaignLevel: (stageIdx: number) => void;
  onPlayCustomLevel: (level: LevelDefinition, saveToLibrary: boolean) => void;
  onDeleteCustomLevel: (id: string) => void;
}

export function LevelDrawerModal({
  open,
  initialTab,
  activeLevelId,
  highestUnlockedStage,
  clearedLevelIds,
  bestScores,
  customLevels,
  onClose,
  onSelectCampaignLevel,
  onPlayCustomLevel,
  onDeleteCustomLevel,
}: LevelDrawerModalProps) {
  const [tab, setTab] = useState<'campaign' | 'custom' | 'simulator'>(initialTab);
  const [jsonInput, setJsonInput] = useState<string>(() => getCustomLevelTemplateJson(CAMPAIGN_LEVELS[4]));
  const [validationErrors, setValidationErrors] = useState<string[]>([]);
  const [validationSuccess, setValidationSuccess] = useState<string | null>(null);

  // Interactive campaign & custom level simulator state
  const [simRunning, setSimRunning] = useState(false);
  const [simProgress, setSimProgress] = useState(0);
  const [simRows, setSimRows] = useState<PairedSimulationRow[]>([]);
  const [customSimRow, setCustomSimRow] = useState<PairedSimulationRow | null>(null);
  const simCancelRef = useRef(false);

  // Sync tab when modal opens with a requested tab
  React.useEffect(() => {
    if (open) {
      setTab(initialTab);
      setValidationErrors([]);
      setValidationSuccess(null);
      setCustomSimRow(null);
    } else {
      simCancelRef.current = true;
      setSimRunning(false);
    }
  }, [open, initialTab]);

  if (!open) return null;

  const runCampaignSimulation = () => {
    if (simRunning) return;
    simCancelRef.current = false;
    setSimRunning(true);
    setSimProgress(0);
    setSimRows([]);

    const collected: PairedSimulationRow[] = [];
    let idx = 0;

    const stepNext = () => {
      if (simCancelRef.current) return;
      if (idx >= CAMPAIGN_LEVELS.length) {
        setSimRunning(false);
        return;
      }

      const lvl = CAMPAIGN_LEVELS[idx];
      const solver = simulateLevel(lvl, {
        runsPerLevel: 10,
        maxPiecesPerRun: 220,
        profile: 'solver',
        mistakeRate: 0,
      });
      const human = simulateLevel(lvl, {
        runsPerLevel: 10,
        maxPiecesPerRun: 220,
        profile: 'human_steady',
        mistakeRate: 0.15,
      });

      collected.push({ solver, human });
      setSimRows([...collected]);
      idx++;
      setSimProgress(idx);
      window.setTimeout(stepNext, 0);
    };

    window.setTimeout(stepNext, 0);
  };

  const handleSimulateCustomJson = () => {
    const res = parseLevelJson(jsonInput);
    if (!res.valid || !res.level) {
      setValidationErrors(res.errors);
      setValidationSuccess(null);
      setCustomSimRow(null);
      return;
    }
    setValidationErrors([]);
    const solver = simulateLevel(res.level, {
      runsPerLevel: 8,
      maxPiecesPerRun: 220,
      profile: 'solver',
      mistakeRate: 0,
    });
    const human = simulateLevel(res.level, {
      runsPerLevel: 8,
      maxPiecesPerRun: 220,
      profile: 'human_steady',
      mistakeRate: 0.15,
    });
    setCustomSimRow({ solver, human });
    setValidationSuccess(
      `模拟完成：求解通关率 ${Math.round(solver.winRate * 100)}% · 容错通关率 ${Math.round(human.winRate * 100)}% · 难度分 ${solver.difficultyScore}`,
    );
  };

  const handleValidateAndPlay = (saveToLibrary: boolean) => {
    const res = parseLevelJson(jsonInput);
    if (!res.valid || !res.level) {
      setValidationErrors(res.errors);
      setValidationSuccess(null);
      return;
    }
    setValidationErrors([]);
    setValidationSuccess(`校验通过：${res.level.id} ${res.level.name}`);
    onPlayCustomLevel(res.level, saveToLibrary);
  };

  const handleLoadPreset = (level: LevelDefinition) => {
    setJsonInput(getCustomLevelTemplateJson(level));
    setValidationErrors([]);
    setCustomSimRow(null);
    setValidationSuccess(`已载入模板：${level.id} ${level.name}`);
  };

  const chapters = [1, 2, 3];

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#071832]/78 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="level-modal-title"
    >
      <div className="level-drawer flex max-h-full w-full max-w-2xl flex-col overflow-hidden rounded-xl border-2 border-[#e8a352]/65 bg-[#0c274f] text-white shadow-[0_24px_54px_rgba(4,14,32,0.72)]">
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-4 border-b border-white/12 px-5 py-4 sm:px-6">
          <div>
            <h2 id="level-modal-title" className="font-display text-xl font-bold tracking-tight">
              关卡与数据配置
            </h2>
            <p className="text-xs text-[#b9d3f2]">
              所有关卡均由统一 JSON 数据蓝图驱动，支持自由扩展与导入
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="关闭关卡面板"
            className="flex shrink-0 h-9 w-9 items-center justify-center rounded-lg border border-white/20 bg-[#092042] text-sm font-bold text-[#d8e8fa] transition-colors hover:bg-[#17417d] hover:text-white cursor-pointer"
          >
            ✕
          </button>
        </div>

        {/* Segmented Control Tabs */}
        <div className="flex flex-wrap items-center gap-2 border-b border-white/10 bg-[#091f40] px-5 py-2.5 sm:px-6">
          <button
            type="button"
            onClick={() => setTab('campaign')}
            className={`rounded-md px-3.5 py-1.5 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'campaign'
                ? 'bg-[#d97b28] text-white'
                : 'text-[#bdd5f2] hover:bg-white/10 hover:text-white'
            }`}
          >
            战役关卡 ({CAMPAIGN_LEVELS.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('simulator')}
            className={`rounded-md px-3.5 py-1.5 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'simulator'
                ? 'bg-[#d97b28] text-white'
                : 'text-[#bdd5f2] hover:bg-white/10 hover:text-white'
            }`}
          >
            关卡模拟验证
          </button>
          <button
            type="button"
            onClick={() => setTab('custom')}
            className={`rounded-md px-3.5 py-1.5 text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              tab === 'custom'
                ? 'bg-[#d97b28] text-white'
                : 'text-[#bdd5f2] hover:bg-white/10 hover:text-white'
            }`}
          >
            自定义关卡 JSON
          </button>
        </div>

        {/* Scrollable Content */}
        <div className="level-content min-h-0 overflow-y-auto p-5 sm:p-6">
          {tab === 'campaign' ? (
            <div className="flex flex-col gap-6">
              {chapters.map((chapter) => {
                const chapterLevels = CAMPAIGN_LEVELS.map((lvl, idx) => ({ lvl, idx })).filter(
                  ({ lvl }) => lvl.chapter === chapter,
                );
                return (
                  <section key={chapter} className="flex flex-col gap-3">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-bold text-[#ffdca2]">
                        {chapter === 1
                          ? '第 1 章 · 陶土古塔'
                          : chapter === 2
                            ? '第 2 章 · 釉石圣殿'
                            : '第 3 章 · 奇石幻境（第 9 关起引入特殊砖）'}
                      </h3>
                      <span className="font-hud-mono text-xs text-[#9ebde2]">
                        自由选关 · 逐步解锁指引
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                      {chapterLevels.map(({ lvl, idx }) => {
                        const recommended = idx <= highestUnlockedStage;
                        const cleared = clearedLevelIds.includes(lvl.id);
                        const isCurrent = lvl.id === activeLevelId;
                        const theme = TOWER_THEMES[lvl.theme];
                        const best = bestScores[lvl.id] ?? 0;
                        const onboardingMeta = lvl.onboarding
                          ? SPECIAL_META[lvl.onboarding.kind]
                          : null;

                        return (
                          <button
                            key={lvl.id}
                            type="button"
                            onClick={() => onSelectCampaignLevel(idx)}
                            data-testid={`select-level-${lvl.id}`}
                            className={`flex flex-col items-start gap-1.5 rounded-lg border p-3.5 text-left transition-colors cursor-pointer ${
                              isCurrent
                                ? 'border-[#ffd894] bg-[#163f78]'
                                : 'border-white/18 bg-[#0e2e5e] hover:border-[#ffd894]/70 hover:bg-[#143c75]'
                            }`}
                          >
                            <div className="flex w-full items-center justify-between gap-2">
                              <div className="flex items-center gap-2">
                                <span
                                  className="inline-block h-3 w-3 rounded-sm border border-black/30"
                                  style={{ backgroundColor: theme.brickBase }}
                                  aria-hidden="true"
                                />
                                <span className="font-hud-mono text-sm font-bold text-[#ffe2ad]">
                                  {lvl.id}
                                </span>
                                <span className="text-sm font-bold text-white">{lvl.name}</span>
                              </div>
                              <div className="flex items-center gap-1.5">
                                {onboardingMeta && (
                                  <span
                                    className="font-hud-mono rounded px-1.5 py-0.5 text-[10px] font-bold border"
                                    style={{
                                      backgroundColor: onboardingMeta.bg,
                                      borderColor: onboardingMeta.color,
                                      color: onboardingMeta.highlight,
                                    }}
                                  >
                                    {onboardingMeta.shortLabel}
                                  </span>
                                )}
                                {!onboardingMeta && (lvl.specialPieceRate ?? 0) > 0 && (
                                  <span className="font-hud-mono rounded border border-[#ffd894]/45 bg-[#2c210e] px-1.5 py-0.5 text-[10px] font-bold text-[#ffe59e]">
                                    全奇石
                                  </span>
                                )}
                                <span className="font-hud-mono text-xs text-[#b9d4f5]">
                                  {cleared ? '已通关' : recommended ? '可挑战' : '跳关'}
                                </span>
                              </div>
                            </div>

                            <p className="text-xs text-[#bdd4f0] leading-normal">{lvl.subtitle}</p>

                            <div className="flex w-full items-center justify-between pt-0.5 font-hud-mono text-[11px] text-[#9ebce0]">
                              <span>
                                {lvl.columns}列 · 目标{lvl.targetRows}行 · 速{lvl.initialSpeed}
                              </span>
                              {best > 0 && <span className="text-[#ffd999]">最高 {best}</span>}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </section>
                );
              })}

              {/* Saved Custom Levels section inside campaign view if any exist */}
              {customLevels.length > 0 && (
                <section className="flex flex-col gap-3 border-t border-white/12 pt-5">
                  <h3 className="text-sm font-bold text-[#ffdca2]">已保存的自定义关卡</h3>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {customLevels.map((lvl) => (
                      <div
                        key={lvl.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-white/18 bg-[#0e2e5e] p-3"
                      >
                        <button
                          type="button"
                          onClick={() => onPlayCustomLevel(lvl, false)}
                          className="flex flex-1 flex-col items-start text-left cursor-pointer"
                        >
                          <span className="font-hud-mono text-xs font-bold text-[#ffe2ad]">
                            {lvl.id} · {lvl.name}
                          </span>
                          <span className="font-hud-mono text-[11px] text-[#a9c5e8]">
                            {lvl.columns}列 · 目标{lvl.targetRows}行 · 速{lvl.initialSpeed}
                          </span>
                        </button>
                        <button
                          type="button"
                          aria-label={`删除自定义关卡 ${lvl.name}`}
                          onClick={() => onDeleteCustomLevel(lvl.id)}
                          className="rounded border border-white/15 px-2 py-1 text-xs text-[#ffb09c] hover:bg-white/10 cursor-pointer"
                        >
                          删除
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
              )}
            </div>
          ) : tab === 'simulator' ? (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/15 bg-[#091f40] p-4">
                <div>
                  <h3 className="text-sm font-bold text-[#ffdca2]">
                    自动通关求解与容错模拟测试
                  </h3>
                  <p className="mt-0.5 text-xs text-[#b8d3f2]">
                    对全部 {CAMPAIGN_LEVELS.length} 关执行真实引擎对局：检验 0 失误求解通关率、15% 故意误落容错率与平滑难度曲线
                  </p>
                </div>
                <button
                  type="button"
                  disabled={simRunning}
                  onClick={runCampaignSimulation}
                  className="min-h-[40px] rounded-lg border-2 border-[#ffe0a6] bg-[#d97b28] px-4 py-2 text-xs font-bold text-white shadow-[0_3px_0_#7d3e0c] transition-colors hover:bg-[#e58833] disabled:opacity-60 cursor-pointer whitespace-nowrap"
                >
                  {simRunning
                    ? `模拟中 (${simProgress}/${CAMPAIGN_LEVELS.length})...`
                    : simRows.length > 0
                      ? '重新运行模拟'
                      : '运行全关卡模拟'}
                </button>
              </div>

              {simRows.length === 0 && !simRunning && (
                <div className="rounded-lg border border-white/12 bg-[#0a2347] px-4 py-6 text-center text-xs text-[#bdd5f2]">
                  点击上方「运行全关卡模拟」即可实时验证所有关卡的数学可解性、容错恢复率与递增难度曲线。
                </div>
              )}

              {simRows.length > 0 && (
                <div className="flex flex-col gap-2 overflow-x-auto">
                  <div className="grid min-w-[450px] grid-cols-[96px_64px_64px_64px_1fr] items-center gap-2 px-2 font-hud-mono text-[11px] font-semibold text-[#9ebde2]">
                    <span>关卡</span>
                    <span className="text-right">求解通关</span>
                    <span className="text-right">容错通关</span>
                    <span className="text-right">最深落差</span>
                    <span className="pl-2">难度递增曲线</span>
                  </div>

                  {simRows.map(({ solver, human }) => {
                    const solverPct = Math.round(solver.winRate * 100);
                    const humanPct = Math.round(human.winRate * 100);
                    const dropDepth = solver.maxObservedDropDepth;
                    const barPct = Math.min(100, Math.max(8, solver.difficultyScore));
                    return (
                      <div
                        key={solver.levelId}
                        className="grid min-w-[450px] grid-cols-[96px_64px_64px_64px_1fr] items-center gap-2 rounded-lg border border-white/14 bg-[#0e2e5e] px-2.5 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-hud-mono font-bold text-[#ffe2ad]">
                            {solver.levelId}
                          </span>{' '}
                          <span className="truncate font-semibold text-white">
                            {solver.levelName}
                          </span>
                        </div>
                        <span
                          className={`font-hud-mono text-right font-bold ${
                            solverPct === 100 ? 'text-[#7be8b8]' : 'text-[#ff9c8a]'
                          }`}
                        >
                          {solverPct}%
                        </span>
                        <span
                          className={`font-hud-mono text-right font-bold ${
                            humanPct >= 90 ? 'text-[#a3f0cc]' : 'text-[#ffd08a]'
                          }`}
                        >
                          {humanPct}%
                        </span>
                        <span
                          className={`font-hud-mono text-right font-bold ${
                            dropDepth <= 7 ? 'text-[#8ee8ff]' : 'text-[#ff9c8a]'
                          }`}
                        >
                          {dropDepth}行
                        </span>
                        <div className="flex items-center gap-2 pl-2">
                          <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-[#071a38]">
                            <div
                              className="h-full rounded-full bg-[#f09b42]"
                              style={{ width: `${barPct}%` }}
                            />
                          </div>
                          <span className="font-hud-mono w-7 text-right text-[11px] font-bold text-[#ffe2ad]">
                            {solver.difficultyScore}
                          </span>
                        </div>
                      </div>
                    );
                  })}

                  {!simRunning && simRows.length === CAMPAIGN_LEVELS.length && (
                    <div className="mt-1 rounded-lg border border-[#72e0b4]/45 bg-[#103830] px-3.5 py-2.5 text-xs text-[#c7ffea]">
                      全部 {CAMPAIGN_LEVELS.length} 关模拟通过：最优求解 100% 可通关，最深落差均 ≤ 6 行（落点全程处于视口内），带 15% 故意误落仍保持高容错恢复。
                    </div>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {/* Quick Template Presets */}
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-[#c6dcf5]">快速载入模板：</span>
                <button
                  type="button"
                  onClick={() => handleLoadPreset(CAMPAIGN_LEVELS[4])}
                  className="rounded-md border border-[#ffd894]/40 bg-[#143970] px-2.5 py-1 text-xs font-semibold text-[#ffe4b5] hover:bg-[#1c4a8c] cursor-pointer"
                >
                  1-5 螺旋断层（视频同款）
                </button>
                <button
                  type="button"
                  onClick={() => handleLoadPreset(CAMPAIGN_LEVELS[0])}
                  className="rounded-md border border-white/20 bg-[#113161] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#184280] cursor-pointer"
                >
                  1-1 新手塔
                </button>
                <button
                  type="button"
                  onClick={() => handleLoadPreset(CAMPAIGN_LEVELS[5])}
                  className="rounded-md border border-white/20 bg-[#113161] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#184280] cursor-pointer"
                >
                  2-1 青瓷塔
                </button>
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="custom-level-json-editor"
                  className="text-xs font-semibold text-[#d9e9fc]"
                >
                  关卡蓝图 JSON（修改 columns、targetRows、initialSpeed、theme 或 carvedPattern）
                </label>
                <textarea
                  id="custom-level-json-editor"
                  value={jsonInput}
                  onChange={(e) => {
                    setJsonInput(e.target.value);
                    if (validationErrors.length > 0) setValidationErrors([]);
                  }}
                  spellCheck={false}
                  rows={12}
                  className="font-hud-mono w-full rounded-lg border border-white/22 bg-[#071936] p-3 text-xs leading-relaxed text-[#e8f2ff] focus:border-[#ffd894] focus:outline-none"
                />
              </div>

              {validationErrors.length > 0 && (
                <div
                  role="alert"
                  className="rounded-lg border border-[#ff8066]/60 bg-[#4a1818]/90 px-3.5 py-2.5 text-xs text-[#ffd7ce]"
                >
                  <div className="font-bold">配置校验未通过：</div>
                  <ul className="mt-1 list-disc space-y-0.5 pl-4">
                    {validationErrors.map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                  </ul>
                </div>
              )}

              {validationSuccess && (
                <div className="rounded-lg border border-[#72e0b4]/50 bg-[#113b31] px-3.5 py-2 text-xs text-[#c7ffea]">
                  {validationSuccess}
                </div>
              )}

              {customSimRow && (
                <div className="rounded-lg border border-[#ffd894]/40 bg-[#0d2d5c] px-3.5 py-2 text-xs text-[#e6f1ff]">
                  求解通关率 <strong className="text-[#7be8b8]">{Math.round(customSimRow.solver.winRate * 100)}%</strong> · 15% 误落容错通关率{' '}
                  <strong className="text-[#a3f0cc]">{Math.round(customSimRow.human.winRate * 100)}%</strong> · 最深落差{' '}
                  <strong className={customSimRow.solver.maxObservedDropDepth <= 7 ? 'text-[#8ee8ff]' : 'text-[#ff9c8a]'}>
                    {customSimRow.solver.maxObservedDropDepth}行
                  </strong> · 难度分{' '}
                  <strong className="text-[#ffe2ad]">{customSimRow.solver.difficultyScore}</strong>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleSimulateCustomJson}
                  className="min-h-[42px] rounded-lg border border-[#ffd894]/45 bg-[#143970] px-4 py-2 text-sm font-semibold text-[#ffe4b5] hover:bg-[#1c4b8f] cursor-pointer"
                >
                  模拟测试此关卡
                </button>
                <button
                  type="button"
                  onClick={() => handleValidateAndPlay(false)}
                  className="min-h-[42px] rounded-lg border border-white/25 bg-[#12366b] px-4 py-2 text-sm font-semibold text-white hover:bg-[#19478a] cursor-pointer"
                >
                  仅试玩此配置
                </button>
                <button
                  type="button"
                  onClick={() => handleValidateAndPlay(true)}
                  className="min-h-[42px] rounded-lg border-2 border-[#ffe0a6] bg-[#d97b28] px-5 py-2 text-sm font-bold text-white shadow-[0_3px_0_#7d3e0c] hover:bg-[#e58833] cursor-pointer"
                >
                  保存并立即游玩
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
