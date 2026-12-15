import type { SavedGameState } from './types';

const STORAGE_KEY = 'ruta_abierta_3d_save_v1';

export function createInitialSaveState(): SavedGameState {
  return {
    version: 1,
    money: 120,
    energy: 100,
    playerX: 0,
    playerZ: 7.5,
    playerYaw: 0,
    activeVehicle: null,
    vehicles: {
      moto: { x: -6.5, z: 5.5, yaw: -0.45, fuel: 100 },
      truck: { x: 8.0, z: 6.0, yaw: 0.35, fuel: 100 },
    },
    activeContract: null,
    discoveredViewpoints: [],
    deliveriesCompleted: 0,
    perspective: 'third',
    controlMode: 'auto',
    muted: false,
  };
}

export function loadSavedState(): SavedGameState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialSaveState();
    const parsed = JSON.parse(raw) as Partial<SavedGameState>;
    const defaults = createInitialSaveState();

    if (typeof parsed !== 'object' || parsed === null) return defaults;

    return {
      version: 1,
      money: typeof parsed.money === 'number' && Number.isFinite(parsed.money) ? Math.max(0, parsed.money) : defaults.money,
      energy: typeof parsed.energy === 'number' && Number.isFinite(parsed.energy) ? Math.max(0, Math.min(100, parsed.energy)) : defaults.energy,
      playerX: typeof parsed.playerX === 'number' && Number.isFinite(parsed.playerX) ? parsed.playerX : defaults.playerX,
      playerZ: typeof parsed.playerZ === 'number' && Number.isFinite(parsed.playerZ) ? parsed.playerZ : defaults.playerZ,
      playerYaw: typeof parsed.playerYaw === 'number' && Number.isFinite(parsed.playerYaw) ? parsed.playerYaw : defaults.playerYaw,
      activeVehicle: parsed.activeVehicle === 'moto' || parsed.activeVehicle === 'truck' ? parsed.activeVehicle : null,
      vehicles: {
        moto: {
          x: parsed.vehicles?.moto?.x ?? defaults.vehicles.moto.x,
          z: parsed.vehicles?.moto?.z ?? defaults.vehicles.moto.z,
          yaw: parsed.vehicles?.moto?.yaw ?? defaults.vehicles.moto.yaw,
          fuel: typeof parsed.vehicles?.moto?.fuel === 'number' ? Math.max(0, Math.min(100, parsed.vehicles.moto.fuel)) : 100,
        },
        truck: {
          x: parsed.vehicles?.truck?.x ?? defaults.vehicles.truck.x,
          z: parsed.vehicles?.truck?.z ?? defaults.vehicles.truck.z,
          yaw: parsed.vehicles?.truck?.yaw ?? defaults.vehicles.truck.yaw,
          fuel: typeof parsed.vehicles?.truck?.fuel === 'number' ? Math.max(0, Math.min(100, parsed.vehicles.truck.fuel)) : 100,
        },
      },
      activeContract: parsed.activeContract ?? null,
      discoveredViewpoints: Array.isArray(parsed.discoveredViewpoints)
        ? parsed.discoveredViewpoints.filter((id): id is string => typeof id === 'string')
        : [],
      deliveriesCompleted: typeof parsed.deliveriesCompleted === 'number' ? Math.max(0, parsed.deliveriesCompleted) : 0,
      perspective: parsed.perspective === 'first' ? 'first' : 'third',
      controlMode:
        parsed.controlMode === 'touch' || parsed.controlMode === 'desktop' ? parsed.controlMode : 'auto',
      muted: Boolean(parsed.muted),
    };
  } catch {
    return createInitialSaveState();
  }
}

export function saveGameState(state: SavedGameState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function clearSavedState(): SavedGameState {
  const fresh = createInitialSaveState();
  saveGameState(fresh);
  return fresh;
}
