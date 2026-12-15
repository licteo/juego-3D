import type * as THREETypes from 'three';
import { GameAudio } from './audio';
import {
  type BeaconVisual,
  type ColliderCircle,
  type MotoRig,
  type PlayerRig,
  type TruckRig,
  buildWorldScene,
  createMotoRig,
  createPlayerRig,
  createTruckRig,
} from './models';
import { type ProceduralTextures, createProceduralTextures } from './proceduralAssets';
import { clearSavedState, loadSavedState, saveGameState } from './storage';
import { loadThreeFromCdn, type ThreeModule } from './threeCdn';
import type {
  CameraPerspective,
  Contract,
  ControlMode,
  HudSnapshot,
  NearbyPrompt,
  SavedGameState,
  ToastNotice,
  VehicleId,
  ZoneDef,
} from './types';
import {
  VIEWPOINTS,
  WORLD_RADIUS,
  ZONES,
  groundHeightAt,
  isLakeAt,
} from './worldData';

export interface EngineCallbacks {
  onHudUpdate: (snapshot: HudSnapshot) => void;
  onOpenZone: (zone: ZoneDef) => void;
  onToast: (toast: ToastNotice) => void;
  onWebglError: (message: string) => void;
}

interface VehicleRuntime {
  x: number;
  z: number;
  yaw: number;
  speed: number;
  steerAngle: number;
  leanAngle: number;
  fuel: number;
}

export class GameEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  private THREE!: ThreeModule;
  private renderer!: THREETypes.WebGLRenderer;
  private scene!: THREETypes.Scene;
  private camera!: THREETypes.PerspectiveCamera;
  private sunLight!: THREETypes.DirectionalLight;
  private clock!: THREETypes.Clock;
  private textures!: ProceduralTextures;
  private audio = new GameAudio();

  private playerRig!: PlayerRig;
  private motoRig!: MotoRig;
  private truckRig!: TruckRig;
  private colliders: ColliderCircle[] = [];
  private beacons: BeaconVisual[] = [];
  private lakeMesh!: THREETypes.Mesh;
  private deliveryBeaconGroup!: THREETypes.Group;
  private deliveryBeam!: THREETypes.Mesh;
  private deliveryRing!: THREETypes.Mesh;

  private isSoftwareGl = false;
  private disposed = false;
  private paused = false;
  private frameId = 0;
  private toastSeq = 1;
  private lastHudEmit = 0;
  private lastSaveAt = 0;
  private walkPhase = 0;

  // Game state
  private saveState: SavedGameState;
  private playerX = 0;
  private playerY = 0;
  private playerZ = 7.5;
  private playerVy = 0;
  private playerGrounded = true;
  private playerYaw = 0;
  private activeVehicle: VehicleId | null = null;
  private vehicles: Record<VehicleId, VehicleRuntime>;

  // Camera state
  private camYaw = 0;
  private camPitch = 0.24;
  private camPosCurrent!: THREETypes.Vector3;
  private camTargetCurrent!: THREETypes.Vector3;
  private camLookOffsetYaw = 0;

  // Input state
  private keys = new Set<string>();
  private isDraggingLook = false;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private activeDragPointerId: number | null = null;
  private isPointerLocked = false;
  private deviceHasTouch = false;

  // Touch inputs
  private touchMoveX = 0;
  private touchMoveY = 0;
  private touchSprint = false;
  private touchDrive = { throttle: false, brake: false, left: false, right: false };

  // Scratch vectors (zero GC in loop)
  private _v1!: THREETypes.Vector3;
  private _v2!: THREETypes.Vector3;
  private _v3!: THREETypes.Vector3;

  // Event listeners cleanup
  private cleanupListeners: Array<() => void> = [];

  constructor(container: HTMLElement, callbacks: EngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;
    this.saveState = loadSavedState();
    this.audio.setMuted(this.saveState.muted);

    this.playerX = this.saveState.playerX;
    this.playerZ = this.saveState.playerZ;
    this.playerYaw = this.saveState.playerYaw;
    this.activeVehicle = this.saveState.activeVehicle;
    this.vehicles = {
      moto: {
        x: this.saveState.vehicles.moto.x,
        z: this.saveState.vehicles.moto.z,
        yaw: this.saveState.vehicles.moto.yaw,
        speed: 0,
        steerAngle: 0,
        leanAngle: 0,
        fuel: this.saveState.vehicles.moto.fuel,
      },
      truck: {
        x: this.saveState.vehicles.truck.x,
        z: this.saveState.vehicles.truck.z,
        yaw: this.saveState.vehicles.truck.yaw,
        speed: 0,
        steerAngle: 0,
        leanAngle: 0,
        fuel: this.saveState.vehicles.truck.fuel,
      },
    };

    this.deviceHasTouch =
      window.matchMedia('(pointer: coarse)').matches ||
      'ontouchstart' in window ||
      navigator.maxTouchPoints > 0;
  }

  public async init(): Promise<void> {
    try {
      const { THREE, RoomEnvironment } = await loadThreeFromCdn();
      if (this.disposed) return;

      this.THREE = THREE;
      this.clock = new THREE.Clock();
      this._v1 = new THREE.Vector3();
      this._v2 = new THREE.Vector3();
      this._v3 = new THREE.Vector3();
      this.camPosCurrent = new THREE.Vector3(this.playerX, 6, this.playerZ + 8);
      this.camTargetCurrent = new THREE.Vector3(this.playerX, 1.5, this.playerZ);

      // Probe software WebGL once
      this.isSoftwareGl = (() => {
        const probe = document.createElement('canvas');
        const gl = probe.getContext('webgl2');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      })();

      const width = Math.max(1, this.container.clientWidth);
      const height = Math.max(1, this.container.clientHeight);

      this.renderer = new THREE.WebGLRenderer({
        antialias: !this.isSoftwareGl,
        powerPreference: 'high-performance',
      });
      this.renderer.outputColorSpace = THREE.SRGBColorSpace;
      this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
      this.renderer.toneMappingExposure = 1.08;
      this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
      this.renderer.setSize(width, height);
      this.renderer.shadowMap.enabled = !this.isSoftwareGl;
      this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      this.renderer.domElement.style.display = 'block';
      this.renderer.domElement.style.width = '100%';
      this.renderer.domElement.style.height = '100%';
      this.renderer.domElement.className = 'touch-none-canvas';

      this.container.innerHTML = '';
      this.container.appendChild(this.renderer.domElement);

      this.scene = new THREE.Scene();
      const skyColor = new THREE.Color(0x9bd0f5);
      this.scene.background = skyColor;
      this.scene.fog = new THREE.FogExp2(0x9bd0f5, 0.0044);

      this.camera = new THREE.PerspectiveCamera(62, width / height, 0.15, 420);

      // Studio PBR Environment
      const pmremGenerator = new THREE.PMREMGenerator(this.renderer);
      this.scene.environment = pmremGenerator.fromScene(new RoomEnvironment(), 0.04).texture;
      pmremGenerator.dispose();

      // Lighting: Warm Sun + Cool Sky/Ground Hemisphere + Subtle Rim
      const hemi = new THREE.HemisphereLight(0xdbeafe, 0x3f6212, 0.8);
      this.scene.add(hemi);

      this.sunLight = new THREE.DirectionalLight(0xfff5d6, 1.85);
      this.sunLight.position.set(45, 72, 35);
      this.sunLight.castShadow = !this.isSoftwareGl;
      this.sunLight.shadow.mapSize.set(1024, 1024);
      const d = 48;
      this.sunLight.shadow.camera.left = -d;
      this.sunLight.shadow.camera.right = d;
      this.sunLight.shadow.camera.top = d;
      this.sunLight.shadow.camera.bottom = -d;
      this.sunLight.shadow.camera.near = 5;
      this.sunLight.shadow.camera.far = 180;
      this.sunLight.shadow.bias = -0.0005;
      this.sunLight.shadow.normalBias = 0.025;
      this.scene.add(this.sunLight);
      this.scene.add(this.sunLight.target);

      const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
      this.textures = createProceduralTextures(THREE, maxAniso);

      const world = buildWorldScene(THREE, this.scene, this.textures);
      this.colliders = world.colliders;
      this.beacons = world.beacons;
      this.lakeMesh = world.lakeMesh;

      // Active delivery target beacon
      this.deliveryBeaconGroup = new THREE.Group();
      this.deliveryBeam = new THREE.Mesh(
        new THREE.CylinderGeometry(0.45, 0.8, 42, 12, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0xf59e0b,
          transparent: true,
          opacity: 0.28,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      this.deliveryBeam.position.y = 21;
      this.deliveryRing = new THREE.Mesh(
        new THREE.RingGeometry(4.5, 5.2, 32),
        new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide }),
      );
      this.deliveryRing.rotation.x = -Math.PI / 2;
      this.deliveryRing.position.y = 0.16;
      this.deliveryBeaconGroup.add(this.deliveryBeam, this.deliveryRing);
      this.deliveryBeaconGroup.visible = false;
      this.scene.add(this.deliveryBeaconGroup);

      // Actors
      this.playerRig = createPlayerRig(THREE, this.textures);
      this.motoRig = createMotoRig(THREE, this.textures);
      this.truckRig = createTruckRig(THREE, this.textures);
      this.scene.add(this.playerRig.group, this.motoRig.group, this.truckRig.group);

      this.playerY = groundHeightAt(this.playerX, this.playerZ);
      this.syncVisualEntities(0);

      if (!this.isSoftwareGl) {
        this.renderer.compile(this.scene, this.camera);
      }

      this.bindEvents();
      this.emitHud(true);
      this.startLoop();
    } catch (err) {
      this.callbacks.onWebglError(
        err instanceof Error ? err.message : 'No se pudo inicializar el motor 3D WebGL.',
      );
    }
  }

  private bindEvents(): void {
    const canvas = this.renderer.domElement;

    const onResize = () => {
      if (this.disposed) return;
      const w = Math.max(1, this.container.clientWidth);
      const h = Math.max(1, this.container.clientHeight);
      this.camera.aspect = w / h;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(w, h);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      this.audio.unlock();
      if (e.code === 'KeyV' && !e.repeat) {
        this.togglePerspective();
        return;
      }
      if (e.code === 'KeyE' && !e.repeat) {
        const prompt = this.computeNearbyPrompt();
        if (prompt) {
          this.triggerPrimaryInteract();
          return;
        }
      }
      if (e.code === 'KeyF' && !e.repeat) {
        this.triggerPrimaryInteract();
        return;
      }
      this.keys.add(e.code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      this.keys.delete(e.code);
    };

    const onPointerDown = (e: PointerEvent) => {
      this.audio.unlock();
      if (e.target !== canvas) return;
      this.isDraggingLook = true;
      this.activeDragPointerId = e.pointerId;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
    };

    const onPointerMove = (e: PointerEvent) => {
      if (this.isPointerLocked) {
        this.applyLookDelta(e.movementX * 0.0028, e.movementY * 0.0024);
        return;
      }
      if (!this.isDraggingLook || e.pointerId !== this.activeDragPointerId) return;
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.applyLookDelta(dx * 0.0052, dy * 0.0042);
    };

    const onPointerUp = (e: PointerEvent) => {
      if (e.pointerId === this.activeDragPointerId) {
        this.isDraggingLook = false;
        this.activeDragPointerId = null;
      }
    };

    const onPointerLockChange = () => {
      this.isPointerLocked = document.pointerLockElement === canvas;
      this.emitHud(true);
    };

    const onContextLost = (e: Event) => {
      e.preventDefault();
      this.paused = true;
    };

    const onContextRestored = () => {
      this.paused = false;
    };

    window.addEventListener('resize', onResize);
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    document.addEventListener('pointerlockchange', onPointerLockChange);
    canvas.addEventListener('webglcontextlost', onContextLost);
    canvas.addEventListener('webglcontextrestored', onContextRestored);

    this.cleanupListeners.push(() => {
      window.removeEventListener('resize', onResize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
      document.removeEventListener('pointerlockchange', onPointerLockChange);
      canvas.removeEventListener('webglcontextlost', onContextLost);
      canvas.removeEventListener('webglcontextrestored', onContextRestored);
    });
  }

  public applyLookDelta(dYaw: number, dPitch: number): void {
    if (this.activeVehicle) {
      this.camLookOffsetYaw = Math.max(-1.8, Math.min(1.8, this.camLookOffsetYaw - dYaw));
    } else {
      this.camYaw -= dYaw;
    }
    this.camPitch = Math.max(-0.48, Math.min(1.05, this.camPitch + dPitch));
  }

  public setTouchMove(x: number, y: number): void {
    this.touchMoveX = x;
    this.touchMoveY = y;
  }

  public setTouchSprint(active: boolean): void {
    this.touchSprint = active;
  }

  public setTouchDrive(partial: Partial<typeof this.touchDrive>): void {
    Object.assign(this.touchDrive, partial);
  }

  public triggerJump(): void {
    if (!this.activeVehicle && this.playerGrounded) {
      this.playerVy = 6.8;
      this.playerGrounded = false;
    }
  }

  public togglePointerLock(): void {
    const canvas = this.renderer?.domElement;
    if (!canvas) return;
    if (document.pointerLockElement === canvas) {
      document.exitPointerLock?.();
    } else {
      canvas.requestPointerLock?.();
    }
  }

  public exitPointerLockIfNeeded(): void {
    if (document.pointerLockElement) {
      document.exitPointerLock?.();
    }
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
    if (paused) {
      this.keys.clear();
      this.audio.updateEngineSound(false, 0, false);
      this.exitPointerLockIfNeeded();
    } else {
      this.clock.getDelta();
    }
  }

  public togglePerspective(): void {
    this.saveState.perspective = this.saveState.perspective === 'third' ? 'first' : 'third';
    this.audio.playChime('click');
    this.persistNow();
    this.emitHud(true);
  }

  public cycleControlMode(): void {
    const order: ControlMode[] = ['auto', 'touch', 'desktop'];
    const next = order[(order.indexOf(this.saveState.controlMode) + 1) % order.length];
    this.saveState.controlMode = next;
    this.audio.playChime('click');
    this.persistNow();
    this.emitHud(true);
  }

  public toggleMute(): void {
    this.saveState.muted = !this.saveState.muted;
    this.audio.setMuted(this.saveState.muted);
    if (!this.saveState.muted) {
      this.audio.unlock();
      this.audio.playChime('click');
    }
    this.persistNow();
    this.emitHud(true);
  }

  public triggerPrimaryInteract(): void {
    this.audio.unlock();
    if (this.activeVehicle) {
      // Check if we are in an interactive zone first? No: E exits vehicle or interacts with zone if stopped?
      // Prompt: "permite bajar en cualquier momento ('Bajar')" -> if in vehicle, check if inside non-delivery zone: let's provide a separate Zone button in HUD OR exit vehicle cleanly when pressing Bajar / E!
      // Actually, if inside a zone while driving, player can click the zone button OR press E to dismount and interact! Even better: if stopped inside a zone (speed < 2) and pressing Zone button, open zone; pressing E boards/exits vehicle!
      this.dismountVehicle();
      return;
    }

    const prompt = this.computeNearbyPrompt();
    if (!prompt) return;

    if (prompt.kind === 'vehicle') {
      this.boardVehicle(prompt.id as VehicleId);
    } else if (prompt.kind === 'zone') {
      const zone = ZONES.find((z) => z.id === prompt.id);
      if (zone) {
        this.exitPointerLockIfNeeded();
        this.callbacks.onOpenZone(zone);
      }
    }
  }

  public openNearbyZoneDirectly(): void {
    const zone = this.findNearestZoneInRange();
    if (zone && zone.kind !== 'delivery') {
      this.exitPointerLockIfNeeded();
      this.callbacks.onOpenZone(zone);
    }
  }

  private boardVehicle(id: VehicleId): void {
    this.activeVehicle = id;
    this.saveState.activeVehicle = id;
    this.camLookOffsetYaw = 0;
    this.audio.playChime('click');
    this.persistNow();
    this.emitHud(true);
  }

  public dismountVehicle(): void {
    if (!this.activeVehicle) return;
    const v = this.vehicles[this.activeVehicle];
    const sideOffset = this.activeVehicle === 'truck' ? 2.4 : 1.5;
    const exitX = v.x - Math.cos(v.yaw) * sideOffset;
    const exitZ = v.z + Math.sin(v.yaw) * sideOffset;
    this.playerX = exitX;
    this.playerZ = exitZ;
    this.playerY = groundHeightAt(exitX, exitZ);
    this.playerYaw = v.yaw;
    this.camYaw = v.yaw;
    v.speed = 0;
    this.activeVehicle = null;
    this.saveState.activeVehicle = null;
    this.audio.updateEngineSound(false, 0, false);
    this.audio.playChime('click');
    this.persistNow();
    this.emitHud(true);
  }

  public restAtBase(): void {
    this.saveState.energy = 100;
    this.audio.playChime('rest');
    this.persistNow();
    this.emitHud(true);
    this.pushToast('Energía restaurada', 'Descansaste en el Refugio. Energía al 100% y partida guardada.', 'emerald');
  }

  public buySnack(): boolean {
    if (this.saveState.money < 15 || this.saveState.energy >= 100) return false;
    this.saveState.money -= 15;
    this.saveState.energy = Math.min(100, this.saveState.energy + 35);
    this.audio.playChime('rest');
    this.persistNow();
    this.emitHud(true);
    this.pushToast('Suministro energético', '+35% de energía por $15.', 'emerald');
    return true;
  }

  public refuelVehicle(id: VehicleId): { ok: boolean; cost: number; liters: number } {
    const v = this.vehicles[id];
    const missing = Math.max(0, 100 - v.fuel);
    if (missing < 0.5) return { ok: false, cost: 0, liters: 0 };

    const pricePerPct = id === 'truck' ? 0.65 : 0.4;
    const fullCost = Math.ceil(missing * pricePerPct);
    if (this.saveState.money <= 0) return { ok: false, cost: 0, liters: 0 };

    if (this.saveState.money >= fullCost) {
      this.saveState.money -= fullCost;
      v.fuel = 100;
      this.audio.playChime('refuel');
      this.persistNow();
      this.emitHud(true);
      this.pushToast(
        'Combustible completo',
        `${id === 'moto' ? 'Moto Trail' : 'Volqueta Cargo'} recargada al 100% (-$${fullCost}).`,
        'sky',
      );
      return { ok: true, cost: fullCost, liters: Math.round(missing) };
    }

    const affordablePct = this.saveState.money / pricePerPct;
    const spent = Math.floor(this.saveState.money);
    if (spent < 1) return { ok: false, cost: 0, liters: 0 };
    this.saveState.money -= spent;
    v.fuel = Math.min(100, v.fuel + affordablePct);
    this.audio.playChime('refuel');
    this.persistNow();
    this.emitHud(true);
    this.pushToast('Recarga parcial', `Tanque recargado con $${spent}.`, 'sky');
    return { ok: true, cost: spent, liters: Math.round(affordablePct) };
  }

  public acceptContract(contract: Contract): void {
    this.saveState.activeContract = contract;
    this.audio.playChime('click');
    this.persistNow();
    this.emitHud(true);
    this.pushToast(
      'Encargo aceptado',
      `Lleva "${contract.cargoName}" a ${contract.destinationName}.`,
      'amber',
    );
  }

  public cancelContract(): void {
    this.saveState.activeContract = null;
    this.persistNow();
    this.emitHud(true);
  }

  public resetNewGame(): void {
    const fresh = clearSavedState();
    this.saveState = fresh;
    this.playerX = fresh.playerX;
    this.playerZ = fresh.playerZ;
    this.playerY = groundHeightAt(this.playerX, this.playerZ);
    this.playerYaw = fresh.playerYaw;
    this.activeVehicle = null;
    this.vehicles.moto = { ...fresh.vehicles.moto, speed: 0, steerAngle: 0, leanAngle: 0 };
    this.vehicles.truck = { ...fresh.vehicles.truck, speed: 0, steerAngle: 0, leanAngle: 0 };
    this.camYaw = 0;
    this.camPitch = 0.24;
    this.camLookOffsetYaw = 0;
    this.audio.playChime('click');
    this.emitHud(true);
    this.pushToast('Nueva partida iniciada', 'Todo el progreso anterior fue reiniciado.', 'sky');
  }

  private pushToast(title: string, detail: string, tone: ToastNotice['tone']): void {
    this.callbacks.onToast({ id: this.toastSeq++, title, detail, tone });
  }

  private startLoop(): void {
    const tick = () => {
      if (this.disposed) return;
      const rawDelta = this.clock.getDelta();
      const dt = Math.min(0.05, Math.max(0.001, rawDelta));

      if (!this.paused) {
        this.stepSimulation(dt);
      }

      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        this.afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.afterDraw(tick);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) return;
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private stepSimulation(dt: number): void {
    const THREE = this.THREE;
    const elapsed = this.clock.elapsedTime;

    // Keyboard camera look (Q/E or arrows when on foot)
    if (!this.activeVehicle) {
      let yawDelta = 0;
      let pitchDelta = 0;
      if (this.keys.has('KeyQ') || this.keys.has('ArrowLeft')) yawDelta += 1.9 * dt;
      if (this.keys.has('ArrowRight') || (this.keys.has('KeyE') && !this.computeNearbyPrompt())) {
        yawDelta -= 1.9 * dt;
      }
      if (this.keys.has('ArrowUp')) pitchDelta -= 1.2 * dt;
      if (this.keys.has('ArrowDown')) pitchDelta += 1.2 * dt;
      if (yawDelta !== 0 || pitchDelta !== 0) {
        this.camYaw += yawDelta;
        this.camPitch = Math.max(-0.48, Math.min(1.05, this.camPitch + pitchDelta));
      }
    } else if (this.keys.has('KeyQ')) {
      this.camLookOffsetYaw = Math.max(-1.8, Math.min(1.8, this.camLookOffsetYaw + 1.8 * dt));
    }

    if (this.activeVehicle) {
      this.stepVehiclePhysics(dt, this.activeVehicle);
    } else {
      this.stepFootMovement(dt);
      this.audio.updateEngineSound(false, 0, false);
    }

    this.checkWorldEvents();
    this.syncVisualEntities(elapsed);
    this.updateCamera(dt, THREE);

    // Move shadow light target smoothly with player/vehicle
    const focusX = this.activeVehicle ? this.vehicles[this.activeVehicle].x : this.playerX;
    const focusZ = this.activeVehicle ? this.vehicles[this.activeVehicle].z : this.playerZ;
    this.sunLight.position.set(focusX + 45, 72, focusZ + 35);
    this.sunLight.target.position.set(focusX, 0, focusZ);

    // Emit HUD at ~12 Hz & auto-save every 4 seconds
    if (elapsed - this.lastHudEmit > 0.085) {
      this.lastHudEmit = elapsed;
      this.emitHud(false);
    }
    if (elapsed - this.lastSaveAt > 4.0) {
      this.lastSaveAt = elapsed;
      this.persistNow();
    }
  }

  private stepFootMovement(dt: number): void {
    let moveForward = 0;
    let moveRight = 0;
    if (this.keys.has('KeyW')) moveForward += 1;
    if (this.keys.has('KeyS')) moveForward -= 1;
    if (this.keys.has('KeyD')) moveRight += 1;
    if (this.keys.has('KeyA')) moveRight -= 1;

    moveForward += -this.touchMoveY;
    moveRight += this.touchMoveX;

    const mag = Math.hypot(moveForward, moveRight);
    const sprinting = (this.keys.has('ShiftLeft') || this.keys.has('ShiftRight') || this.touchSprint) && this.saveState.energy > 4;
    const tiredFactor = this.saveState.energy <= 2 ? 0.55 : 1;
    const baseSpeed = (sprinting ? 10.6 : 6.4) * tiredFactor;

    if (mag > 0.06) {
      const nf = moveForward / Math.max(1, mag);
      const nr = moveRight / Math.max(1, mag);
      // Forward vector of camYaw: (-sin(camYaw), -cos(camYaw))
      const sinY = Math.sin(this.camYaw);
      const cosY = Math.cos(this.camYaw);
      const vx = (-sinY * nf + cosY * nr) * baseSpeed;
      const vz = (-cosY * nf - sinY * nr) * baseSpeed;

      this.playerX += vx * dt;
      this.playerZ += vz * dt;

      const desiredYaw = Math.atan2(-vx, -vz);
      let diff = desiredYaw - this.playerYaw;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.playerYaw += diff * Math.min(1, 12 * dt);

      this.walkPhase += dt * (sprinting ? 14 : 9.5);
      // Gradual energy usage
      this.saveState.energy = Math.max(0, this.saveState.energy - dt * (sprinting ? 1.55 : 0.42));
    } else {
      this.walkPhase = 0;
    }

    if (this.keys.has('Space') && this.playerGrounded) {
      this.playerVy = 6.8;
      this.playerGrounded = false;
    }

    // Resolve collisions & lake wading
    const resolved = this.resolveCircleCollisions(this.playerX, this.playerZ, 0.55);
    this.playerX = resolved.x;
    this.playerZ = resolved.z;

    const groundY = groundHeightAt(this.playerX, this.playerZ);
    const waterFloor = isLakeAt(this.playerX, this.playerZ) ? -0.95 : groundY;
    const floorY = Math.max(groundY, waterFloor);

    this.playerVy -= 19.6 * dt;
    this.playerY += this.playerVy * dt;
    if (this.playerY <= floorY) {
      this.playerY = floorY;
      this.playerVy = 0;
      this.playerGrounded = true;
    }

    // Animate limbs
    const swing = Math.sin(this.walkPhase) * 0.65;
    this.playerRig.leftLeg.rotation.x = swing;
    this.playerRig.rightLeg.rotation.x = -swing;
    this.playerRig.leftArm.rotation.x = -swing * 0.8;
    this.playerRig.rightArm.rotation.x = swing * 0.8;
  }

  private stepVehiclePhysics(dt: number, id: VehicleId): void {
    const v = this.vehicles[id];
    const isTruck = id === 'truck';
    const maxSpeed = isTruck ? 21 : 30;
    const maxReverse = isTruck ? -8.5 : -7;
    const accelRate = isTruck ? 13 : 21;
    const turnRate = isTruck ? 1.75 : 2.55;
    const fuelRate = isTruck ? 1.05 : 0.52;

    const throttleInput = this.keys.has('KeyW') || this.keys.has('ArrowUp') || this.touchDrive.throttle;
    const brakeInput = this.keys.has('KeyS') || this.keys.has('ArrowDown') || this.touchDrive.brake;
    const leftInput = this.keys.has('KeyA') || this.keys.has('ArrowLeft') || this.touchDrive.left;
    const rightInput = this.keys.has('KeyD') || this.keys.has('ArrowRight') || this.touchDrive.right;
    const handbrake = this.keys.has('Space');

    const hasFuel = v.fuel > 0.05;
    const tiredScale = this.saveState.energy <= 2 ? 0.72 : 1;

    if (throttleInput && hasFuel) {
      v.speed += accelRate * tiredScale * dt;
      v.fuel = Math.max(0, v.fuel - fuelRate * dt);
      this.saveState.energy = Math.max(0, this.saveState.energy - dt * 0.14);
    } else if (brakeInput) {
      if (v.speed > 1.2) {
        v.speed -= accelRate * 1.9 * dt;
      } else if (hasFuel) {
        v.speed -= accelRate * 0.75 * dt;
        v.fuel = Math.max(0, v.fuel - fuelRate * 0.5 * dt);
      }
    } else {
      // Natural rolling resistance
      v.speed *= Math.exp(-(handbrake ? 7.5 : 2.1) * dt);
      if (Math.abs(v.speed) < 0.08) v.speed = 0;
    }

    if (handbrake) {
      v.speed *= Math.exp(-6.5 * dt);
    }

    v.speed = Math.max(maxReverse, Math.min(maxSpeed * tiredScale, v.speed));

    const steerRaw = (leftInput ? 1 : 0) - (rightInput ? 1 : 0);
    v.steerAngle = this.THREE.MathUtils.damp(v.steerAngle, steerRaw * 0.42, 10, dt);

    const speedFactor = Math.min(1, Math.abs(v.speed) / 6.5);
    const reverseSign = v.speed >= -0.1 ? 1 : -1;
    v.yaw += steerRaw * turnRate * speedFactor * reverseSign * dt;

    // Subtle moto lean into turns
    const targetLean = id === 'moto' ? steerRaw * speedFactor * 0.28 : 0;
    v.leanAngle = this.THREE.MathUtils.damp(v.leanAngle, targetLean, 9, dt);

    const vx = -Math.sin(v.yaw) * v.speed;
    const vz = -Math.cos(v.yaw) * v.speed;
    v.x += vx * dt;
    v.z += vz * dt;

    // Prevent driving deep into lake
    if (isLakeAt(v.x, v.z)) {
      v.x -= vx * dt * 1.1;
      v.z -= vz * dt * 1.1;
      v.speed *= -0.25;
    }

    const radius = isTruck ? 1.95 : 0.95;
    const resolved = this.resolveCircleCollisions(v.x, v.z, radius);
    if (resolved.hit) {
      v.speed *= 0.45;
    }
    v.x = resolved.x;
    v.z = resolved.z;

    // Sync player coordinates with active vehicle
    this.playerX = v.x;
    this.playerZ = v.z;
    this.playerY = groundHeightAt(v.x, v.z);
    this.playerYaw = v.yaw;

    // Smoothly center camera behind vehicle while moving if not manually looking around
    if (!this.isDraggingLook && Math.abs(v.speed) > 1.5) {
      this.camLookOffsetYaw = this.THREE.MathUtils.damp(this.camLookOffsetYaw, 0, 2.2, dt);
    }

    this.audio.updateEngineSound(true, Math.abs(v.speed) / maxSpeed, isTruck);
  }

  private resolveCircleCollisions(x: number, z: number, actorRadius: number): { x: number; z: number; hit: boolean } {
    let rx = x;
    let rz = z;
    let hit = false;

    // World boundary perimeter
    const distFromCenter = Math.hypot(rx, rz);
    if (distFromCenter > WORLD_RADIUS) {
      const scale = WORLD_RADIUS / distFromCenter;
      rx *= scale;
      rz *= scale;
      hit = true;
    }

    // Static obstacles
    for (let i = 0; i < this.colliders.length; i++) {
      const c = this.colliders[i];
      const dx = rx - c.x;
      const dz = rz - c.z;
      const minD = c.radius + actorRadius;
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD) {
        const d = Math.sqrt(dSq) || 0.001;
        const push = minD - d;
        rx += (dx / d) * push;
        rz += (dz / d) * push;
        hit = true;
      }
    }

    // Parked vehicle collision when not inside it
    const vIds: VehicleId[] = ['moto', 'truck'];
    for (const vid of vIds) {
      if (this.activeVehicle === vid) continue;
      const ov = this.vehicles[vid];
      const vr = vid === 'truck' ? 1.85 : 0.85;
      const dx = rx - ov.x;
      const dz = rz - ov.z;
      const minD = vr + actorRadius;
      const dSq = dx * dx + dz * dz;
      if (dSq < minD * minD) {
        const d = Math.sqrt(dSq) || 0.001;
        const push = minD - d;
        rx += (dx / d) * push;
        rz += (dz / d) * push;
        hit = true;
      }
    }

    return { x: rx, z: rz, hit };
  }

  private checkWorldEvents(): void {
    const px = this.activeVehicle ? this.vehicles[this.activeVehicle].x : this.playerX;
    const pz = this.activeVehicle ? this.vehicles[this.activeVehicle].z : this.playerZ;

    // 1. Active delivery completion
    const contract = this.saveState.activeContract;
    if (contract) {
      const dist = Math.hypot(px - contract.destX, pz - contract.destZ);
      if (dist <= 8.2) {
        const isTruck = this.activeVehicle === 'truck';
        const bonus = isTruck ? Math.round(contract.reward * (contract.truckBonusPct / 100)) : 0;
        const total = contract.reward + bonus;
        this.saveState.money += total;
        this.saveState.deliveriesCompleted += 1;
        this.saveState.activeContract = null;
        this.audio.playChime('delivery');
        this.persistNow();
        this.emitHud(true);
        this.pushToast(
          `Entrega completada: +$${total}`,
          isTruck
            ? `Incluye +$${bonus} de bono por usar la Volqueta Cargo.`
            : `Entregado en ${contract.destinationName}.`,
          'emerald',
        );
      }
    }

    // 2. Exploration viewpoint discovery
    for (const vp of VIEWPOINTS) {
      if (this.saveState.discoveredViewpoints.includes(vp.id)) continue;
      const dist = Math.hypot(px - vp.x, pz - vp.z);
      if (dist <= 5.2) {
        this.saveState.discoveredViewpoints = [...this.saveState.discoveredViewpoints, vp.id];
        this.saveState.money += vp.reward;
        this.audio.playChime('discovery');
        this.persistNow();
        this.emitHud(true);
        this.pushToast(
          `Mirador descubierto: ${vp.name}`,
          `Recompensa de exploración: +$${vp.reward}.`,
          'sky',
        );
      }
    }
  }

  private syncVisualEntities(elapsed: number): void {
    // Player visibility & transform
    const isFirst = this.saveState.perspective === 'first';
    this.playerRig.group.visible = !this.activeVehicle && !isFirst;
    this.playerRig.group.position.set(this.playerX, this.playerY, this.playerZ);
    this.playerRig.group.rotation.y = this.playerYaw;

    // Vehicles transforms & terrain slope tilt
    const updateVehicleMesh = (id: VehicleId, rig: MotoRig | TruckRig) => {
      const v = this.vehicles[id];
      const gy = groundHeightAt(v.x, v.z);
      const fwdX = -Math.sin(v.yaw);
      const fwdZ = -Math.cos(v.yaw);
      const rightX = Math.cos(v.yaw);
      const rightZ = -Math.sin(v.yaw);
      const hFront = groundHeightAt(v.x + fwdX * 1.1, v.z + fwdZ * 1.1);
      const hBack = groundHeightAt(v.x - fwdX * 1.1, v.z - fwdZ * 1.1);
      const hRight = groundHeightAt(v.x + rightX * 0.9, v.z + rightZ * 0.9);
      const hLeft = groundHeightAt(v.x - rightX * 0.9, v.z - rightZ * 0.9);

      const pitch = Math.atan2(hFront - hBack, 2.2);
      const roll = Math.atan2(hLeft - hRight, 1.8);

      rig.group.position.set(v.x, gy, v.z);
      rig.group.rotation.order = 'YXZ';
      rig.group.rotation.y = v.yaw;
      rig.group.rotation.x = pitch;
      rig.group.rotation.z = roll;

      const wheelSpin = v.speed * 0.045;
      if (id === 'moto') {
        const mRig = rig as MotoRig;
        mRig.leanGroup.rotation.z = v.leanAngle;
        mRig.frontFork.rotation.y = v.steerAngle * 0.7;
        mRig.frontWheel.rotation.x -= wheelSpin;
        mRig.rearWheel.rotation.x -= wheelSpin;
        mRig.cargoBox.visible = Boolean(this.saveState.activeContract) && this.activeVehicle === 'moto';
      } else {
        const tRig = rig as TruckRig;
        for (const fw of tRig.frontWheels) {
          fw.rotation.y = v.steerAngle;
          fw.children[0].rotation.x -= wheelSpin;
        }
        for (const rw of tRig.rearWheels) {
          rw.rotation.x -= wheelSpin;
        }
        tRig.cargoCrateGroup.visible = Boolean(this.saveState.activeContract) && this.activeVehicle === 'truck';
      }
    };

    updateVehicleMesh('moto', this.motoRig);
    updateVehicleMesh('truck', this.truckRig);

    // Viewpoint beacons animation
    for (const b of this.beacons) {
      const discovered = this.saveState.discoveredViewpoints.includes(b.id);
      b.diamond.rotation.y = elapsed * 1.6;
      b.diamond.position.y = 3.45 + Math.sin(elapsed * 2.2) * 0.25;
      const mat = b.diamond.material as THREETypes.MeshStandardMaterial;
      const beamMat = b.beam.material as THREETypes.MeshBasicMaterial;
      const ringMat = b.ring.material as THREETypes.MeshBasicMaterial;
      if (discovered) {
        mat.color.setHex(0x10b981);
        mat.emissive.setHex(0x059669);
        beamMat.opacity = 0.06;
        ringMat.color.setHex(0x10b981);
      } else {
        mat.color.setHex(0x38bdf8);
        mat.emissive.setHex(0x0ea5e9);
        beamMat.opacity = 0.22;
        ringMat.color.setHex(0x38bdf8);
      }
    }

    // Active delivery beacon
    if (this.saveState.activeContract) {
      const c = this.saveState.activeContract;
      const dy = groundHeightAt(c.destX, c.destZ);
      this.deliveryBeaconGroup.visible = true;
      this.deliveryBeaconGroup.position.set(c.destX, dy, c.destZ);
      this.deliveryRing.rotation.z = elapsed * 0.8;
    } else {
      this.deliveryBeaconGroup.visible = false;
    }

    // Subtle lake shimmer
    this.lakeMesh.position.y = -0.45 + Math.sin(elapsed * 1.3) * 0.03;
  }

  private updateCamera(dt: number, THREE: ThreeModule): void {
    const isFirst = this.saveState.perspective === 'first';
    const vId = this.activeVehicle;

    if (!vId) {
      // On foot
      if (isFirst) {
        this._v1.set(this.playerX, this.playerY + 1.64, this.playerZ);
        const lookDist = 12;
        const cosP = Math.cos(this.camPitch);
        this._v2.set(
          this.playerX - Math.sin(this.camYaw) * cosP * lookDist,
          this.playerY + 1.64 - Math.sin(this.camPitch) * lookDist,
          this.playerZ - Math.cos(this.camYaw) * cosP * lookDist,
        );
        this.camera.position.copy(this._v1);
        this.camera.lookAt(this._v2);
        this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 68, 10, dt);
        this.camera.updateProjectionMatrix();
        return;
      }

      // 3rd person on foot
      const dist = 5.5;
      const cosP = Math.cos(this.camPitch);
      const desiredX = this.playerX + Math.sin(this.camYaw) * cosP * dist;
      const desiredZ = this.playerZ + Math.cos(this.camYaw) * cosP * dist;
      const desiredY = Math.max(
        groundHeightAt(desiredX, desiredZ) + 0.75,
        this.playerY + 1.5 + Math.sin(this.camPitch) * dist,
      );

      this._v1.set(desiredX, desiredY, desiredZ);
      this._v2.set(this.playerX, this.playerY + 1.38, this.playerZ);
      this.camPosCurrent.lerp(this._v1, 1 - Math.exp(-14 * dt));
      this.camTargetCurrent.lerp(this._v2, 1 - Math.exp(-16 * dt));
      this.camera.position.copy(this.camPosCurrent);
      this.camera.lookAt(this.camTargetCurrent);
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, 60, 8, dt);
      this.camera.updateProjectionMatrix();
      return;
    }

    // Driving camera
    const v = this.vehicles[vId];
    const rig = vId === 'moto' ? this.motoRig : this.truckRig;
    const totalYaw = v.yaw + this.camLookOffsetYaw;

    if (isFirst) {
      // Mounted at rider eye level over handlebars or at truck windshield brow over hood
      const localEye = vId === 'moto' ? this._v1.set(0, 1.56, -0.26) : this._v1.set(0, 2.28, -1.58);
      rig.group.localToWorld(localEye);

      const cosP = Math.cos(this.camPitch * 0.75);
      this._v2.set(
        localEye.x - Math.sin(totalYaw) * cosP * 14,
        localEye.y - Math.sin(this.camPitch * 0.75) * 14,
        localEye.z - Math.cos(totalYaw) * cosP * 14,
      );
      this.camera.position.copy(localEye);
      this.camera.lookAt(this._v2);
      const boostFov = 68 + (Math.abs(v.speed) / 30) * 8;
      this.camera.fov = THREE.MathUtils.damp(this.camera.fov, boostFov, 7, dt);
      this.camera.updateProjectionMatrix();
      return;
    }

    // 3rd person driving chase cam
    const chaseDist = vId === 'truck' ? 8.6 : 5.8;
    const chaseHeight = vId === 'truck' ? 2.4 : 1.7;
    const cosP = Math.cos(this.camPitch * 0.85);
    const desiredX = v.x + Math.sin(totalYaw) * cosP * chaseDist;
    const desiredZ = v.z + Math.cos(totalYaw) * cosP * chaseDist;
    const gy = groundHeightAt(v.x, v.z);
    const desiredY = Math.max(
      groundHeightAt(desiredX, desiredZ) + 0.9,
      gy + chaseHeight + Math.sin(this.camPitch * 0.85) * chaseDist,
    );

    this._v1.set(desiredX, desiredY, desiredZ);
    this._v2.set(v.x, gy + (vId === 'truck' ? 2.0 : 1.2), v.z);
    this.camPosCurrent.lerp(this._v1, 1 - Math.exp(-10 * dt));
    this.camTargetCurrent.lerp(this._v2, 1 - Math.exp(-14 * dt));
    this.camera.position.copy(this.camPosCurrent);
    this.camera.lookAt(this.camTargetCurrent);

    const speedFov = 60 + (Math.abs(v.speed) / 30) * 10;
    this.camera.fov = THREE.MathUtils.damp(this.camera.fov, speedFov, 6, dt);
    this.camera.updateProjectionMatrix();
  }

  private findNearestZoneInRange(): ZoneDef | null {
    const px = this.activeVehicle ? this.vehicles[this.activeVehicle].x : this.playerX;
    const pz = this.activeVehicle ? this.vehicles[this.activeVehicle].z : this.playerZ;
    for (const z of ZONES) {
      if (Math.hypot(px - z.x, pz - z.z) <= z.radius + 0.5) {
        return z;
      }
    }
    return null;
  }

  private computeNearbyPrompt(): NearbyPrompt | null {
    if (this.activeVehicle) {
      const z = this.findNearestZoneInRange();
      if (z && z.kind !== 'delivery') {
        return {
          kind: 'zone',
          id: z.id,
          label: z.name,
          actionText: 'Bajar del vehículo (E)',
          subText: 'También puedes abrir el panel de la estación',
        };
      }
      return null;
    }

    // Check vehicle proximity first
    const motoDist = Math.hypot(this.playerX - this.vehicles.moto.x, this.playerZ - this.vehicles.moto.z);
    const truckDist = Math.hypot(this.playerX - this.vehicles.truck.x, this.playerZ - this.vehicles.truck.z);

    if (motoDist < 3.6 && motoDist <= truckDist) {
      return {
        kind: 'vehicle',
        id: 'moto',
        label: 'Moto Trail',
        actionText: 'Subir a la Moto (E)',
        subText: `Combustible: ${Math.round(this.vehicles.moto.fuel)}%`,
      };
    }

    if (truckDist < 4.4) {
      return {
        kind: 'vehicle',
        id: 'truck',
        label: 'Volqueta Cargo',
        actionText: 'Subir a la Volqueta (E)',
        subText: `Combustible: ${Math.round(this.vehicles.truck.fuel)}% · +30% bono entregas`,
      };
    }

    const z = this.findNearestZoneInRange();
    if (z && z.kind !== 'delivery') {
      return {
        kind: 'zone',
        id: z.id,
        label: z.name,
        actionText:
          z.kind === 'base'
            ? 'Abrir Refugio (E)'
            : z.kind === 'cargo'
              ? 'Ver Encargos (E)'
              : 'Recargar Combustible (E)',
        subText: z.description,
      };
    }

    return null;
  }

  private computeObjective(): { title: string; distance: number | null; angleRad: number | null } {
    const px = this.activeVehicle ? this.vehicles[this.activeVehicle].x : this.playerX;
    const pz = this.activeVehicle ? this.vehicles[this.activeVehicle].z : this.playerZ;
    const refYaw = this.activeVehicle
      ? this.vehicles[this.activeVehicle].yaw + this.camLookOffsetYaw
      : this.camYaw;

    const relativeAngleTo = (tx: number, tz: number) => {
      const targetYaw = Math.atan2(-(tx - px), -(tz - pz));
      return refYaw - targetYaw;
    };

    if (this.saveState.activeContract) {
      const c = this.saveState.activeContract;
      return {
        title: `Entrega: ${c.destinationName}`,
        distance: Math.round(Math.hypot(c.destX - px, c.destZ - pz)),
        angleRad: relativeAngleTo(c.destX, c.destZ),
      };
    }

    // Guide to nearest undiscovered viewpoint or Cargo Depot if none left
    let bestVp = null;
    let bestDist = Infinity;
    for (const vp of VIEWPOINTS) {
      if (this.saveState.discoveredViewpoints.includes(vp.id)) continue;
      const d = Math.hypot(vp.x - px, vp.z - pz);
      if (d < bestDist) {
        bestDist = d;
        bestVp = vp;
      }
    }

    const cargo = ZONES.find((z) => z.id === 'cargo')!;
    const distCargo = Math.hypot(cargo.x - px, cargo.z - pz);

    if (bestVp && (this.saveState.deliveriesCompleted > 0 || distCargo > 25)) {
      return {
        title: `Explorar: ${bestVp.name} (o ve al Centro de Carga)`,
        distance: Math.round(bestDist),
        angleRad: relativeAngleTo(bestVp.x, bestVp.z),
      };
    }

    return {
      title: 'Recoge un encargo en el Centro de Carga',
      distance: Math.round(distCargo),
      angleRad: relativeAngleTo(cargo.x, cargo.z),
    };
  }

  private persistNow(): void {
    this.saveState.playerX = Number(this.playerX.toFixed(2));
    this.saveState.playerZ = Number(this.playerZ.toFixed(2));
    this.saveState.playerYaw = Number(this.playerYaw.toFixed(3));
    this.saveState.activeVehicle = this.activeVehicle;
    this.saveState.vehicles = {
      moto: {
        x: Number(this.vehicles.moto.x.toFixed(2)),
        z: Number(this.vehicles.moto.z.toFixed(2)),
        yaw: Number(this.vehicles.moto.yaw.toFixed(3)),
        fuel: Number(this.vehicles.moto.fuel.toFixed(1)),
      },
      truck: {
        x: Number(this.vehicles.truck.x.toFixed(2)),
        z: Number(this.vehicles.truck.z.toFixed(2)),
        yaw: Number(this.vehicles.truck.yaw.toFixed(3)),
        fuel: Number(this.vehicles.truck.fuel.toFixed(1)),
      },
    };
    saveGameState(this.saveState);
  }

  public getSnapshot(): HudSnapshot {
    const obj = this.computeObjective();
    const effectiveTouch =
      this.saveState.controlMode === 'touch'
        ? true
        : this.saveState.controlMode === 'desktop'
          ? false
          : this.deviceHasTouch;

    return {
      money: Math.round(this.saveState.money),
      energy: Math.round(this.saveState.energy),
      activeVehicle: this.activeVehicle,
      vehicleSpeedKmh: this.activeVehicle
        ? Math.round(Math.abs(this.vehicles[this.activeVehicle].speed) * 3.6)
        : 0,
      motoFuel: Math.round(this.vehicles.moto.fuel),
      truckFuel: Math.round(this.vehicles.truck.fuel),
      activeContract: this.saveState.activeContract,
      discoveredViewpoints: this.saveState.discoveredViewpoints,
      deliveriesCompleted: this.saveState.deliveriesCompleted,
      perspective: this.saveState.perspective,
      controlMode: this.saveState.controlMode,
      effectiveTouch,
      isPointerLocked: this.isPointerLocked,
      playerX: this.playerX,
      playerZ: this.playerZ,
      playerYaw: this.playerYaw,
      cameraYaw: this.activeVehicle
        ? this.vehicles[this.activeVehicle].yaw + this.camLookOffsetYaw
        : this.camYaw,
      objectiveTitle: obj.title,
      objectiveDistance: obj.distance,
      objectiveAngleRad: obj.angleRad,
      nearbyPrompt: this.computeNearbyPrompt(),
      muted: this.saveState.muted,
    };
  }

  private emitHud(force: boolean): void {
    if (this.disposed) return;
    if (force) this.lastHudEmit = this.clock?.elapsedTime ?? 0;
    this.callbacks.onHudUpdate(this.getSnapshot());
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.persistNow();
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    this.cleanupListeners.forEach((fn) => fn());
    this.cleanupListeners = [];
    this.audio.dispose();

    this.scene?.traverse((obj) => {
      const mesh = obj as THREETypes.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      if (mesh.material) {
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => m.dispose());
        } else {
          mesh.material.dispose();
        }
      }
    });

    if (this.textures) {
      Object.values(this.textures).forEach((t) => t.dispose());
    }

    this.renderer?.dispose();
  }
}
