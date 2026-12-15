import { useMemo, useState } from 'react';
import {
  BatteryCharging,
  CheckCircle2,
  Compass,
  Fuel,
  MapPin,
  Package,
  RotateCcw,
  Save,
  Truck,
  X,
} from 'lucide-react';
import type { Contract, HudSnapshot, VehicleId, ZoneDef } from '../game/types';
import { VIEWPOINTS, ZONES, createContractOffers } from '../game/worldData';

interface ZoneModalProps {
  zone: ZoneDef;
  hud: HudSnapshot;
  onClose: () => void;
  onRest: () => void;
  onAcceptContract: (c: Contract) => void;
  onCancelContract: () => void;
  onRefuel: (id: VehicleId) => void;
  onBuySnack: () => void;
}

export function ZoneModal({
  zone,
  hud,
  onClose,
  onRest,
  onAcceptContract,
  onCancelContract,
  onRefuel,
  onBuySnack,
}: ZoneModalProps) {
  const offers = useMemo(
    () => createContractOffers(hud.playerX, hud.playerZ),
    [hud.playerX, hud.playerZ],
  );

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/75 p-4">
      <div className="w-full max-w-lg rounded-2xl border border-white/15 bg-slate-900 p-5 text-slate-100 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-3.5">
          <div>
            <h2 className="font-display text-xl font-bold text-white">{zone.name}</h2>
            <p className="mt-1 text-xs text-slate-300">{zone.description}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-slate-800 text-slate-300 hover:text-white"
            aria-label="Cerrar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          {zone.kind === 'base' && (
            <>
              <div className="rounded-xl border border-white/10 bg-slate-950/60 p-4">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-slate-300">Energía actual</span>
                  <span className="font-display font-bold tabular-nums text-emerald-400">{hud.energy}%</span>
                </div>
                <p className="mt-2 text-xs text-slate-400">
                  Descansar en el refugio recupera toda tu energía sin costo y guarda tu progreso en este navegador.
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  onRest();
                  onClose();
                }}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-500 px-4 py-3 text-sm font-bold text-slate-950 hover:bg-emerald-400 transition"
              >
                <BatteryCharging className="h-4 w-4" />
                <span>Descansar (100% Energía) y Guardar</span>
              </button>
            </>
          )}

          {zone.kind === 'cargo' && (
            <>
              {hud.activeContract ? (
                <div className="rounded-xl border border-amber-400/35 bg-amber-950/30 p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-amber-300">Encargo en curso</span>
                    <span className="font-display text-sm font-bold text-amber-300">
                      +${hud.activeContract.reward}
                    </span>
                  </div>
                  <p className="mt-1 text-sm font-semibold text-white">{hud.activeContract.cargoName}</p>
                  <p className="mt-0.5 text-xs text-slate-300">
                    Destino: {hud.activeContract.destinationName} ({hud.activeContract.distanceMeters} m)
                  </p>
                  <button
                    type="button"
                    onClick={onCancelContract}
                    className="mt-3 rounded-lg border border-rose-400/40 bg-rose-950/50 px-3 py-1.5 text-xs font-semibold text-rose-200 hover:bg-rose-900/60"
                  >
                    Cancelar encargo actual
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between text-xs text-slate-300">
                    <span>Elige un encargo disponible:</span>
                    <span className="text-sky-300">Volqueta = +30% pago extra</span>
                  </div>
                  {offers.map((offer) => (
                    <div
                      key={offer.id}
                      className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-slate-950/60 p-3.5"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <Package className="h-4 w-4 shrink-0 text-amber-400" />
                          <span className="truncate text-sm font-semibold text-white">{offer.cargoName}</span>
                        </div>
                        <div className="mt-1 flex items-center gap-2 text-xs text-slate-400">
                          <span>{offer.destinationName}</span>
                          <span aria-hidden="true">·</span>
                          <span className="tabular-nums">{offer.distanceMeters} m</span>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onAcceptContract(offer);
                          onClose();
                        }}
                        className="shrink-0 rounded-xl bg-amber-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-amber-400 transition whitespace-nowrap"
                      >
                        Aceptar +${offer.reward}
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {zone.kind === 'gas' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-300">
                <span>Saldo disponible</span>
                <span className="font-display text-sm font-bold tabular-nums text-amber-400">
                  ${hud.money.toLocaleString('es-ES')}
                </span>
              </div>

              {(['moto', 'truck'] as VehicleId[]).map((vid) => {
                const fuel = vid === 'moto' ? hud.motoFuel : hud.truckFuel;
                const pricePerPct = vid === 'truck' ? 0.65 : 0.4;
                const estCost = Math.ceil(Math.max(0, 100 - fuel) * pricePerPct);
                return (
                  <div
                    key={vid}
                    className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-slate-950/60 p-3.5"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <Truck className="h-4 w-4 text-cyan-400" />
                        <span className="text-sm font-semibold text-white">
                          {vid === 'moto' ? 'Moto Trail' : 'Volqueta Cargo'}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-slate-400 tabular-nums">
                        Combustible actual: {fuel}%
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={fuel >= 99 || hud.money < 1}
                      onClick={() => onRefuel(vid)}
                      className="flex items-center gap-1.5 rounded-xl bg-cyan-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-cyan-400 disabled:opacity-40 transition whitespace-nowrap"
                    >
                      <Fuel className="h-3.5 w-3.5" />
                      <span>{fuel >= 99 ? 'Lleno' : `Llenar (~$${estCost})`}</span>
                    </button>
                  </div>
                );
              })}

              <div className="flex items-center justify-between gap-3 rounded-xl border border-white/10 bg-slate-950/60 p-3.5">
                <div>
                  <p className="text-sm font-semibold text-white">Bebida energética y ración</p>
                  <p className="text-xs text-slate-400">Recupera +35% de energía</p>
                </div>
                <button
                  type="button"
                  disabled={hud.energy >= 100 || hud.money < 15}
                  onClick={onBuySnack}
                  className="rounded-xl bg-emerald-500 px-3.5 py-2 text-xs font-bold text-slate-950 hover:bg-emerald-400 disabled:opacity-40 transition whitespace-nowrap"
                >
                  Comprar $15
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface PauseMapModalProps {
  mode: 'pause' | 'map';
  hud: HudSnapshot;
  onClose: () => void;
  onNewGame: () => void;
}

export function PauseMapModal({ mode, hud, onClose, onNewGame }: PauseMapModalProps) {
  const [confirmReset, setConfirmReset] = useState(false);

  const worldToPct = (x: number, z: number) => ({
    left: `${((x + 165) / 330) * 100}%`,
    top: `${((z + 165) / 330) * 100}%`,
  });

  const playerPos = worldToPct(hud.playerX, hud.playerZ);

  return (
    <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/80 p-4">
      <div className="w-full max-w-2xl rounded-2xl border border-white/15 bg-slate-900 p-5 text-slate-100 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <h2 className="font-display text-xl font-bold text-white">
            {mode === 'map' ? 'Mapa del Valle' : 'Pausa y Progreso'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 bg-slate-800 text-slate-300 hover:text-white"
            aria-label="Cerrar"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Interactive Schematic Map */}
        <div className="mt-4 grid gap-4 md:grid-cols-2">
          <div className="relative aspect-square w-full overflow-hidden rounded-xl border border-white/10 bg-slate-950">
            {/* Lake */}
            <div
              className="absolute rounded-full bg-sky-500/30 border border-sky-400/40"
              style={{ left: '68%', top: '58%', width: '16%', height: '11%', transform: 'translate(-50%, -50%)' }}
            />
            {/* Zones */}
            {ZONES.map((z) => {
              const p = worldToPct(z.x, z.z);
              const color =
                z.kind === 'base'
                  ? 'bg-emerald-400'
                  : z.kind === 'cargo'
                    ? 'bg-amber-400'
                    : z.kind === 'gas'
                      ? 'bg-cyan-400'
                      : hud.activeContract?.destinationId === z.id
                        ? 'bg-orange-400 ring-4 ring-orange-400/35'
                        : 'bg-orange-400/70';
              return (
                <div
                  key={z.id}
                  className="absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center"
                  style={p}
                >
                  <span className={`h-3 w-3 rounded-full ${color}`} />
                  <span className="mt-0.5 rounded bg-slate-950/85 px-1 text-[9px] font-medium text-slate-200 whitespace-nowrap">
                    {z.shortLabel}
                  </span>
                </div>
              );
            })}
            {/* Viewpoints */}
            {VIEWPOINTS.map((vp) => {
              const p = worldToPct(vp.x, vp.z);
              const found = hud.discoveredViewpoints.includes(vp.id);
              return (
                <div
                  key={vp.id}
                  className="absolute -translate-x-1/2 -translate-y-1/2"
                  style={p}
                  title={vp.name}
                >
                  <span
                    className={`block h-2.5 w-2.5 rotate-45 ${
                      found ? 'bg-emerald-400' : 'bg-sky-400'
                    }`}
                  />
                </div>
              );
            })}
            {/* Player Marker */}
            <div
              className="absolute -translate-x-1/2 -translate-y-1/2"
              style={playerPos}
            >
              <div className="h-4 w-4 rounded-full border-2 border-white bg-rose-500 shadow" />
            </div>
          </div>

          <div className="flex flex-col justify-between gap-3">
            <div>
              <h3 className="text-xs font-semibold text-slate-300">Miradores de Exploración</h3>
              <div className="mt-2 space-y-1.5">
                {VIEWPOINTS.map((vp) => {
                  const found = hud.discoveredViewpoints.includes(vp.id);
                  return (
                    <div
                      key={vp.id}
                      className="flex items-center justify-between rounded-lg border border-white/10 bg-slate-950/60 px-2.5 py-1.5 text-xs"
                    >
                      <span className="flex items-center gap-1.5 text-slate-200">
                        {found ? (
                          <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
                        ) : (
                          <MapPin className="h-3.5 w-3.5 text-sky-400 shrink-0" />
                        )}
                        <span className={found ? 'line-through text-slate-400' : ''}>{vp.name}</span>
                      </span>
                      <span className="font-display font-semibold tabular-nums text-amber-300">
                        +${vp.reward}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-white/10 bg-slate-950/60 p-3 text-xs text-slate-300 space-y-1">
              <p className="font-semibold text-white flex items-center gap-1.5">
                <Compass className="h-3.5 w-3.5 text-sky-400" />
                <span>Controles rápidos en PC</span>
              </p>
              <p>WASD / Flechas: Moverse o Conducir · Shift: Correr</p>
              <p>Arrastrar ratón / Q / E: Girar cámara · V: Vista 1ª / 3ª</p>
              <p>E: Subir, bajar o abrir estación · Espacio: Saltar / Freno de mano</p>
            </div>
          </div>
        </div>

        {/* Footer actions */}
        <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-4">
          <div className="flex items-center gap-2 text-xs text-slate-400">
            <Save className="h-3.5 w-3.5 text-emerald-400" />
            <span>Guardado automático activo · {hud.deliveriesCompleted} entregas completadas</span>
          </div>

          <div className="flex items-center gap-2">
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="flex items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-950/40 px-3.5 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-900/50 transition"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Nueva partida</span>
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setConfirmReset(false);
                    onNewGame();
                    onClose();
                  }}
                  className="rounded-xl bg-rose-600 px-3.5 py-2 text-xs font-bold text-white hover:bg-rose-500"
                >
                  Confirmar reinicio
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="rounded-xl border border-white/15 bg-slate-800 px-3 py-2 text-xs text-slate-200"
                >
                  Cancelar
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={onClose}
              className="rounded-xl bg-sky-500 px-4 py-2 text-xs font-bold text-slate-950 hover:bg-sky-400 transition"
            >
              Reanudar
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
