import {
  Compass,
  Eye,
  Fuel,
  Gamepad2,
  Map as MapIcon,
  MousePointer,
  Pause,
  Volume2,
  VolumeX,
  Zap,
} from 'lucide-react';
import type { HudSnapshot } from '../game/types';

interface TopHudProps {
  hud: HudSnapshot;
  onTogglePerspective: () => void;
  onCycleControls: () => void;
  onTogglePointerLock: () => void;
  onToggleMute: () => void;
  onOpenPause: () => void;
  onOpenMap: () => void;
}

export function TopHud({
  hud,
  onTogglePerspective,
  onCycleControls,
  onTogglePointerLock,
  onToggleMute,
  onOpenPause,
  onOpenMap,
}: TopHudProps) {
  const activeFuel =
    hud.activeVehicle === 'moto'
      ? hud.motoFuel
      : hud.activeVehicle === 'truck'
        ? hud.truckFuel
        : null;

  const controlLabel =
    hud.controlMode === 'auto'
      ? hud.effectiveTouch
        ? 'Auto (Táctil)'
        : 'Auto (PC)'
      : hud.controlMode === 'touch'
        ? 'Táctil'
        : 'PC';

  const arrowDeg =
    hud.objectiveAngleRad !== null ? Math.round((-hud.objectiveAngleRad * 180) / Math.PI) : 0;

  return (
    <header className="pointer-events-none fixed inset-x-0 top-0 z-20 flex flex-col gap-2 p-2.5 sm:p-3.5">
      {/* Row 1: Vital Stats + Controls Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Left: Energy, Money, Fuel (when driving) */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-2 rounded-xl border border-white/15 bg-slate-950/88 px-3 py-2 shadow-lg">
          {/* Energy */}
          <div className="flex items-center gap-2 pr-2 border-r border-white/10">
            <Zap className={`h-4 w-4 shrink-0 ${hud.energy < 25 ? 'text-rose-400' : 'text-emerald-400'}`} />
            <div className="flex flex-col">
              <div className="flex items-center justify-between gap-2 text-[11px] leading-none text-slate-300">
                <span>Energía</span>
                <span className="font-display font-semibold tabular-nums text-white">{hud.energy}%</span>
              </div>
              <div className="mt-1 h-1.5 w-16 sm:w-20 overflow-hidden rounded-full bg-slate-800">
                <div
                  className={`h-full transition-all duration-150 ${
                    hud.energy < 25 ? 'bg-rose-500' : 'bg-emerald-500'
                  }`}
                  style={{ width: `${hud.energy}%` }}
                />
              </div>
            </div>
          </div>

          {/* Money */}
          <div className="flex items-center gap-1.5 pr-2 border-r border-white/10">
            <span className="font-display text-sm sm:text-base font-bold tabular-nums text-amber-400">
              ${hud.money.toLocaleString('es-ES')}
            </span>
          </div>

          {/* Fuel (prominent when driving) */}
          {activeFuel !== null ? (
            <div className="flex items-center gap-2 pr-1">
              <Fuel className={`h-4 w-4 shrink-0 ${activeFuel < 20 ? 'text-rose-400' : 'text-cyan-400'}`} />
              <div className="flex flex-col">
                <div className="flex items-center justify-between gap-2 text-[11px] leading-none text-slate-300">
                  <span>{hud.activeVehicle === 'moto' ? 'Moto' : 'Volqueta'}</span>
                  <span className="font-display font-semibold tabular-nums text-white">{activeFuel}%</span>
                </div>
                <div className="mt-1 h-1.5 w-16 sm:w-20 overflow-hidden rounded-full bg-slate-800">
                  <div
                    className={`h-full transition-all duration-150 ${
                      activeFuel < 20 ? 'bg-rose-500' : 'bg-cyan-400'
                    }`}
                    style={{ width: `${activeFuel}%` }}
                  />
                </div>
              </div>
              <span className="ml-1 font-display text-xs font-semibold tabular-nums text-slate-200">
                {hud.vehicleSpeedKmh} km/h
              </span>
            </div>
          ) : (
            <div className="hidden sm:flex items-center gap-2 text-xs text-slate-300">
              <span>Miradores {hud.discoveredViewpoints.length}/5</span>
              <span aria-hidden="true">·</span>
              <span>Entregas {hud.deliveriesCompleted}</span>
            </div>
          )}
        </div>

        {/* Right: Quick Action Buttons */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={onTogglePerspective}
            title="Cambiar vista 1ª / 3ª persona (Tecla V)"
            className="flex h-10 items-center gap-1.5 rounded-xl border border-white/15 bg-slate-950/88 px-3 text-xs font-semibold text-slate-100 hover:bg-slate-800 active:scale-95 transition whitespace-nowrap shrink-0"
          >
            <Eye className="h-4 w-4 text-sky-400" />
            <span>Vista: {hud.perspective === 'first' ? '1ª' : '3ª'}</span>
          </button>

          <button
            type="button"
            onClick={onCycleControls}
            title="Alternar modo de controles (Auto / Táctil / PC)"
            className="flex h-10 items-center gap-1.5 rounded-xl border border-white/15 bg-slate-950/88 px-3 text-xs font-semibold text-slate-100 hover:bg-slate-800 active:scale-95 transition whitespace-nowrap shrink-0"
          >
            <Gamepad2 className="h-4 w-4 text-amber-400" />
            <span>Controles: {controlLabel}</span>
          </button>

          {!hud.effectiveTouch && (
            <button
              type="button"
              onClick={onTogglePointerLock}
              title="Activar cámara libre estilo FPS (Esc para salir)"
              className={`hidden md:flex h-10 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition whitespace-nowrap shrink-0 ${
                hud.isPointerLocked
                  ? 'border-sky-400/60 bg-sky-950/90 text-sky-200'
                  : 'border-white/15 bg-slate-950/88 text-slate-100 hover:bg-slate-800'
              }`}
            >
              <MousePointer className="h-3.5 w-3.5 text-sky-400" />
              <span>{hud.isPointerLocked ? 'Ratón bloqueado (Esc)' : 'Bloquear ratón (FPS)'}</span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenMap}
            title="Ver mapa del valle (M)"
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-slate-950/88 text-slate-100 hover:bg-slate-800 active:scale-95 transition shrink-0"
            aria-label="Mapa"
          >
            <MapIcon className="h-4 w-4 text-emerald-400" />
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            title={hud.muted ? 'Activar sonido' : 'Silenciar sonido'}
            className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/15 bg-slate-950/88 text-slate-100 hover:bg-slate-800 active:scale-95 transition shrink-0"
            aria-label={hud.muted ? 'Activar sonido' : 'Silenciar'}
          >
            {hud.muted ? <VolumeX className="h-4 w-4 text-slate-400" /> : <Volume2 className="h-4 w-4 text-slate-200" />}
          </button>

          <button
            type="button"
            onClick={onOpenPause}
            title="Pausa / Reiniciar (Esc)"
            className="flex h-10 items-center gap-1.5 rounded-xl border border-white/15 bg-slate-950/88 px-3 text-xs font-semibold text-slate-100 hover:bg-slate-800 active:scale-95 transition whitespace-nowrap shrink-0"
          >
            <Pause className="h-4 w-4 text-slate-200" />
            <span className="hidden sm:inline">Pausa</span>
          </button>
        </div>
      </div>

      {/* Row 2: Compact Active Objective & Compass Arrow */}
      <div className="flex items-center justify-center">
        <div className="pointer-events-auto flex max-w-full items-center gap-2.5 rounded-xl border border-white/12 bg-slate-950/85 px-3 py-1.5 text-xs shadow-md">
          <div
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-slate-800 text-amber-400"
            style={{ transform: `rotate(${arrowDeg}deg)` }}
            aria-hidden="true"
          >
            <Compass className="h-4 w-4" />
          </div>
          <span className="truncate font-medium text-slate-100 max-w-[60vw] sm:max-w-md">
            {hud.objectiveTitle}
          </span>
          {hud.objectiveDistance !== null && (
            <span className="font-display font-semibold tabular-nums text-amber-300 whitespace-nowrap">
              {hud.objectiveDistance} m
            </span>
          )}
        </div>
      </div>
    </header>
  );
}
