import type * as THREETypes from 'three';
import type { ThreeModule } from './threeCdn';
import type { ProceduralTextures } from './proceduralAssets';
import {
  ROAD_SEGMENTS,
  VIEWPOINTS,
  ZONES,
  groundHeightAt,
  isLakeAt,
} from './worldData';

export interface ColliderCircle {
  x: number;
  z: number;
  radius: number;
}

export interface PlayerRig {
  group: THREETypes.Group;
  bodyGroup: THREETypes.Group;
  leftLeg: THREETypes.Mesh;
  rightLeg: THREETypes.Mesh;
  leftArm: THREETypes.Mesh;
  rightArm: THREETypes.Mesh;
}

export interface MotoRig {
  group: THREETypes.Group;
  leanGroup: THREETypes.Group;
  frontFork: THREETypes.Group;
  frontWheel: THREETypes.Mesh;
  rearWheel: THREETypes.Mesh;
  cargoBox: THREETypes.Mesh;
}

export interface TruckRig {
  group: THREETypes.Group;
  chassisGroup: THREETypes.Group;
  frontWheels: THREETypes.Group[];
  rearWheels: THREETypes.Mesh[];
  cargoCrateGroup: THREETypes.Group;
}

export interface BeaconVisual {
  id: string;
  beam: THREETypes.Mesh;
  diamond: THREETypes.Mesh;
  ring: THREETypes.Mesh;
}

export function createPlayerRig(THREE: ThreeModule, textures: ProceduralTextures): PlayerRig {
  const group = new THREE.Group();
  const bodyGroup = new THREE.Group();
  group.add(bodyGroup);

  const jacketMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.72, metalness: 0.05 });
  const pantsMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.85, metalness: 0.05 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xf1c27d, roughness: 0.65, metalness: 0.0 });
  const packMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.6, metalness: 0.12 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55, metalness: 0.05 });

  // Contact shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.3, 1.3),
    new THREE.MeshBasicMaterial({ map: textures.contactShadow, transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  group.add(shadow);

  // Legs (pivot at hip y = 0.8)
  const legGeo = new THREE.BoxGeometry(0.22, 0.76, 0.24);
  legGeo.translate(0, -0.38, 0);
  const leftLeg = new THREE.Mesh(legGeo, pantsMat);
  leftLeg.position.set(-0.15, 0.8, 0);
  leftLeg.castShadow = true;
  const rightLeg = new THREE.Mesh(legGeo, pantsMat);
  rightLeg.position.set(0.15, 0.8, 0);
  rightLeg.castShadow = true;
  bodyGroup.add(leftLeg, rightLeg);

  // Torso jacket
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.68, 0.34), jacketMat);
  torso.position.y = 1.14;
  torso.castShadow = true;
  bodyGroup.add(torso);

  // Backpack
  const pack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.52, 0.22), packMat);
  pack.position.set(0, 1.16, 0.26);
  pack.castShadow = true;
  bodyGroup.add(pack);

  // Arms
  const armGeo = new THREE.BoxGeometry(0.18, 0.6, 0.18);
  armGeo.translate(0, -0.25, 0);
  const leftArm = new THREE.Mesh(armGeo, jacketMat);
  leftArm.position.set(-0.39, 1.42, 0);
  leftArm.castShadow = true;
  const rightArm = new THREE.Mesh(armGeo, jacketMat);
  rightArm.position.set(0.39, 1.42, 0);
  rightArm.castShadow = true;
  bodyGroup.add(leftArm, rightArm);

  // Head + explorer cap
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.36, 0.36), skinMat);
  head.position.y = 1.68;
  head.castShadow = true;
  bodyGroup.add(head);

  const capCrown = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.14, 0.4), capMat);
  capCrown.position.y = 1.88;
  const capBrim = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.05, 0.22), packMat);
  capBrim.position.set(0, 1.82, -0.24);
  bodyGroup.add(capCrown, capBrim);

  return { group, bodyGroup, leftLeg, rightLeg, leftArm, rightArm };
}

export function createMotoRig(THREE: ThreeModule, textures: ProceduralTextures): MotoRig {
  const group = new THREE.Group();
  const leanGroup = new THREE.Group();
  group.add(leanGroup);

  const tireMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.9, metalness: 0.05 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.25, metalness: 0.85 });
  const bodyMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.32, metalness: 0.45 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.7 });
  const seatMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.85, metalness: 0.05 });
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 0.8, roughness: 0.2 });

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(1.9, 3.2),
    new THREE.MeshBasicMaterial({ map: textures.contactShadow, transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  group.add(shadow);

  const makeWheel = () => {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.22, 18), tireMat);
    w.rotation.z = Math.PI / 2;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.24, 12), rimMat);
    w.add(hub);
    w.castShadow = true;
    return w;
  };

  const rearWheel = makeWheel();
  rearWheel.position.set(0, 0.42, 0.92);
  leanGroup.add(rearWheel);

  // Front fork + wheel
  const frontFork = new THREE.Group();
  frontFork.position.set(0, 0.42, -0.92);
  leanGroup.add(frontFork);

  const frontWheel = makeWheel();
  frontFork.add(frontWheel);

  const forkLeft = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.95, 8), rimMat);
  forkLeft.position.set(-0.15, 0.44, 0.14);
  forkLeft.rotation.x = 0.28;
  const forkRight = forkLeft.clone();
  forkRight.position.x = 0.15;
  frontFork.add(forkLeft, forkRight);

  const handleBar = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.86, 8), frameMat);
  handleBar.rotation.z = Math.PI / 2;
  handleBar.position.set(0, 0.88, 0.26);
  frontFork.add(handleBar);

  const headlight = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.18, 0.14), lampMat);
  headlight.position.set(0, 0.72, 0.06);
  frontFork.add(headlight);

  const windshield = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.26, 0.04),
    new THREE.MeshStandardMaterial({ color: 0x7dd3fc, transparent: true, opacity: 0.45, roughness: 0.1 }),
  );
  windshield.position.set(0, 0.96, 0.12);
  windshield.rotation.x = -0.45;
  frontFork.add(windshield);

  // Chassis & tank
  const engine = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.72), frameMat);
  engine.position.set(0, 0.56, 0.08);
  engine.castShadow = true;
  leanGroup.add(engine);

  const tank = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.32, 0.68), bodyMat);
  tank.position.set(0, 0.92, -0.25);
  tank.castShadow = true;
  leanGroup.add(tank);

  const seat = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.18, 0.78), seatMat);
  seat.position.set(0, 0.88, 0.42);
  seat.castShadow = true;
  leanGroup.add(seat);

  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.95, 8), rimMat);
  exhaust.rotation.x = Math.PI / 2 - 0.1;
  exhaust.position.set(0.26, 0.44, 0.58);
  leanGroup.add(exhaust);

  // Rear cargo box (visible when active contract)
  const cargoBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.36, 0.48),
    new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.78, metalness: 0.05 }),
  );
  cargoBox.position.set(0, 1.05, 0.96);
  cargoBox.castShadow = true;
  cargoBox.visible = false;
  leanGroup.add(cargoBox);

  return { group, leanGroup, frontFork, frontWheel, rearWheel, cargoBox };
}

export function createTruckRig(THREE: ThreeModule, textures: ProceduralTextures): TruckRig {
  const group = new THREE.Group();
  const chassisGroup = new THREE.Group();
  group.add(chassisGroup);

  const tireMat = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.92, metalness: 0.04 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.28, metalness: 0.8 });
  const cabMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.35, metalness: 0.4 });
  const bedMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.55, metalness: 0.3 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6, metalness: 0.65 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.55, roughness: 0.1, metalness: 0.2 });
  const lampMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfde047, emissiveIntensity: 0.85, roughness: 0.2 });

  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(3.8, 6.8),
    new THREE.MeshBasicMaterial({ map: textures.contactShadow, transparent: true, depthWrite: false }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  group.add(shadow);

  const makeWheelMesh = () => {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.58, 0.58, 0.42, 20), tireMat);
    w.rotation.z = Math.PI / 2;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.44, 12), rimMat);
    w.add(hub);
    w.castShadow = true;
    return w;
  };

  const frontWheels: THREETypes.Group[] = [];
  const rearWheels: THREETypes.Mesh[] = [];

  const frontPositions: Array<[number, number]> = [
    [-1.25, -1.75],
    [1.25, -1.75],
  ];
  for (const [wx, wz] of frontPositions) {
    const pivot = new THREE.Group();
    pivot.position.set(wx, 0.58, wz);
    const wMesh = makeWheelMesh();
    pivot.add(wMesh);
    group.add(pivot);
    frontWheels.push(pivot);
  }

  const rearPositions: Array<[number, number]> = [
    [-1.25, 1.55],
    [1.25, 1.55],
  ];
  for (const [wx, wz] of rearPositions) {
    const wMesh = makeWheelMesh();
    wMesh.position.set(wx, 0.58, wz);
    group.add(wMesh);
    rearWheels.push(wMesh);
  }

  // Chassis rails & bumpers
  const frame = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.36, 5.5), frameMat);
  frame.position.set(0, 0.72, 0);
  frame.castShadow = true;
  chassisGroup.add(frame);

  const bumper = new THREE.Mesh(new THREE.BoxGeometry(2.48, 0.34, 0.34), rimMat);
  bumper.position.set(0, 0.66, -2.75);
  chassisGroup.add(bumper);

  // Cab
  const hood = new THREE.Mesh(new THREE.BoxGeometry(2.28, 0.92, 1.25), cabMat);
  hood.position.set(0, 1.32, -2.02);
  hood.castShadow = true;
  chassisGroup.add(hood);

  const cabBody = new THREE.Mesh(new THREE.BoxGeometry(2.34, 1.65, 1.55), cabMat);
  cabBody.position.set(0, 1.72, -0.78);
  cabBody.castShadow = true;
  chassisGroup.add(cabBody);

  // Windshield (kept slightly inset so 1st person view looks clean through it)
  const windshield = new THREE.Mesh(new THREE.BoxGeometry(2.04, 0.68, 0.08), glassMat);
  windshield.position.set(0, 2.08, -1.55);
  chassisGroup.add(windshield);

  // Headlights
  const hlLeft = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.1), lampMat);
  hlLeft.position.set(-0.84, 1.05, -2.66);
  const hlRight = hlLeft.clone();
  hlRight.position.x = 0.84;
  chassisGroup.add(hlLeft, hlRight);

  // Exhaust stack
  const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.9, 10), rimMat);
  stack.position.set(1.18, 1.95, 0.05);
  chassisGroup.add(stack);

  // Dump bed (open top)
  const bedFloor = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.22, 2.75), bedMat);
  bedFloor.position.set(0, 1.02, 1.45);
  bedFloor.castShadow = true;
  chassisGroup.add(bedFloor);

  const wallLeft = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.95, 2.75), bedMat);
  wallLeft.position.set(-1.12, 1.54, 1.45);
  wallLeft.castShadow = true;
  const wallRight = wallLeft.clone();
  wallRight.position.x = 1.12;
  const wallBack = new THREE.Mesh(new THREE.BoxGeometry(2.42, 0.95, 0.18), bedMat);
  wallBack.position.set(0, 1.54, 2.74);
  const wallFront = wallBack.clone();
  wallFront.position.z = 0.16;
  chassisGroup.add(wallLeft, wallRight, wallBack, wallFront);

  // Cargo crates inside dump bed (toggled when contract active)
  const cargoCrateGroup = new THREE.Group();
  cargoCrateGroup.position.set(0, 1.14, 1.45);
  const crateMat1 = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.82 });
  const crateMat2 = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.65 });
  const c1 = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.85, 1.05), crateMat1);
  c1.position.set(-0.48, 0.42, -0.35);
  c1.castShadow = true;
  const c2 = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.72, 0.95), crateMat2);
  c2.position.set(0.5, 0.36, 0.35);
  c2.castShadow = true;
  const c3 = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.68, 0.85), crateMat1);
  c3.position.set(-0.35, 0.34, 0.68);
  c3.castShadow = true;
  cargoCrateGroup.add(c1, c2, c3);
  cargoCrateGroup.visible = false;
  chassisGroup.add(cargoCrateGroup);

  return { group, chassisGroup, frontWheels, rearWheels, cargoCrateGroup };
}

export function buildWorldScene(
  THREE: ThreeModule,
  scene: THREETypes.Scene,
  textures: ProceduralTextures,
): {
  colliders: ColliderCircle[];
  beacons: BeaconVisual[];
  lakeMesh: THREETypes.Mesh;
} {
  const colliders: ColliderCircle[] = [];
  const beacons: BeaconVisual[] = [];

  // 1. Procedural Terrain Mesh with height & vertex colors
  const terrainSize = 420;
  const segs = 128;
  const terrainGeo = new THREE.PlaneGeometry(terrainSize, terrainSize, segs, segs);
  terrainGeo.rotateX(-Math.PI / 2);

  const pos = terrainGeo.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const colGrass = new THREE.Color(0x4d7c3f);
  const colLush = new THREE.Color(0x3f6b36);
  const colSand = new THREE.Color(0xc7b185);
  const colRock = new THREE.Color(0x64748b);
  const tmpCol = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const y = groundHeightAt(x, z);
    pos.setY(i, y);

    if (isLakeAt(x, z) || y < -0.25) {
      tmpCol.copy(colSand);
    } else if (y > 6.5) {
      tmpCol.copy(colRock);
    } else {
      const mix = (Math.sin(x * 0.08) * Math.cos(z * 0.08) + 1) * 0.5;
      tmpCol.copy(colGrass).lerp(colLush, mix);
    }
    colors[i * 3] = tmpCol.r;
    colors[i * 3 + 1] = tmpCol.g;
    colors[i * 3 + 2] = tmpCol.b;
  }

  terrainGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  terrainGeo.computeVertexNormals();

  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.94,
    metalness: 0.02,
  });
  const terrainMesh = new THREE.Mesh(terrainGeo, terrainMat);
  terrainMesh.receiveShadow = true;
  scene.add(terrainMesh);

  // 2. Lake surface
  const lakeMat = new THREE.MeshStandardMaterial({
    color: 0x0ea5e9,
    roughness: 0.12,
    metalness: 0.35,
    transparent: true,
    opacity: 0.84,
  });
  const lakeMesh = new THREE.Mesh(new THREE.CircleGeometry(28, 36), lakeMat);
  lakeMesh.rotation.x = -Math.PI / 2;
  lakeMesh.scale.set(1.0, 0.72, 1.0);
  lakeMesh.position.set(86, -0.45, 48);
  lakeMesh.receiveShadow = true;
  scene.add(lakeMesh);

  // 3. Roads (ribbons slightly elevated with polygonOffset to avoid Z-fighting)
  for (const seg of ROAD_SEGMENTS) {
    const dx = seg.x2 - seg.x1;
    const dz = seg.z2 - seg.z1;
    const length = Math.hypot(dx, dz);
    const angle = Math.atan2(dx, dz);

    const baseTex = seg.kind === 'asphalt' ? textures.asphalt : textures.gravel;
    const roadTex = baseTex.clone();
    roadTex.needsUpdate = true;
    roadTex.repeat.set(1, Math.max(1, Math.round(length / 7)));

    const roadMat = new THREE.MeshStandardMaterial({
      map: roadTex,
      roughness: seg.kind === 'asphalt' ? 0.82 : 0.95,
      metalness: 0.05,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });

    const roadGeo = new THREE.PlaneGeometry(seg.width, length + 2.5);
    roadGeo.rotateX(-Math.PI / 2);
    const roadMesh = new THREE.Mesh(roadGeo, roadMat);
    roadMesh.position.set((seg.x1 + seg.x2) / 2, 0.04, (seg.z1 + seg.z2) / 2);
    roadMesh.rotation.y = angle;
    roadMesh.receiveShadow = true;
    scene.add(roadMesh);
  }

  // 4. Zone Buildings & Pads
  const concreteMat = new THREE.MeshStandardMaterial({
    color: 0x475569,
    roughness: 0.88,
    metalness: 0.06,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  });

  for (const zone of ZONES) {
    const zy = groundHeightAt(zone.x, zone.z);
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(zone.radius, zone.radius + 0.6, 0.14, 28), concreteMat);
    pad.position.set(zone.x, zy + 0.05, zone.z);
    pad.receiveShadow = true;
    scene.add(pad);

    // Zone boundary glowing ring on ground
    const ringColor =
      zone.kind === 'base'
        ? 0x10b981
        : zone.kind === 'cargo'
          ? 0xf59e0b
          : zone.kind === 'gas'
            ? 0x06b6d4
            : 0xf97316;
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(zone.radius - 0.5, zone.radius - 0.15, 36),
      new THREE.MeshBasicMaterial({ color: ringColor, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(zone.x, zy + 0.14, zone.z);
    scene.add(ring);

    if (zone.kind === 'base') {
      // Refugio cabin at offset (-4, -6) inside/beside pad
      const bx = zone.x - 4.2;
      const bz = zone.z - 5.5;
      const cabin = new THREE.Group();
      cabin.position.set(bx, zy, bz);

      const timberMat = new THREE.MeshStandardMaterial({ map: textures.wood, roughness: 0.84, metalness: 0.04 });
      const roofMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.5, metalness: 0.25 });
      const solarMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.18, metalness: 0.75 });
      const winMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xf59e0b, emissiveIntensity: 0.6, roughness: 0.3 });

      const baseDeck = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.3, 5.2), new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.85 }));
      baseDeck.position.y = 0.15;
      baseDeck.receiveShadow = true;
      cabin.add(baseDeck);

      const walls = new THREE.Mesh(new THREE.BoxGeometry(5.6, 2.8, 4.2), timberMat);
      walls.position.set(0, 1.7, -0.2);
      walls.castShadow = true;
      walls.receiveShadow = true;
      cabin.add(walls);

      const roof = new THREE.Mesh(new THREE.ConeGeometry(4.4, 1.8, 4), roofMat);
      roof.position.set(0, 4.0, -0.2);
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      cabin.add(roof);

      const solarPanel = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.08, 1.4), solarMat);
      solarPanel.position.set(0, 3.85, 0.85);
      solarPanel.rotation.x = 0.45;
      cabin.add(solarPanel);

      const door = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.95, 0.12), new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.75 }));
      door.position.set(-1.1, 1.28, 1.92);
      const windowMesh = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.9, 0.12), winMat);
      windowMesh.position.set(1.2, 1.85, 1.92);
      cabin.add(door, windowMesh);

      const sign = new THREE.Mesh(new THREE.BoxGeometry(3.4, 1.05, 0.14), new THREE.MeshStandardMaterial({ map: textures.signBase, roughness: 0.45 }));
      sign.position.set(0, 2.8, 2.05);
      cabin.add(sign);

      scene.add(cabin);
      colliders.push({ x: bx, z: bz, radius: 3.6 });
    } else if (zone.kind === 'cargo') {
      const cx = zone.x + 5.5;
      const cz = zone.z - 5.5;
      const depot = new THREE.Group();
      depot.position.set(cx, zy, cz);

      const wallMat = new THREE.MeshStandardMaterial({ map: textures.metalCorrugated, roughness: 0.55, metalness: 0.55 });
      const orangeMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.45, metalness: 0.35 });
      const steelMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.75 });

      const hall = new THREE.Mesh(new THREE.BoxGeometry(7.2, 3.8, 5.4), wallMat);
      hall.position.y = 1.9;
      hall.castShadow = true;
      hall.receiveShadow = true;
      depot.add(hall);

      const roofTrim = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.35, 5.8), orangeMat);
      roofTrim.position.y = 3.95;
      depot.add(roofTrim);

      // Shipping container next to depot
      const container = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.4, 5.2), new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.52, metalness: 0.45 }));
      container.position.set(-5.6, 1.2, 0.4);
      container.castShadow = true;
      depot.add(container);

      const gantry = new THREE.Mesh(new THREE.BoxGeometry(0.4, 4.6, 0.4), steelMat);
      gantry.position.set(-3.4, 2.3, 3.2);
      depot.add(gantry);

      const sign = new THREE.Mesh(new THREE.BoxGeometry(4.6, 1.3, 0.16), new THREE.MeshStandardMaterial({ map: textures.signCargo, roughness: 0.4 }));
      sign.position.set(0, 3.2, 2.78);
      depot.add(sign);

      scene.add(depot);
      colliders.push({ x: cx, z: cz, radius: 4.2 });
      colliders.push({ x: cx - 5.6, z: cz + 0.4, radius: 2.6 });
    } else if (zone.kind === 'gas') {
      const gx = zone.x - 4.8;
      const gz = zone.z - 5.2;
      const station = new THREE.Group();
      station.position.set(gx, zy, gz);

      const canopyMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.35, metalness: 0.65 });
      const cyanTrim = new THREE.MeshStandardMaterial({ color: 0x06b6d4, emissive: 0x0891b2, emissiveIntensity: 0.45, roughness: 0.25 });
      const pumpMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4, metalness: 0.25 });

      const roof = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.45, 5.0), canopyMat);
      roof.position.y = 3.8;
      roof.castShadow = true;
      station.add(roof);

      const trim = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.18, 5.1), cyanTrim);
      trim.position.y = 3.55;
      station.add(trim);

      for (const px of [-2.8, 2.8]) {
        const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 3.6, 10), canopyMat);
        pillar.position.set(px, 1.8, 0);
        pillar.castShadow = true;
        station.add(pillar);
      }

      for (const fx of [-1.2, 1.2]) {
        const pump = new THREE.Mesh(new THREE.BoxGeometry(0.8, 1.65, 0.65), pumpMat);
        pump.position.set(fx, 0.85, 0);
        pump.castShadow = true;
        const nozzle = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.45, 0.2), cyanTrim);
        nozzle.position.set(fx + 0.46, 1.0, 0);
        station.add(pump, nozzle);
      }

      const sign = new THREE.Mesh(new THREE.BoxGeometry(4.4, 1.25, 0.16), new THREE.MeshStandardMaterial({ map: textures.signGas, roughness: 0.4 }));
      sign.position.set(0, 4.45, 2.55);
      station.add(sign);

      scene.add(station);
      colliders.push({ x: gx - 2.8, z: gz, radius: 0.8 });
      colliders.push({ x: gx + 2.8, z: gz, radius: 0.8 });
      colliders.push({ x: gx - 1.2, z: gz, radius: 0.9 });
      colliders.push({ x: gx + 1.2, z: gz, radius: 0.9 });
    } else if (zone.kind === 'delivery') {
      // Delivery outpost shelter & flagpole
      const ox = zone.x + 5.2;
      const oz = zone.z - 4.8;
      const outpost = new THREE.Group();
      outpost.position.set(ox, zy, oz);

      const cabin = new THREE.Mesh(
        new THREE.BoxGeometry(4.2, 2.6, 3.4),
        new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.68, metalness: 0.1 }),
      );
      cabin.position.y = 1.3;
      cabin.castShadow = true;
      const roof = new THREE.Mesh(
        new THREE.BoxGeometry(4.6, 0.35, 3.8),
        new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.5, metalness: 0.3 }),
      );
      roof.position.y = 2.75;
      const mast = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.1, 5.2, 8),
        new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.8 }),
      );
      mast.position.set(-2.5, 2.6, 1.4);
      const beaconOrb = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 12, 12),
        new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xf97316, emissiveIntensity: 0.8 }),
      );
      beaconOrb.position.set(-2.5, 5.3, 1.4);

      outpost.add(cabin, roof, mast, beaconOrb);
      scene.add(outpost);
      colliders.push({ x: ox, z: oz, radius: 2.8 });
    }
  }

  // 5. Exploration Viewpoints (with tall beacons & monuments)
  for (const vp of VIEWPOINTS) {
    const vy = groundHeightAt(vp.x, vp.z);
    const monument = new THREE.Group();
    monument.position.set(vp.x, vy, vp.z);

    const stoneMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.9, metalness: 0.05 });
    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(1.7, 2.1, 0.5, 8), stoneMat);
    plinth.position.y = 0.25;
    plinth.castShadow = true;
    plinth.receiveShadow = true;
    monument.add(plinth);

    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.65, 2.2, 6), stoneMat);
    pillar.position.y = 1.5;
    pillar.castShadow = true;
    monument.add(pillar);

    const diamond = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.65, 0),
      new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0x0ea5e9, emissiveIntensity: 0.75, roughness: 0.2, metalness: 0.4 }),
    );
    diamond.position.y = 3.45;
    monument.add(diamond);

    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.45, 36, 12, 1, true),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.2, side: THREE.DoubleSide, depthWrite: false }),
    );
    beam.position.y = 18;
    monument.add(beam);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(3.2, 3.6, 32),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, side: THREE.DoubleSide }),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    monument.add(ring);

    scene.add(monument);
    colliders.push({ x: vp.x, z: vp.z, radius: 1.4 });
    beacons.push({ id: vp.id, beam, diamond, ring });
  }

  // 6. Instanced Pine Trees & Boulders (avoiding roads, lake, and zone pads)
  const treePositions: Array<{ x: number; y: number; z: number; scale: number; tint: number }> = [];
  const rockPositions: Array<{ x: number; y: number; z: number; scale: number }> = [];

  // Deterministic PRNG for consistent layout
  let seed = 4219;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296;
    return seed / 4294967296;
  };

  const isClearOfRoadsAndZones = (x: number, z: number, minPad: number) => {
    if (isLakeAt(x, z)) return false;
    for (const seg of ROAD_SEGMENTS) {
      const dx = seg.x2 - seg.x1;
      const dz = seg.z2 - seg.z1;
      const l2 = dx * dx + dz * dz;
      const t = Math.max(0, Math.min(1, ((x - seg.x1) * dx + (z - seg.z1) * dz) / l2));
      const d = Math.hypot(x - (seg.x1 + t * dx), z - (seg.z1 + t * dz));
      if (d < seg.width + minPad) return false;
    }
    for (const zn of ZONES) {
      if (Math.hypot(x - zn.x, z - zn.z) < zn.radius + minPad + 3) return false;
    }
    for (const vp of VIEWPOINTS) {
      if (Math.hypot(x - vp.x, z - vp.z) < 7) return false;
    }
    return true;
  };

  for (let i = 0; i < 420 && treePositions.length < 185; i++) {
    const angle = rand() * Math.PI * 2;
    const dist = 16 + rand() * 145;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    if (!isClearOfRoadsAndZones(x, z, 3.2)) continue;
    const y = groundHeightAt(x, z);
    if (y < 0) continue;
    treePositions.push({ x, y, z, scale: 0.8 + rand() * 0.55, tint: rand() });
    colliders.push({ x, z, radius: 0.75 });
  }

  for (let i = 0; i < 200 && rockPositions.length < 75; i++) {
    const angle = rand() * Math.PI * 2;
    const dist = 18 + rand() * 144;
    const x = Math.cos(angle) * dist;
    const z = Math.sin(angle) * dist;
    if (!isClearOfRoadsAndZones(x, z, 2.8)) continue;
    const y = groundHeightAt(x, z);
    rockPositions.push({ x, y, z, scale: 0.7 + rand() * 1.1 });
    colliders.push({ x, z, radius: 1.0 });
  }

  // Tree trunks InstancedMesh
  const trunkGeo = new THREE.CylinderGeometry(0.24, 0.36, 2.2, 7);
  trunkGeo.translate(0, 1.1, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.92 });
  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treePositions.length);
  trunkInst.castShadow = true;

  // Tree foliage lower & upper tiers
  const crownGeo = new THREE.ConeGeometry(1.9, 4.4, 7);
  crownGeo.translate(0, 3.9, 0);
  const crownMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85 });
  const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, treePositions.length);
  crownInst.castShadow = true;

  const dummy = new THREE.Object3D();
  const cA = new THREE.Color(0x1f5f3b);
  const cB = new THREE.Color(0x2e7d32);
  const cMix = new THREE.Color();

  treePositions.forEach((tp, idx) => {
    dummy.position.set(tp.x, tp.y, tp.z);
    dummy.rotation.set(0, tp.tint * Math.PI * 2, 0);
    dummy.scale.setScalar(tp.scale);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(idx, dummy.matrix);
    crownInst.setMatrixAt(idx, dummy.matrix);
    cMix.copy(cA).lerp(cB, tp.tint);
    crownInst.setColorAt(idx, cMix);
  });
  trunkInst.instanceMatrix.needsUpdate = true;
  crownInst.instanceMatrix.needsUpdate = true;
  if (crownInst.instanceColor) crownInst.instanceColor.needsUpdate = true;
  trunkInst.computeBoundingSphere();
  crownInst.computeBoundingSphere();
  scene.add(trunkInst, crownInst);

  // Boulders InstancedMesh
  const rockGeo = new THREE.DodecahedronGeometry(1.1, 0);
  rockGeo.translate(0, 0.55, 0);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.92, metalness: 0.04 });
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockPositions.length);
  rockInst.castShadow = true;
  rockInst.receiveShadow = true;

  rockPositions.forEach((rp, idx) => {
    dummy.position.set(rp.x, rp.y, rp.z);
    dummy.rotation.set(idx * 0.4, idx * 1.1, 0);
    dummy.scale.set(rp.scale * 1.15, rp.scale * 0.78, rp.scale);
    dummy.updateMatrix();
    rockInst.setMatrixAt(idx, dummy.matrix);
  });
  rockInst.instanceMatrix.needsUpdate = true;
  rockInst.computeBoundingSphere();
  scene.add(rockInst);

  return { colliders, beacons, lakeMesh };
}
