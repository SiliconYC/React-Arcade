import { Globe, Volume2, VolumeX, X } from 'lucide-react';
import { CopyBundle, formatDuration } from '../game/i18n';
import { CourseDefinition, Locale } from '../game/types';

interface VictoryModalProps {
  course: CourseDefinition;
  moves: number;
  elapsedSec: number;
  locale: Locale;
  copy: CopyBundle;
  onClose: () => void;
  onNextCourse: () => void;
  onReplay: () => void;
  onSelectCube: () => void;
  onTitleScreen: () => void;
}

export function VictoryModal({
  course,
  moves,
  elapsedSec,
  locale,
  copy,
  onClose,
  onNextCourse,
  onReplay,
  onSelectCube,
  onTitleScreen,
}: VictoryModalProps) {
  const courseTitle = locale === 'zh' ? course.nameZh : course.name;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-end items-center p-4 sm:p-6 pb-6 sm:pb-10">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="victory-title"
        className="pointer-events-auto w-full max-w-[360px] rounded-3xl bg-[#131b32]/95 border border-white/14 p-5 sm:p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id="victory-title" className="text-2xl font-bold text-white tracking-tight">
              {copy.cubeSolved}
            </h2>
            <p className="text-sm text-slate-300/85 mt-0.5">{courseTitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Dismiss result card"
            className="w-9 h-9 rounded-full bg-[#1e2847] hover:bg-[#2a3860] border border-white/12 flex items-center justify-center text-slate-200 transition-colors cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Moves & Time Stat Boxes */}
        <div className="grid grid-cols-2 gap-2.5 mt-4">
          <div className="rounded-xl bg-[#1c2642] border border-white/10 py-2.5 px-3 text-center">
            <span className="text-sm sm:text-[15px] font-semibold text-white font-tabular">
              {copy.movesCount(moves)}
            </span>
          </div>
          <div className="rounded-xl bg-[#1c2642] border border-white/10 py-2.5 px-3 text-center">
            <span className="text-sm sm:text-[15px] font-semibold text-white font-tabular">
              {formatDuration(elapsedSec)}
            </span>
          </div>
        </div>

        {/* Golden Primary CTA: Next course */}
        <button
          type="button"
          onClick={onNextCourse}
          className="mt-4 w-full h-12 rounded-xl bg-[#f2cb4c] hover:bg-[#f7d768] active:bg-[#e5be3e] text-[#131a30] font-bold text-[15px] transition-colors shadow-md cursor-pointer"
        >
          {copy.nextCourse}
        </button>

        {/* Secondary Actions: Replay | Select Cube */}
        <div className="grid grid-cols-2 gap-2.5 mt-2.5">
          <button
            type="button"
            onClick={onReplay}
            className="h-11 rounded-xl bg-[#1a233d] hover:bg-[#243154] border border-white/12 text-slate-100 font-semibold text-sm transition-colors cursor-pointer"
          >
            {copy.replay}
          </button>
          <button
            type="button"
            onClick={onSelectCube}
            className="h-11 rounded-xl bg-[#1a233d] hover:bg-[#243154] border border-white/12 text-slate-100 font-semibold text-sm transition-colors cursor-pointer"
          >
            {copy.selectCube}
          </button>
        </div>

        {/* Title Screen Button */}
        <button
          type="button"
          onClick={onTitleScreen}
          className="mt-2.5 w-full h-11 rounded-xl bg-[#151d34] hover:bg-[#1e2a4a] border border-white/10 text-slate-200 font-semibold text-sm transition-colors cursor-pointer"
        >
          {copy.titleScreen}
        </button>
      </div>
    </div>
  );
}

interface PauseModalProps {
  course: CourseDefinition;
  soundEnabled: boolean;
  locale: Locale;
  copy: CopyBundle;
  onResume: () => void;
  onRestart: () => void;
  onSelectCube: () => void;
  onTitleScreen: () => void;
  onToggleSound: () => void;
  onToggleLocale: () => void;
}

export function PauseModal({
  course,
  soundEnabled,
  locale,
  copy,
  onResume,
  onRestart,
  onSelectCube,
  onTitleScreen,
  onToggleSound,
  onToggleLocale,
}: PauseModalProps) {
  const courseTitle = locale === 'zh' ? course.nameZh : course.name;

  return (
    <div className="fixed inset-0 z-30 bg-[#0c1121]/75 flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pause-title"
        className="w-full max-w-[350px] rounded-3xl bg-[#141c34] border border-white/14 p-6 shadow-2xl"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
              {copy.coursePrefix(course.id)} · {copy.packLabel(course.pack)}
            </div>
            <h2 id="pause-title" className="text-2xl font-bold text-white tracking-tight mt-0.5">
              {copy.pausedTitle}
            </h2>
            <p className="text-sm text-slate-300/80 mt-0.5">{courseTitle}</p>
          </div>
          <button
            type="button"
            onClick={onResume}
            aria-label={copy.resume}
            className="w-9 h-9 rounded-full bg-[#1e2847] hover:bg-[#2a3860] border border-white/12 flex items-center justify-center text-slate-200 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <button
          type="button"
          onClick={onResume}
          className="mt-5 w-full h-12 rounded-xl bg-[#f2cb4c] hover:bg-[#f7d768] text-[#131a30] font-bold text-[15px] transition-colors cursor-pointer"
        >
          {copy.resume}
        </button>

        <div className="grid grid-cols-2 gap-2.5 mt-2.5">
          <button
            type="button"
            onClick={onRestart}
            className="h-11 rounded-xl bg-[#1c2642] hover:bg-[#263459] border border-white/12 text-slate-100 font-semibold text-sm transition-colors cursor-pointer"
          >
            {copy.restart}
          </button>
          <button
            type="button"
            onClick={onSelectCube}
            className="h-11 rounded-xl bg-[#1c2642] hover:bg-[#263459] border border-white/12 text-slate-100 font-semibold text-sm transition-colors cursor-pointer"
          >
            {copy.selectCube}
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5 mt-2.5">
          <button
            type="button"
            onClick={onToggleSound}
            className="h-11 rounded-xl bg-[#18213a] hover:bg-[#222f52] border border-white/10 text-slate-200 font-medium text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            {soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4 text-slate-400" />}
            <span>{soundEnabled ? copy.soundOn : copy.soundOff}</span>
          </button>
          <button
            type="button"
            onClick={onToggleLocale}
            className="h-11 rounded-xl bg-[#18213a] hover:bg-[#222f52] border border-white/10 text-slate-200 font-medium text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Globe className="w-4 h-4" />
            <span>{locale === 'en' ? '中文' : 'English'}</span>
          </button>
        </div>

        <button
          type="button"
          onClick={onTitleScreen}
          className="mt-2.5 w-full h-11 rounded-xl bg-[#12192e] hover:bg-[#1c2642] border border-white/10 text-slate-300 font-semibold text-sm transition-colors cursor-pointer"
        >
          {copy.titleScreen}
        </button>

        <p className="text-[12px] text-slate-400 text-center mt-4 leading-relaxed">
          {copy.howToTip}
        </p>
      </div>
    </div>
  );
}
