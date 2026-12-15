import { useEffect, useRef, useState } from 'react';
import { DoorOpen, Hand } from 'lucide-react';
import { TopHud } from './components/TopHud';
import { TouchControls } from './components/TouchControls';
import { PauseMapModal, ZoneModal } from './components/ZonePanels';
import { GameEngine } from './game/GameEngine';
import type { HudSnapshot, ToastNotice, ZoneDef } from './game/types';

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [activeZone, setActiveZone] = useState<ZoneDef | null>(null);
  const [modalMode, setModalMode] = useState<'pause' | 'map' | null>(null);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);
  const [webglError, setWebglError] = useState<string | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const engine = new GameEngine(container, {
      onHudUpdate: (snap) => setHud(snap),
      onOpenZone: (zone) => {
        engine.setPaused(true);
        setActiveZone(zone);
      },
      onToast: (toast) => {
        setToasts((prev) => [...prev.slice(-2), toast]);
        window.setTimeout(() => {
          setToasts((prev) => prev.filter((t) => t.id !== toast.id));
        }, 4200);
      },
      onWebglError: (msg) => setWebglError(msg),
    });

    engineRef.current = engine;
    void engine.init();

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Global modal shortcuts (Esc / M)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'KeyM' && !e.repeat) {
        if (activeZone) return;
        setModalMode((prev) => {
          const next = prev === 'map' ? null : 'map';
          engineRef.current?.setPaused(next !== null);
          return next;
        });
      } else if (e.code === 'Escape' && !e.repeat) {
        if (activeZone) {
          setActiveZone(null);
          engineRef.current?.setPaused(false);
        } else if (modalMode) {
          setModalMode(null);
          engineRef.current?.setPaused(false);
        } else if (!document.pointerLockElement) {
          setModalMode('pause');
          engineRef.current?.setPaused(true);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeZone, modalMode]);

  const closeZone = () => {
    setActiveZone(null);
    engineRef.current?.setPaused(false);
  };

  const closeModal = () => {
    setModalMode(null);
    engineRef.current?.setPaused(false);
  };

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-slate-950">
      {/* Isolated WebGL canvas mount container */}
      <div ref={mountRef} className="absolute inset-0 h-full w-full" />

      {/* Initial loading backdrop */}
      {!hud && !webglError && (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-slate-950 text-slate-100 p-6">
          <h1 className="font-display text-2xl font-bold tracking-tight text-white">Ruta Abierta 3D</h1>
          <p className="mt-2 text-sm text-slate-400">Cargando valle abierto y vehículos desde Three.js CDN...</p>
        </div>
      )}

      {/* WebGL Error fallback */}
      {webglError && (
        <div className="absolute inset-0 z-40 flex flex-col items-center justify-center bg-slate-950 text-slate-100 p-6 text-center">
          <h1 className="font-display text-2xl font-bold text-rose-400">Error de gráficos 3D</h1>
          <p className="mt-2 max-w-md text-sm text-slate-300">{webglError}</p>
        </div>
      )}

      {hud && (
        <>
          <TopHud
            hud={hud}
            onTogglePerspective={() => engineRef.current?.togglePerspective()}
            onCycleControls={() => engineRef.current?.cycleControlMode()}
            onTogglePointerLock={() => engineRef.current?.togglePointerLock()}
            onToggleMute={() => engineRef.current?.toggleMute()}
            onOpenPause={() => {
              engineRef.current?.setPaused(true);
              setModalMode('pause');
            }}
            onOpenMap={() => {
              engineRef.current?.setPaused(true);
              setModalMode('map');
            }}
          />

          {/* Toast notifications */}
          <div className="pointer-events-none fixed left-1/2 top-24 z-30 flex -translate-x-1/2 flex-col items-center gap-2 w-full max-w-sm px-4">
            {toasts.map((t) => {
              const borderTone =
                t.tone === 'emerald'
                  ? 'border-emerald-400/50 text-emerald-200'
                  : t.tone === 'amber'
                    ? 'border-amber-400/50 text-amber-200'
                    : 'border-sky-400/50 text-sky-200';
              return (
                <div
                  key={t.id}
                  className={`w-full rounded-xl border bg-slate-950/92 px-4 py-2.5 shadow-xl ${borderTone}`}
                >
                  <p className="text-xs font-bold">{t.title}</p>
                  <p className="mt-0.5 text-[11px] text-slate-300">{t.detail}</p>
                </div>
              );
            })}
          </div>

          {/* Desktop contextual prompt & vehicle bar (when touch controls are hidden) */}
          {!hud.effectiveTouch && !activeZone && !modalMode && (
            <div className="pointer-events-none fixed bottom-5 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center gap-2 px-4">
              {hud.nearbyPrompt && (
                <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-amber-400/50 bg-slate-950/90 px-4 py-2.5 shadow-xl">
                  <button
                    type="button"
                    onClick={() => engineRef.current?.triggerPrimaryInteract()}
                    className="flex items-center gap-2 text-xs font-bold text-amber-300 hover:text-amber-200"
                  >
                    <Hand className="h-4 w-4" />
                    <span>{hud.nearbyPrompt.actionText}</span>
                  </button>
                  {hud.nearbyPrompt.kind === 'zone' && hud.activeVehicle && (
                    <button
                      type="button"
                      onClick={() => engineRef.current?.openNearbyZoneDirectly()}
                      className="ml-2 rounded-lg bg-cyan-500 px-2.5 py-1 text-xs font-bold text-slate-950 hover:bg-cyan-400"
                    >
                      Abrir {hud.nearbyPrompt.label}
                    </button>
                  )}
                </div>
              )}

              {hud.activeVehicle && !hud.nearbyPrompt && (
                <button
                  type="button"
                  onClick={() => engineRef.current?.dismountVehicle()}
                  className="pointer-events-auto flex items-center gap-2 rounded-xl border border-white/15 bg-slate-950/88 px-3.5 py-2 text-xs font-semibold text-slate-100 hover:bg-slate-800 shadow-lg"
                >
                  <DoorOpen className="h-4 w-4 text-amber-400" />
                  <span>Bajar del vehículo (E)</span>
                </button>
              )}

              <div className="rounded-lg bg-slate-950/70 px-3 py-1 text-[11px] text-slate-300">
                {hud.activeVehicle
                  ? 'WASD / Flechas: Conducir · Espacio: Freno de mano · Arrastra ratón: Mirar · V: Vista 1ª/3ª'
                  : 'WASD: Caminar · Shift: Correr · Arrastra ratón / Q / Flechas: Cámara · V: Vista 1ª/3ª · M: Mapa'}
              </div>
            </div>
          )}

          {/* Touch Controls overlay */}
          {hud.effectiveTouch && !activeZone && !modalMode && (
            <TouchControls
              hud={hud}
              onMoveStick={(x, y) => engineRef.current?.setTouchMove(x, y)}
              onLookDelta={(dx, dy) => engineRef.current?.applyLookDelta(dx, dy)}
              onSprint={(active) => engineRef.current?.setTouchSprint(active)}
              onJump={() => engineRef.current?.triggerJump()}
              onDriveInput={(p) => engineRef.current?.setTouchDrive(p)}
              onInteract={() => engineRef.current?.triggerPrimaryInteract()}
              onOpenZone={() => engineRef.current?.openNearbyZoneDirectly()}
            />
          )}

          {/* Interactive Zone Panel */}
          {activeZone && (
            <ZoneModal
              zone={activeZone}
              hud={hud}
              onClose={closeZone}
              onRest={() => engineRef.current?.restAtBase()}
              onAcceptContract={(c) => engineRef.current?.acceptContract(c)}
              onCancelContract={() => engineRef.current?.cancelContract()}
              onRefuel={(id) => engineRef.current?.refuelVehicle(id)}
              onBuySnack={() => engineRef.current?.buySnack()}
            />
          )}

          {/* Pause / Map Panel */}
          {modalMode && (
            <PauseMapModal
              mode={modalMode}
              hud={hud}
              onClose={closeModal}
              onNewGame={() => engineRef.current?.resetNewGame()}
            />
          )}
        </>
      )}
    </div>
  );
}
