import { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  DoorOpen,
  Footprints,
  Hand,
} from 'lucide-react';
import type { HudSnapshot } from '../game/types';

interface TouchControlsProps {
  hud: HudSnapshot;
  onMoveStick: (x: number, y: number) => void;
  onLookDelta: (dx: number, dy: number) => void;
  onSprint: (active: boolean) => void;
  onJump: () => void;
  onDriveInput: (partial: { throttle?: boolean; brake?: boolean; left?: boolean; right?: boolean }) => void;
  onInteract: () => void;
  onOpenZone: () => void;
}

export function TouchControls({
  hud,
  onMoveStick,
  onLookDelta,
  onSprint,
  onJump,
  onDriveInput,
  onInteract,
  onOpenZone,
}: TouchControlsProps) {
  const [knobPos, setKnobPos] = useState({ x: 0, y: 0 });
  const stickPointerId = useRef<number | null>(null);
  const stickCenter = useRef({ x: 0, y: 0 });

  const lookPointerId = useRef<number | null>(null);
  const lastLook = useRef({ x: 0, y: 0 });

  const isDriving = hud.activeVehicle !== null;

  // Virtual thumbstick handlers
  const handleStickDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const rect = e.currentTarget.getBoundingClientRect();
    stickPointerId.current = e.pointerId;
    stickCenter.current = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
    updateStick(e.clientX, e.clientY);
  };

  const handleStickMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    updateStick(e.clientX, e.clientY);
  };

  const handleStickUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (stickPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    stickPointerId.current = null;
    setKnobPos({ x: 0, y: 0 });
    onMoveStick(0, 0);
  };

  const updateStick = (clientX: number, clientY: number) => {
    const maxR = 42;
    const dx = clientX - stickCenter.current.x;
    const dy = clientY - stickCenter.current.y;
    const dist = Math.hypot(dx, dy);
    const clamped = Math.min(maxR, dist);
    const angle = Math.atan2(dy, dx);
    const kx = Math.cos(angle) * clamped;
    const ky = Math.sin(angle) * clamped;
    setKnobPos({ x: kx, y: ky });
    onMoveStick(kx / maxR, ky / maxR);
  };

  // Right-side touch drag look area
  const handleLookDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    lookPointerId.current = e.pointerId;
    lastLook.current = { x: e.clientX, y: e.clientY };
  };

  const handleLookMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    const dx = e.clientX - lastLook.current.x;
    const dy = e.clientY - lastLook.current.y;
    lastLook.current = { x: e.clientX, y: e.clientY };
    onLookDelta(dx * 0.006, dy * 0.005);
  };

  const handleLookUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (lookPointerId.current !== e.pointerId) return;
    e.stopPropagation();
    lookPointerId.current = null;
  };

  const holdDriveBtn = (key: 'throttle' | 'brake' | 'left' | 'right') => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.stopPropagation();
      e.currentTarget.setPointerCapture(e.pointerId);
      onDriveInput({ [key]: true });
    },
    onPointerUp: (e: React.PointerEvent) => {
      e.stopPropagation();
      onDriveInput({ [key]: false });
    },
    onPointerCancel: (e: React.PointerEvent) => {
      e.stopPropagation();
      onDriveInput({ [key]: false });
    },
  });

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-end">
      {/* Right-half look drag surface when on foot */}
      {!isDriving && (
        <div
          className="pointer-events-auto absolute right-0 top-24 bottom-44 w-1/2 touch-none-canvas"
          onPointerDown={handleLookDown}
          onPointerMove={handleLookMove}
          onPointerUp={handleLookUp}
          onPointerCancel={handleLookUp}
          aria-label="Área para girar cámara"
        />
      )}

      {/* Bottom Controls Row */}
      <div className="flex items-end justify-between p-4 sm:p-6">
        {!isDriving ? (
          <>
            {/* On Foot: Virtual Joystick */}
            <div
              className="pointer-events-auto relative flex h-32 w-32 items-center justify-center rounded-full border-2 border-white/25 bg-slate-950/60 touch-none-canvas"
              onPointerDown={handleStickDown}
              onPointerMove={handleStickMove}
              onPointerUp={handleStickUp}
              onPointerCancel={handleStickUp}
            >
              <div
                className="h-14 w-14 rounded-full border border-white/40 bg-slate-200/85 shadow-lg"
                style={{ transform: `translate(${knobPos.x}px, ${knobPos.y}px)` }}
              />
            </div>

            {/* On Foot: Action buttons (Interact, Sprint, Jump) */}
            <div className="pointer-events-auto flex flex-col items-end gap-2.5">
              {hud.nearbyPrompt && (
                <button
                  type="button"
                  onClick={onInteract}
                  className="flex h-12 items-center gap-2 rounded-xl border border-amber-300/60 bg-amber-500 px-4 text-sm font-bold text-slate-950 shadow-lg active:scale-95 transition"
                >
                  <Hand className="h-4 w-4" />
                  <span>{hud.nearbyPrompt.actionText.replace(' (E)', '')}</span>
                </button>
              )}

              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onSprint(true);
                  }}
                  onPointerUp={(e) => {
                    e.stopPropagation();
                    onSprint(false);
                  }}
                  onPointerCancel={() => onSprint(false)}
                  className="flex h-14 w-14 flex-col items-center justify-center rounded-2xl border border-white/25 bg-slate-950/75 text-[11px] font-semibold text-slate-100 active:bg-emerald-600"
                >
                  <Footprints className="h-5 w-5 text-emerald-400" />
                  <span>Correr</span>
                </button>
                <button
                  type="button"
                  onClick={onJump}
                  className="flex h-14 w-14 flex-col items-center justify-center rounded-2xl border border-white/25 bg-slate-950/75 text-[11px] font-semibold text-slate-100 active:bg-sky-600"
                >
                  <ArrowUp className="h-5 w-5 text-sky-400" />
                  <span>Saltar</span>
                </button>
              </div>
            </div>
          </>
        ) : (
          <>
            {/* Driving: Left / Right Steering */}
            <div className="pointer-events-auto flex items-center gap-3">
              <button
                type="button"
                {...holdDriveBtn('left')}
                className="flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-white/25 bg-slate-950/80 text-white active:bg-sky-600 touch-none-canvas"
                aria-label="Girar izquierda"
              >
                <ArrowLeft className="h-7 w-7" />
              </button>
              <button
                type="button"
                {...holdDriveBtn('right')}
                className="flex h-16 w-16 items-center justify-center rounded-2xl border-2 border-white/25 bg-slate-950/80 text-white active:bg-sky-600 touch-none-canvas"
                aria-label="Girar derecha"
              >
                <ArrowRight className="h-7 w-7" />
              </button>
            </div>

            {/* Driving: Dismount + Zone + Brake/Throttle Pedals */}
            <div className="pointer-events-auto flex flex-col items-end gap-2.5">
              <div className="flex items-center gap-2">
                {hud.nearbyPrompt?.kind === 'zone' && (
                  <button
                    type="button"
                    onClick={onOpenZone}
                    className="flex h-11 items-center gap-1.5 rounded-xl border border-cyan-300/60 bg-cyan-500 px-3.5 text-xs font-bold text-slate-950 shadow-md active:scale-95"
                  >
                    <Hand className="h-4 w-4" />
                    <span>Abrir {hud.nearbyPrompt.label}</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onInteract}
                  className="flex h-11 items-center gap-1.5 rounded-xl border border-white/25 bg-slate-900/90 px-3.5 text-xs font-semibold text-white shadow-md active:scale-95"
                >
                  <DoorOpen className="h-4 w-4 text-amber-400" />
                  <span>Bajar</span>
                </button>
              </div>

              <div className="flex items-end gap-3">
                <button
                  type="button"
                  {...holdDriveBtn('brake')}
                  className="flex h-16 w-16 flex-col items-center justify-center rounded-2xl border-2 border-rose-400/50 bg-slate-950/85 text-[11px] font-semibold text-rose-200 active:bg-rose-600 touch-none-canvas"
                >
                  <ArrowDown className="h-6 w-6" />
                  <span>Freno</span>
                </button>
                <button
                  type="button"
                  {...holdDriveBtn('throttle')}
                  className="flex h-20 w-20 flex-col items-center justify-center rounded-2xl border-2 border-emerald-400/60 bg-emerald-600/90 text-xs font-bold text-white shadow-lg active:bg-emerald-500 touch-none-canvas"
                >
                  <ArrowUp className="h-7 w-7" />
                  <span>Acelerar</span>
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
