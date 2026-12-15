export type ControlMode = 'auto' | 'touch' | 'desktop';
export type CameraPerspective = 'third' | 'first';
export type VehicleId = 'moto' | 'truck';

export type ZoneKind = 'base' | 'cargo' | 'gas' | 'delivery';

export interface ZoneDef {
  id: string;
  name: string;
  shortLabel: string;
  kind: ZoneKind;
  x: number;
  z: number;
  radius: number;
  description: string;
}

export interface ViewpointDef {
  id: string;
  name: string;
  x: number;
  z: number;
  reward: number;
  description: string;
}

export interface Contract {
  id: string;
  cargoName: string;
  destinationId: string;
  destinationName: string;
  destX: number;
  destZ: number;
  reward: number;
  truckBonusPct: number;
  distanceMeters: number;
  cargoType: 'medical' | 'parts' | 'food' | 'solar';
}

export interface VehicleSaveState {
  x: number;
  z: number;
  yaw: number;
  fuel: number;
}

export interface SavedGameState {
  version: number;
  money: number;
  energy: number;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  activeVehicle: VehicleId | null;
  vehicles: Record<VehicleId, VehicleSaveState>;
  activeContract: Contract | null;
  discoveredViewpoints: string[];
  deliveriesCompleted: number;
  perspective: CameraPerspective;
  controlMode: ControlMode;
  muted: boolean;
}

export interface NearbyPrompt {
  kind: 'vehicle' | 'zone';
  id: string;
  label: string;
  actionText: string;
  subText?: string;
}

export interface ToastNotice {
  id: number;
  title: string;
  detail: string;
  tone: 'emerald' | 'amber' | 'sky';
}

export interface HudSnapshot {
  money: number;
  energy: number;
  activeVehicle: VehicleId | null;
  vehicleSpeedKmh: number;
  motoFuel: number;
  truckFuel: number;
  activeContract: Contract | null;
  discoveredViewpoints: string[];
  deliveriesCompleted: number;
  perspective: CameraPerspective;
  controlMode: ControlMode;
  effectiveTouch: boolean;
  isPointerLocked: boolean;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  cameraYaw: number;
  objectiveTitle: string;
  objectiveDistance: number | null;
  objectiveAngleRad: number | null;
  nearbyPrompt: NearbyPrompt | null;
  muted: boolean;
}
