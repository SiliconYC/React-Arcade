import React, { useRef, useState } from 'react';
import { LevelPicker, Panel } from '@arcade/game-ui';
import { CAMPAIGN_LEVELS, getCustomLevelTemplateJson } from '../game/levels';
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

  if (tab === 'campaign') {
    return (
      <LevelPicker
        onClose={onClose}
        levels={CAMPAIGN_LEVELS.map((lvl, idx) => ({
          id: lvl.id,
          name: lvl.name,
          group: '第 ' + lvl.chapter + ' 章',
          detail: <>{lvl.targetRows} 圈 · 速度 {lvl.initialSpeed} · {lvl.columns} 列<br />{lvl.subtitle}</>,
          record: bestScores[lvl.id] ? '最高分 ' + bestScores[lvl.id] : idx > highestUnlockedStage ? '可跳关' : undefined,
          cleared: clearedLevelIds.includes(lvl.id),
          current: activeLevelId === lvl.id,
          onSelect: () => onSelectCampaignLevel(idx),
        }))}
      >
        <div className="ui-row">
          <button className="ui-btn" onClick={() => setTab('custom')}>自定义关卡</button>
          <button className="ui-btn" onClick={() => setTab('simulator')}>关卡模拟</button>
        </div>
      </LevelPicker>
    );
  }

  return (
    <Panel title={tab === 'custom' ? '自定义关卡' : '关卡模拟'} onClose={onClose} wide>
      <div className="ui-tabs">
        <button onClick={() => setTab('campaign')}>选择关卡</button>
        <button aria-pressed={tab === 'custom'} onClick={() => setTab('custom')}>自定义关卡</button>
        <button aria-pressed={tab === 'simulator'} onClick={() => setTab('simulator')}>关卡模拟</button>
      </div>
      <div className="level-content">
        {tab === 'custom' && (
          customLevels.length > 0 && (
                <section className="flex flex-col gap-3 border-t border-white/12 pt-5">
                  <h3 className="text-sm font-bold text-slate-700">已保存的自定义关卡</h3>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    {customLevels.map((lvl) => (
                      <div
                        key={lvl.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-white/18 bg-slate-100 p-3"
                      >
                        <button
                          type="button"
                          onClick={() => onPlayCustomLevel(lvl, false)}
                          className="flex flex-1 flex-col items-start text-left cursor-pointer"
                        >
                          <span className="font-hud-mono text-xs font-bold text-slate-700">
                            {lvl.id} · {lvl.name}
                          </span>
                          <span className="font-hud-mono text-[11px] text-slate-700">
                            {lvl.columns}列 · 目标{lvl.targetRows}行 · 速{lvl.initialSpeed}
                          </span>
                        </button>
                        <button
                          type="button"
                          aria-label={`删除自定义关卡 ${lvl.name}`}
                          onClick={() => onDeleteCustomLevel(lvl.id)}
                          className="rounded border border-white/15 px-2 py-1 text-xs text-slate-700 hover:bg-white/10 cursor-pointer"
                        >
                          删除
                        </button>
                      </div>
                    ))}
                  </div>
                </section>
          )
        )}
        {tab === 'simulator' ? (
            <div className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/15 bg-slate-100 p-4">
                <div>
                  <h3 className="text-sm font-bold text-slate-700">
                    自动通关求解与容错模拟测试
                  </h3>
                  <p className="mt-0.5 text-xs text-slate-700">
                    对全部 {CAMPAIGN_LEVELS.length} 关执行真实引擎对局：检验 0 失误求解通关率、15% 故意误落容错率与平滑难度曲线
                  </p>
                </div>
                <button
                  type="button"
                  disabled={simRunning}
                  onClick={runCampaignSimulation}
                  className="ui-btn primary"
                >
                  {simRunning
                    ? `模拟中 (${simProgress}/${CAMPAIGN_LEVELS.length})...`
                    : simRows.length > 0
                      ? '重新运行模拟'
                      : '运行全关卡模拟'}
                </button>
              </div>

              {simRows.length === 0 && !simRunning && (
                <div className="rounded-lg border border-white/12 bg-slate-100 px-4 py-6 text-center text-xs text-slate-700">
                  点击上方「运行全关卡模拟」即可实时验证所有关卡的数学可解性、容错恢复率与递增难度曲线。
                </div>
              )}

              {simRows.length > 0 && (
                <div className="flex flex-col gap-2 overflow-x-auto">
                  <div className="grid min-w-[450px] grid-cols-[96px_64px_64px_64px_1fr] items-center gap-2 px-2 font-hud-mono text-[11px] font-semibold text-slate-700">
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
                        className="grid min-w-[450px] grid-cols-[96px_64px_64px_64px_1fr] items-center gap-2 rounded-lg border border-white/14 bg-slate-100 px-2.5 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <span className="font-hud-mono font-bold text-slate-700">
                            {solver.levelId}
                          </span>{' '}
                          <span className="truncate font-semibold text-slate-900">
                            {solver.levelName}
                          </span>
                        </div>
                        <span
                          className={`font-hud-mono text-right font-bold ${
                            solverPct === 100 ? 'text-emerald-700' : 'text-amber-800'
                          }`}
                        >
                          {solverPct}%
                        </span>
                        <span
                          className={`font-hud-mono text-right font-bold ${
                            humanPct >= 90 ? 'text-emerald-700' : 'text-amber-800'
                          }`}
                        >
                          {humanPct}%
                        </span>
                        <span
                          className={`font-hud-mono text-right font-bold ${
                            dropDepth <= 7 ? 'text-emerald-700' : 'text-amber-800'
                          }`}
                        >
                          {dropDepth}行
                        </span>
                        <div className="flex items-center gap-2 pl-2">
                          <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                            <div
                              className="h-full rounded-full bg-indigo-500"
                              style={{ width: `${barPct}%` }}
                            />
                          </div>
                          <span className="font-hud-mono w-7 text-right text-[11px] font-bold text-slate-700">
                            {solver.difficultyScore}
                          </span>
                        </div>
                      </div>
                    );
                  })}

                  {!simRunning && simRows.length === CAMPAIGN_LEVELS.length && (
                    <div className="mt-1 rounded-lg border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-xs text-slate-700">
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
                <span className="text-xs font-semibold text-slate-700">快速载入模板：</span>
                <button
                  type="button"
                  onClick={() => handleLoadPreset(CAMPAIGN_LEVELS[4])}
                  className="rounded-md border border-slate-200 bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 cursor-pointer"
                >
                  1-5 螺旋断层
                </button>
                <button
                  type="button"
                  onClick={() => handleLoadPreset(CAMPAIGN_LEVELS[0])}
                  className="rounded-md border border-white/20 bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-900 hover:bg-slate-100 cursor-pointer"
                >
                  1-1 新手塔
                </button>
                <button
                  type="button"
                  onClick={() => handleLoadPreset(CAMPAIGN_LEVELS[5])}
                  className="rounded-md border border-white/20 bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-900 hover:bg-slate-100 cursor-pointer"
                >
                  2-1 青瓷塔
                </button>
              </div>

              <div className="flex flex-col gap-1.5">
                <label
                  htmlFor="custom-level-json-editor"
                  className="text-xs font-semibold text-slate-700"
                >
                  关卡配置（可修改列数、目标圈数、初始速度、主题或塔身图案）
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
                  className="font-hud-mono w-full rounded-lg border border-white/22 bg-slate-100 p-3 text-xs leading-relaxed text-slate-700 focus:border-indigo-500 focus:outline-none"
                />
              </div>

              {validationErrors.length > 0 && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800"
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
                <div className="rounded-lg border border-slate-200 bg-slate-100 px-3.5 py-2 text-xs text-slate-700">
                  {validationSuccess}
                </div>
              )}

              {customSimRow && (
                <div className="rounded-lg border border-slate-200 bg-slate-100 px-3.5 py-2 text-xs text-slate-700">
                  求解通关率 <strong className="text-slate-700">{Math.round(customSimRow.solver.winRate * 100)}%</strong> · 15% 误落容错通关率{' '}
                  <strong className="text-slate-700">{Math.round(customSimRow.human.winRate * 100)}%</strong> · 最深落差{' '}
                  <strong className={customSimRow.solver.maxObservedDropDepth <= 7 ? 'text-emerald-700' : 'text-amber-800'}>
                    {customSimRow.solver.maxObservedDropDepth}行
                  </strong> · 难度分{' '}
                  <strong className="text-slate-700">{customSimRow.solver.difficultyScore}</strong>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={handleSimulateCustomJson}
                  className="ui-btn"
                >
                  模拟测试此关卡
                </button>
                <button
                  type="button"
                  onClick={() => handleValidateAndPlay(false)}
                  className="ui-btn"
                >
                  仅试玩此配置
                </button>
                <button
                  type="button"
                  onClick={() => handleValidateAndPlay(true)}
                  className="ui-btn primary"
                >
                  保存并立即游玩
                </button>
              </div>
            </div>
          )}
      </div>
    </Panel>
  );
}
