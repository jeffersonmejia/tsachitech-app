import { ChevronRight } from 'lucide-react';
import { AUTO_IDLE_START_SEC } from '../data/autoShowcaseScript';

interface BomboliIntroOverlayProps {
  visible: boolean;
  fadingOut: boolean;
  autoModeEnabled: boolean;
  idleCountdownSec: number | null;
  onToggleAutoMode: () => void;
  onEnterZaracay: () => void;
}

/**
 * Hero onboarding panel perched at Mirador Cerro Bombolí (620 msnm).
 * Styled with an Apple iOS 27 Liquid Glass translucent material so the
 * live 3D Santo Domingo panorama refracts softly behind clean typography.
 * Includes an iOS switch to enable or disable the 7-second automatic tour.
 */
export function BomboliIntroOverlay({
  visible,
  fadingOut,
  autoModeEnabled,
  idleCountdownSec,
  onToggleAutoMode,
  onEnterZaracay,
}: BomboliIntroOverlayProps) {
  if (!visible) return null;

  const countdownProgressPct =
    autoModeEnabled && idleCountdownSec !== null
      ? Math.max(
          0,
          Math.min(100, ((AUTO_IDLE_START_SEC - idleCountdownSec) / AUTO_IDLE_START_SEC) * 100),
        )
      : 0;

  return (
    <div
      className={`fixed inset-0 z-40 pointer-events-none flex items-end justify-start p-5 sm:p-9 md:p-12 transition-opacity duration-400 ease-out ${
        fadingOut ? 'opacity-0' : 'opacity-100'
      }`}
    >
      {/* Subtle localized bottom-left contrast veil that keeps the 3D vista bright and crisp */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 bg-gradient-to-tr from-black/35 via-black/10 to-transparent"
      />

      {/* iOS 27 Liquid Glass Surface */}
      <section
        aria-label="Mirador Cerro Bombolí"
        className="relative pointer-events-auto w-full max-w-[448px] rounded-[32px] bg-white/[0.16] backdrop-blur-2xl backdrop-saturate-[190%] border border-white/35 px-7 py-7 sm:px-8 sm:py-8 shadow-[0_24px_64px_-12px_rgba(0,0,0,0.42),inset_0_1px_0.5px_rgba(255,255,255,0.65),inset_0_-1px_0.5px_rgba(255,255,255,0.12)] transition-transform duration-300 ease-out"
      >
        {/* Top subtle liquid-glass specular sheen */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-6 top-0 h-px bg-gradient-to-r from-transparent via-white/75 to-transparent"
        />

        <div className="relative space-y-4">
          {/* Quiet unboxed location line */}
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[12.5px] font-medium tracking-[-0.005em] text-white/80 drop-shadow-[0_1px_6px_rgba(0,0,0,0.28)]">
            <span>Santo Domingo</span>
            <span aria-hidden="true" className="text-white/45">·</span>
            <span className="tabular-nums">620 m s. n. m.</span>
          </div>

          {/* Crisp Apple-style balanced display title */}
          <h1 className="font-display text-[28px] sm:text-[33px] font-semibold tracking-[-0.03em] leading-[1.1] text-white text-balance drop-shadow-[0_2px_14px_rgba(0,0,0,0.28)]">
            Desde el Bombolí se ve toda la tierra colorada.
          </h1>

          {/* Refined body copy */}
          <p className="text-[15px] sm:text-[15.5px] leading-[1.48] text-white/85 font-normal drop-shadow-[0_1px_8px_rgba(0,0,0,0.24)]">
            Ante El Niño, muchos pronostican. Pocos actúan a tiempo.
          </p>

          {/* Single luminous iOS 27 tactile capsule action */}
          <div className="pt-2">
            <button
              type="button"
              onClick={onEnterZaracay}
              disabled={fadingOut}
              className="group inline-flex items-center gap-2 rounded-full bg-white/92 hover:bg-white active:scale-[0.97] text-[#0B1220] font-semibold text-[15px] tracking-[-0.01em] pl-5 pr-3.5 py-2.5 shadow-[0_8px_24px_rgba(0,0,0,0.22),inset_0_1px_0_rgba(255,255,255,0.95)] transition-all duration-150 ease-out cursor-pointer disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80"
            >
              <span className="whitespace-nowrap">Entrar a Barrio Zaracay</span>
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-black/[0.07] text-[#0B1220] transition-transform duration-150 group-hover:translate-x-0.5">
                <ChevronRight className="w-4 h-4 stroke-[2.4]" />
              </span>
            </button>
          </div>

          {/* iOS 27 Automatic Mode Toggle + Optional 7-second Countdown */}
          {!fadingOut && (
            <div className="pt-2.5 border-t border-white/15 space-y-2">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[12.5px] font-semibold text-white/92 leading-tight">
                    Modo automático
                  </p>
                  <p className="text-[11px] text-white/70 tabular-nums leading-snug mt-0.5">
                    {autoModeEnabled && idleCountdownSec !== null
                      ? `Recorrido guiado inicia en ${Math.max(1, Math.ceil(idleCountdownSec))} s`
                      : 'Desactivado · Control manual'}
                  </p>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={autoModeEnabled}
                  aria-label={
                    autoModeEnabled ? 'Desactivar modo automático' : 'Encender modo automático'
                  }
                  onClick={onToggleAutoMode}
                  className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full border transition-colors duration-200 ease-out cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/80 ${
                    autoModeEnabled
                      ? 'bg-[#34C759]/90 border-white/40 shadow-[inset_0_1px_2px_rgba(0,0,0,0.18)]'
                      : 'bg-white/20 border-white/30 shadow-[inset_0_1px_2px_rgba(0,0,0,0.28)]'
                  }`}
                >
                  <span
                    aria-hidden="true"
                    className={`pointer-events-none inline-block h-[22px] w-[22px] rounded-full bg-white shadow-[0_2px_6px_rgba(0,0,0,0.28)] transition-transform duration-200 ease-out ${
                      autoModeEnabled ? 'translate-x-[22px]' : 'translate-x-[2px]'
                    }`}
                  />
                </button>
              </div>

              {autoModeEnabled && idleCountdownSec !== null && (
                <div className="h-[2.5px] w-full rounded-full bg-white/20 overflow-hidden">
                  <div
                    className="h-full bg-white/90 rounded-full transition-[width] duration-150 ease-linear"
                    style={{ width: `${countdownProgressPct}%` }}
                  />
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
