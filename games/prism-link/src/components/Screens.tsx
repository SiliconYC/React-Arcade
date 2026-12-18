import { useState } from 'react';
import { ArrowLeft, Check, Globe, Play, Volume2, VolumeX } from 'lucide-react';
import { CopyBundle, formatDuration } from '../game/i18n';
import { COURSE_PACKS, COURSES } from '../game/levels';
import { CoursePackId, CourseRecord, Locale, PAIR_COLORS } from '../game/types';

interface TitleOverlayProps {
  currentCourseId: number;
  solvedCount: number;
  soundEnabled: boolean;
  locale: Locale;
  copy: CopyBundle;
  onPlay: () => void;
  onSelectCube: () => void;
  onToggleSound: () => void;
  onToggleLocale: () => void;
}

export function TitleOverlay({
  currentCourseId,
  solvedCount,
  soundEnabled,
  locale,
  copy,
  onPlay,
  onSelectCube,
  onToggleSound,
  onToggleLocale,
}: TitleOverlayProps) {
  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between p-5 sm:p-8">
      {/* Top Right Utility Controls */}
      <div className="flex items-center justify-between w-full max-w-5xl mx-auto">
        <div className="text-xs font-semibold tracking-wider text-slate-300/75 uppercase">
          {copy.solvedSummary(solvedCount, COURSES.length)}
        </div>
        <div className="pointer-events-auto flex items-center gap-2">
          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? copy.soundOn : copy.soundOff}
            className="h-10 px-3.5 rounded-xl bg-[#131b31]/90 hover:bg-[#1e2a4a] border border-white/14 text-slate-200 flex items-center gap-2 text-xs font-semibold transition-colors cursor-pointer"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
            <span className="hidden sm:inline">{soundEnabled ? copy.soundOn : copy.soundOff}</span>
          </button>
          <button
            type="button"
            onClick={onToggleLocale}
            className="h-10 px-3.5 rounded-xl bg-[#131b31]/90 hover:bg-[#1e2a4a] border border-white/14 text-slate-200 flex items-center gap-2 text-xs font-semibold transition-colors cursor-pointer"
          >
            <Globe className="w-4 h-4" />
            <span>{locale === 'en' ? '中文' : 'EN'}</span>
          </button>
        </div>
      </div>

      {/* Lower-Center Focal Title Card (Leaves the rotating 3D cube clearly framed above) */}
      <div className="pointer-events-auto w-full max-w-[380px] mx-auto mb-3 sm:mb-6 rounded-3xl bg-[#131b32]/92 border border-white/14 p-6 text-center shadow-2xl">
        <h1 className="text-3xl sm:text-4xl font-extrabold text-white tracking-tight">
          Prism Link
        </h1>
        <p className="text-sm text-slate-300/85 mt-2 leading-relaxed">
          {copy.titleSubtitle}
        </p>

        <button
          type="button"
          onClick={onPlay}
          className="mt-5 w-full h-12 rounded-xl bg-[#f2cb4c] hover:bg-[#f7d768] text-[#131a30] font-bold text-[15px] flex items-center justify-center gap-2 transition-colors shadow-md cursor-pointer"
        >
          <Play className="w-4 h-4 fill-current" />
          <span>
            {copy.play} · {copy.coursePrefix(currentCourseId)}
          </span>
        </button>

        <button
          type="button"
          onClick={onSelectCube}
          className="mt-2.5 w-full h-11 rounded-xl bg-[#1b2542] hover:bg-[#253359] border border-white/12 text-slate-100 font-semibold text-sm transition-colors cursor-pointer"
        >
          {copy.selectCube}
        </button>
      </div>
    </div>
  );
}

interface SelectCubeScreenProps {
  currentCourseId: number;
  records: Record<number, CourseRecord>;
  locale: Locale;
  copy: CopyBundle;
  onSelectCourse: (courseId: number) => void;
  onBack: () => void;
}

type FilterKey = 'all' | CoursePackId;

export function SelectCubeScreen({
  currentCourseId,
  records,
  locale,
  copy,
  onSelectCourse,
  onBack,
}: SelectCubeScreenProps) {
  const [filter, setFilter] = useState<FilterKey>('all');

  const solvedCount = Object.keys(records).length;
  const filtered = COURSES.filter((c) => (filter === 'all' ? true : c.pack === filter));

  const tabs: { key: FilterKey; label: string }[] = [
    { key: 'all', label: copy.allCourses },
    ...COURSE_PACKS.map((p) => ({
      key: p.id as FilterKey,
      label: locale === 'zh' ? p.labelZh : p.label,
    })),
  ];

  return (
    <div className="fixed inset-0 z-30 bg-[#12192e]/96 flex flex-col overflow-hidden">
      {/* Header */}
      <header className="flex items-center justify-between gap-4 px-5 sm:px-8 py-4 border-b border-white/10 max-w-5xl w-full mx-auto">
        <button
          type="button"
          onClick={onBack}
          className="flex items-center gap-2 text-sm font-semibold text-slate-200 hover:text-white px-3 py-2 -ml-3 rounded-xl hover:bg-white/8 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{copy.back}</span>
        </button>

        <h1 className="text-lg sm:text-xl font-bold text-white tracking-tight whitespace-nowrap">
          {copy.selectCube}
        </h1>

        <div className="text-xs sm:text-sm font-medium text-slate-300 font-tabular whitespace-nowrap shrink-0">
          {copy.solvedSummary(solvedCount, COURSES.length)}
        </div>
      </header>

      {/* Filter Bar */}
      <div className="px-5 sm:px-8 pt-4 pb-2 max-w-5xl w-full mx-auto">
        <div className="inline-flex items-center gap-1 p-1 rounded-xl bg-[#1a233d] border border-white/10 overflow-x-auto max-w-full">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => setFilter(t.key)}
              className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                filter === t.key
                  ? 'bg-[#4b6699] text-white shadow-sm'
                  : 'text-slate-300 hover:text-white'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {/* Course Grid */}
      <div className="flex-1 overflow-y-auto px-5 sm:px-8 py-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 max-w-5xl mx-auto pb-8">
          {filtered.map((course) => {
            const rec = records[course.id];
            const isCurrent = course.id === currentCourseId;
            const title = locale === 'zh' ? course.nameZh : course.name;

            return (
              <button
                key={course.id}
                type="button"
                onClick={() => onSelectCourse(course.id)}
                className={`text-left rounded-2xl p-4 border transition-colors cursor-pointer flex flex-col justify-between gap-3 ${
                  isCurrent
                    ? 'bg-[#202d50] border-[#7798d4]'
                    : 'bg-[#17203a] hover:bg-[#1e2a4a] border-white/10'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
                      {copy.coursePrefix(course.id)} · {copy.packLabel(course.pack)} · {copy.facesLabel}
                    </div>
                    <div className="text-base font-bold text-white mt-0.5">{title}</div>
                  </div>
                  {rec && (
                    <div
                      className="w-7 h-7 rounded-full bg-emerald-500/20 border border-emerald-400/40 flex items-center justify-center text-emerald-300 shrink-0"
                      aria-label="Solved"
                    >
                      <Check className="w-4 h-4" />
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/8">
                  <div className="flex items-center gap-1.5">
                    {course.pairs.map((p) => (
                      <span
                        key={p.color}
                        className="w-3 h-3 rounded-full border border-white/25"
                        style={{ backgroundColor: PAIR_COLORS[p.color].hex }}
                      />
                    ))}
                    <span className="text-xs text-slate-400 ml-1">
                      {copy.pairsLabel(course.pairs.length)}
                    </span>
                  </div>

                  {rec && (
                    <span className="text-xs text-slate-300 font-tabular">
                      {copy.bestLabel(rec.bestMoves, formatDuration(rec.bestTimeSec))}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
