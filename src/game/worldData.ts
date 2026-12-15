import type { Contract, ViewpointDef, ZoneDef } from './types';

export const WORLD_RADIUS = 162;

export interface RoadSegment {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
  width: number;
  kind: 'asphalt' | 'gravel';
}

export const ZONES: ZoneDef[] = [
  {
    id: 'base',
    name: 'Refugio del Valle',
    shortLabel: 'Refugio',
    kind: 'base',
    x: 0,
    z: 0,
    radius: 7.5,
    description: 'Descansa para recuperar 100% de energía y guarda tu progreso.',
  },
  {
    id: 'cargo',
    name: 'Centro de Carga',
    shortLabel: 'Carga',
    kind: 'cargo',
    x: 42,
    z: -16,
    radius: 8,
    description: 'Recoge encargos de suministros hacia los puestos del valle.',
  },
  {
    id: 'gas',
    name: 'Estación Ruta Sur',
    shortLabel: 'Gasolinera',
    kind: 'gas',
    x: -42,
    z: 20,
    radius: 8,
    description: 'Recarga combustible para la moto o la volqueta usando tu dinero.',
  },
  {
    id: 'puesto_norte',
    name: 'Puesto Forestal Norte',
    shortLabel: 'Puesto Norte',
    kind: 'delivery',
    x: 10,
    z: -108,
    radius: 8.5,
    description: 'Base de guardabosques en el límite norte del valle.',
  },
  {
    id: 'muelle_este',
    name: 'Muelle del Lago Este',
    shortLabel: 'Muelle Este',
    kind: 'delivery',
    x: 108,
    z: 22,
    radius: 8.5,
    description: 'Embarcadero comercial junto a la laguna cristalina.',
  },
  {
    id: 'observatorio_oeste',
    name: 'Observatorio Sierra Oeste',
    shortLabel: 'Observatorio',
    kind: 'delivery',
    x: -108,
    z: -58,
    radius: 8.5,
    description: 'Estación meteorológica y antena de comunicaciones.',
  },
  {
    id: 'granja_sur',
    name: 'Granja Valle Sur',
    shortLabel: 'Granja Sur',
    kind: 'delivery',
    x: -26,
    z: 108,
    radius: 8.5,
    description: 'Cooperativa agrícola abastecida por la ruta principal.',
  },
];

export const VIEWPOINTS: ViewpointDef[] = [
  {
    id: 'mirador_lago',
    name: 'Cala del Embarcadero',
    x: 68,
    z: 46,
    reward: 95,
    description: 'Un rincón tranquilo junto al agua del lago oriental.',
  },
  {
    id: 'mirador_arco',
    name: 'Arco de Piedra Antiguo',
    x: 78,
    z: 102,
    reward: 130,
    description: 'Formación rocosa natural sobre la pradera sur.',
  },
  {
    id: 'mirador_cumbre',
    name: 'Cumbre del Pinabeto',
    x: -66,
    z: -116,
    reward: 150,
    description: 'Colina panorámica rodeada de pinos alpinos.',
  },
  {
    id: 'mirador_faro',
    name: 'Faro del Acantilado',
    x: 124,
    z: -70,
    reward: 175,
    description: 'Torre vigía orientada hacia las montañas del este.',
  },
  {
    id: 'mirador_canon',
    name: 'Mirador del Cañón',
    x: -118,
    z: 68,
    reward: 145,
    description: 'Desfiladero rocoso en el extremo suroeste.',
  },
];

export const ROAD_SEGMENTS: RoadSegment[] = [
  // Core hub spokes
  { x1: 0, z1: 0, x2: 42, z2: -16, width: 6.4, kind: 'asphalt' },
  { x1: 0, z1: 0, x2: -42, z2: 20, width: 6.4, kind: 'asphalt' },
  { x1: 0, z1: 0, x2: 10, z2: -108, width: 6.2, kind: 'asphalt' },
  // Outer connections
  { x1: 42, z1: -16, x2: 108, z2: 22, width: 6.2, kind: 'asphalt' },
  { x1: -42, z1: 20, x2: -26, z2: 108, width: 6.2, kind: 'asphalt' },
  { x1: -42, z1: 20, x2: -108, z2: -58, width: 6.0, kind: 'asphalt' },
  // Scenic perimeter loop roads
  { x1: 10, z1: -108, x2: -108, z2: -58, width: 5.2, kind: 'gravel' },
  { x1: 108, z1: 22, x2: -26, z2: 108, width: 5.4, kind: 'gravel' },
  { x1: 42, z1: -16, x2: 10, z2: -108, width: 5.2, kind: 'gravel' },
];

export function distanceToSegmentSq(
  px: number,
  pz: number,
  x1: number,
  z1: number,
  x2: number,
  z2: number,
): number {
  const dx = x2 - x1;
  const dz = z2 - z1;
  const lenSq = dx * dx + dz * dz;
  if (lenSq === 0) return (px - x1) * (px - x1) + (pz - z1) * (pz - z1);
  let t = ((px - x1) * dx + (pz - z1) * dz) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const cx = x1 + t * dx;
  const cz = z1 + t * dz;
  return (px - cx) * (px - cx) + (pz - cz) * (pz - cz);
}

export function minRoadDistance(x: number, z: number): { dist: number; seg: RoadSegment } {
  let bestDistSq = Infinity;
  let bestSeg = ROAD_SEGMENTS[0];
  for (let i = 0; i < ROAD_SEGMENTS.length; i++) {
    const seg = ROAD_SEGMENTS[i];
    const dSq = distanceToSegmentSq(x, z, seg.x1, seg.z1, seg.x2, seg.z2);
    if (dSq < bestDistSq) {
      bestDistSq = dSq;
      bestSeg = seg;
    }
  }
  return { dist: Math.sqrt(bestDistSq), seg: bestSeg };
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

// Lake basin around (76, 52)
export function isLakeAt(x: number, z: number): boolean {
  const lx = x - 86;
  const lz = z - 48;
  return lx * lx / (26 * 26) + lz * lz / (18 * 18) < 1;
}

export function groundHeightAt(x: number, z: number): number {
  // Base natural rolling hills
  const hill =
    Math.sin(x * 0.026) * Math.cos(z * 0.024) * 3.8 +
    Math.sin((x + z) * 0.015) * 2.2 +
    Math.cos(x * 0.055 - z * 0.04) * 0.85;

  // Flatten along roads
  const { dist: roadDist, seg } = minRoadDistance(x, z);
  let flatFactor = smoothstep(seg.width * 0.65, seg.width * 1.9, roadDist);

  // Flatten around zones (buildings & parking pads)
  for (let i = 0; i < ZONES.length; i++) {
    const zn = ZONES[i];
    const d = Math.hypot(x - zn.x, z - zn.z);
    const padFactor = smoothstep(zn.radius + 4, zn.radius + 14, d);
    flatFactor = Math.min(flatFactor, padFactor);
  }

  // Gentle plateau around viewpoints
  let vpBoost = 0;
  for (let i = 0; i < VIEWPOINTS.length; i++) {
    const vp = VIEWPOINTS[i];
    const d = Math.hypot(x - vp.x, z - vp.z);
    if (d < 16) {
      const plateau = 1 - smoothstep(5, 16, d);
      vpBoost = Math.max(vpBoost, plateau * 2.4);
      flatFactor *= smoothstep(4, 14, d);
    }
  }

  // Lake depression
  const lx = (x - 86) / 27;
  const lz = (z - 48) / 19;
  const lakeNorm = Math.sqrt(lx * lx + lz * lz);
  let lakeDip = 0;
  if (lakeNorm < 1.25) {
    lakeDip = (1 - smoothstep(0.65, 1.25, lakeNorm)) * -2.6;
    flatFactor *= smoothstep(0.8, 1.3, lakeNorm);
  }

  // Outer perimeter mountain rim beyond playable valley
  const r = Math.hypot(x, z);
  const rim = r > WORLD_RADIUS - 8 ? smoothstep(WORLD_RADIUS - 8, WORLD_RADIUS + 45, r) * 24 : 0;

  return hill * flatFactor + vpBoost + lakeDip + rim;
}

export function createContractOffers(playerX: number, playerZ: number): Contract[] {
  const cargoPool: Array<{ name: string; type: Contract['cargoType']; baseRate: number }> = [
    { name: 'Botiquín y Suministros Médicos', type: 'medical', baseRate: 1.55 },
    { name: 'Paneles Solares Portátiles', type: 'solar', baseRate: 1.7 },
    { name: 'Raciones y Agua Potable', type: 'food', baseRate: 1.4 },
    { name: 'Repuestos de Maquinaria', type: 'parts', baseRate: 1.8 },
  ];

  const deliveryZones = ZONES.filter((z) => z.kind === 'delivery');
  const cargoZone = ZONES.find((z) => z.id === 'cargo')!;

  return deliveryZones.slice(0, 3).map((dest, idx) => {
    const cargo = cargoPool[(idx + Math.floor(Math.abs(playerX + playerZ))) % cargoPool.length];
    const dist = Math.round(Math.hypot(dest.x - cargoZone.x, dest.z - cargoZone.z));
    const reward = Math.round((55 + dist * cargo.baseRate) / 5) * 5;
    return {
      id: `ct_${dest.id}_${Date.now()}_${idx}`,
      cargoName: cargo.name,
      destinationId: dest.id,
      destinationName: dest.name,
      destX: dest.x,
      destZ: dest.z,
      reward,
      truckBonusPct: 30,
      distanceMeters: dist,
      cargoType: cargo.type,
    };
  });
}
