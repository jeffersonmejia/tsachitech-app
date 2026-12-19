import { ChevronLeft, ChevronRight, ExternalLink, Pause, Play, X } from 'lucide-react';
import {
  AUTO_SHOWCASE_CHAPTERS,
  AUTO_SHOWCASE_TOTAL_SEC,
  type AutoShowcaseChapter,
  formatShowcaseClock,
} from '../data/autoShowcaseScript';

interface AutoShowcaseNarratorProps {
  visible: boolean;
  chapter: AutoShowcaseChapter;
  chapterProgress: number;
  elapsedSec: number;
  paused: boolean;
  radarOpen: boolean;
  mobileModalOpen: boolean;
  containmentStepLabel?: string | null;
  onTogglePause: () => void;
  onPrevChapter: () => void;
  onNextChapter: () => void;
  onStop: () => void;
}

/**
 * Compact iOS 27 Liquid Glass autonomous slide narrator positioned above the
 * bottom-left circular radar (or docked bottom-left beside the Mobile App modal).
 * Uses structured brief justified APA-cited copy per slide and renders the full
 * APA 7th edition bibliography with clickable URLs on the closing slide.
 */
export function AutoShowcaseNarrator({
  visible,
  chapter,
  chapterProgress,
  elapsedSec,
  paused,
  radarOpen,
  mobileModalOpen,
  containmentStepLabel = null,
  onTogglePause,
  onPrevChapter,
  onNextChapter,
  onStop,
}: AutoShowcaseNarratorProps) {
  if (!visible) return null;

  const totalPct = Math.max(0, Math.min(100, (elapsedSec / AUTO_SHOWCASE_TOTAL_SEC) * 100));
  const stepPct = Math.max(0, Math.min(100, chapterProgress * 100));
  const chapterNum = String(chapter.index + 1).padStart(2, '0');
  const totalChapters = String(AUTO_SHOWCASE_CHAPTERS.length).padStart(2, '0');
  const hasReferences = Boolean(chapter.references && chapter.references.length > 0);

  const positionClass = mobileModalOpen
    ? 'fixed left-4 bottom-4 z-[60]'
    : radarOpen
      ? 'absolute left-4 bottom-[288px] sm:bottom-[318px] z-30'
      : 'absolute left-4 bottom-[66px] z-30';

  const surfaceClass = mobileModalOpen
    ? 'bg-slate-900/86 text-white border-white/20 shadow-[0_24px_60px_-10px_rgba(0,0,0,0.6),inset_0_1px_0_rgba(255,255,255,0.22)]'
    : 'bg-white/82 text-[#0B1220] border-white/75 shadow-[0_18px_46px_-10px_rgba(15,23,42,0.28),inset_0_1px_0_rgba(255,255,255,0.92),inset_0_-1px_0_rgba(255,255,255,0.25)]';

  const mutedText = mobileModalOpen ? 'text-slate-200' : 'text-slate-700';
  const subtleText = mobileModalOpen ? 'text-slate-400' : 'text-slate-500';
  const accentText = mobileModalOpen ? 'text-sky-300' : 'text-[#0066D6]';
  const dividerClass = mobileModalOpen ? 'border-white/12' : 'border-slate-900/10';
  const iconBtnClass = mobileModalOpen
    ? 'text-slate-200 hover:text-white hover:bg-white/12'
    : 'text-slate-700 hover:text-[#0B1220] hover:bg-black/[0.06]';

  return (
    <section
      aria-label="Recorrido guiado Santo Domingo"
      aria-live="polite"
      className={`pointer-events-auto ${positionClass} w-[calc(100vw-2rem)] ${
        hasReferences ? 'max-w-[404px]' : 'max-w-[356px]'
      } rounded-[24px] backdrop-blur-2xl backdrop-saturate-[190%] border overflow-hidden transition-all duration-300 ease-out ${surfaceClass}`}
    >
      {/* Ultra-slim 4:30 overall progress track */}
      <div
        aria-hidden="true"
        className={`h-[3px] w-full ${mobileModalOpen ? 'bg-white/10' : 'bg-slate-900/[0.08]'}`}
      >
        <div
          className="h-full bg-gradient-to-r from-[#0A84FF] to-[#059669] transition-[width] duration-200 ease-linear"
          style={{ width: `${totalPct}%` }}
        />
      </div>

      <div className="px-4 py-3 space-y-2">
        {/* Slide Header: Index · Kicker + Autonomous Clock + Manual Controls */}
        <div className="flex items-center justify-between gap-2">
          <div className={`min-w-0 flex items-center gap-1.5 text-[11px] font-medium truncate ${subtleText}`}>
            <span className={`font-semibold tabular-nums ${accentText}`}>
              {chapterNum}/{totalChapters}
            </span>
            <span aria-hidden="true" className="opacity-40">·</span>
            <span className="truncate">{chapter.kicker}</span>
          </div>

          <div className="shrink-0 flex items-center gap-0.5">
            <span className={`text-[10.5px] font-mono tabular-nums mr-1 ${subtleText}`}>
              {formatShowcaseClock(elapsedSec)}/{formatShowcaseClock(AUTO_SHOWCASE_TOTAL_SEC)}
            </span>
            <button
              type="button"
              onClick={onPrevChapter}
              title="Paso anterior"
              aria-label="Paso anterior"
              className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors cursor-pointer ${iconBtnClass}`}
            >
              <ChevronLeft className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onTogglePause}
              title={paused ? 'Reanudar recorrido' : 'Pausar recorrido'}
              aria-label={paused ? 'Reanudar recorrido' : 'Pausar recorrido'}
              className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors cursor-pointer ${iconBtnClass}`}
            >
              {paused ? (
                <Play className="w-3 h-3 fill-current" aria-hidden="true" />
              ) : (
                <Pause className="w-3 h-3" aria-hidden="true" />
              )}
            </button>
            <button
              type="button"
              onClick={onNextChapter}
              title="Siguiente paso"
              aria-label="Siguiente paso"
              className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors cursor-pointer ${iconBtnClass}`}
            >
              <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onStop}
              title="Salir del recorrido"
              aria-label="Salir del recorrido"
              className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors cursor-pointer ${iconBtnClass}`}
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Structured Slide Title Block */}
        <div className="space-y-0.5">
          {containmentStepLabel && (
            <p
              className={`text-[10.5px] font-semibold tracking-[-0.01em] leading-snug ${
                mobileModalOpen ? 'text-emerald-300' : 'text-emerald-700'
              }`}
            >
              {containmentStepLabel}
            </p>
          )}
          <h2 className="font-display text-[13.5px] sm:text-[14px] font-semibold tracking-[-0.02em] leading-[1.22] text-balance">
            {chapter.title}
          </h2>
        </div>

        {/* Concise Justified Narrative with APA 7th Edition In-Text Citation */}
        <p className={`text-[11.5px] leading-[1.46] text-justify hyphens-auto ${mutedText}`}>
          {chapter.body}
        </p>

        {/* Closing Slide: Full APA 7th Edition Reference List with Clickable URLs */}
        {hasReferences && chapter.references && (
          <div
            className={`max-h-[168px] overflow-y-auto pr-1.5 space-y-1.5 border-t pt-2 ${dividerClass}`}
          >
            {chapter.references.map((ref) => (
              <p
                key={ref.id}
                className={`pl-3 -indent-3 text-[10px] leading-[1.38] text-justify ${mutedText}`}
              >
                <span>{ref.authorYear} </span>
                <em className="italic">{ref.title}</em>{' '}
                <span>{ref.publisher} </span>
                <a
                  href={ref.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`inline-flex items-center gap-0.5 underline decoration-1 underline-offset-2 break-all font-medium ${accentText}`}
                >
                  <span>{ref.url}</span>
                  <ExternalLink className="w-2.5 h-2.5 shrink-0 inline" aria-hidden="true" />
                </a>
              </p>
            ))}
          </div>
        )}

        {/* Quantitative Slide Takeaway + Micro Step Progress */}
        <div className={`pt-2 border-t ${dividerClass} flex items-center justify-between gap-2`}>
          <p className={`text-[10.5px] font-semibold tabular-nums leading-snug ${accentText}`}>
            {chapter.highlight}
          </p>
          <div
            aria-hidden="true"
            className={`shrink-0 w-10 h-[2.5px] rounded-full overflow-hidden ${
              mobileModalOpen ? 'bg-white/15' : 'bg-slate-900/10'
            }`}
          >
            <div
              className="h-full bg-[#0A84FF] rounded-full transition-[width] duration-150 ease-linear"
              style={{ width: `${stepPct}%` }}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
