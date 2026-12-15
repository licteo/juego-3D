import type * as THREETypes from 'three';
import type { ThreeModule } from './threeCdn';

export interface ProceduralTextures {
  asphalt: THREETypes.CanvasTexture;
  gravel: THREETypes.CanvasTexture;
  wood: THREETypes.CanvasTexture;
  metalCorrugated: THREETypes.CanvasTexture;
  contactShadow: THREETypes.CanvasTexture;
  signCargo: THREETypes.CanvasTexture;
  signGas: THREETypes.CanvasTexture;
  signBase: THREETypes.CanvasTexture;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  THREE: ThreeModule,
  canvas: HTMLCanvasElement,
  maxAnisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREETypes.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAnisotropy;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

function createSignTexture(
  THREE: ThreeModule,
  maxAniso: number,
  bg: string,
  accent: string,
  title: string,
  sub: string,
): THREETypes.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 160);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 160);

  ctx.fillStyle = accent;
  ctx.fillRect(0, 0, 18, 160);
  ctx.fillRect(494, 0, 18, 160);

  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, 492, 140);

  ctx.fillStyle = '#f8fafc';
  ctx.font = 'bold 42px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 66);

  ctx.fillStyle = accent;
  ctx.font = '600 24px sans-serif';
  ctx.fillText(sub, 256, 114);

  return finalizeTexture(THREE, c, maxAniso);
}

export function createProceduralTextures(THREE: ThreeModule, maxAnisotropy: number): ProceduralTextures {
  // 1. Asphalt texture with dashed center line and subtle aggregate grain
  const [ac, actx] = makeCanvas(256, 256);
  actx.fillStyle = '#2d333b';
  actx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    const x = (i * 73) % 256;
    const y = (i * 139) % 256;
    const v = 38 + ((i * 29) % 24);
    actx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    actx.fillRect(x, y, 2, 2);
  }
  // Edge lines
  actx.fillStyle = '#cbd5e1';
  actx.fillRect(10, 0, 6, 256);
  actx.fillRect(240, 0, 6, 256);
  // Center dashed yellow line
  actx.fillStyle = '#f59e0b';
  actx.fillRect(124, 24, 8, 86);
  actx.fillRect(124, 152, 8, 86);
  const asphalt = finalizeTexture(THREE, ac, maxAnisotropy, 1, 1);
  asphalt.wrapS = THREE.RepeatWrapping;
  asphalt.wrapT = THREE.RepeatWrapping;

  // 2. Gravel road texture
  const [gc, gctx] = makeCanvas(256, 256);
  gctx.fillStyle = '#8b7355';
  gctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    const x = (i * 97) % 256;
    const y = (i * 151) % 256;
    const shade = 110 + ((i * 19) % 52);
    gctx.fillStyle = `rgb(${shade},${Math.round(shade * 0.84)},${Math.round(shade * 0.64)})`;
    gctx.fillRect(x, y, 3, 3);
  }
  const gravel = finalizeTexture(THREE, gc, maxAnisotropy, 1, 1);
  gravel.wrapS = THREE.RepeatWrapping;
  gravel.wrapT = THREE.RepeatWrapping;

  // 3. Timber planks for Base cabin
  const [wc, wctx] = makeCanvas(256, 256);
  wctx.fillStyle = '#85583a';
  wctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    wctx.fillStyle = y % 64 === 0 ? '#7c5135' : '#8d5f40';
    wctx.fillRect(0, y, 256, 30);
    wctx.fillStyle = '#4e3220';
    wctx.fillRect(0, y + 30, 256, 2);
  }
  const wood = finalizeTexture(THREE, wc, maxAnisotropy, 2, 2);

  // 4. Corrugated metal siding for Cargo Depot
  const [mc, mctx] = makeCanvas(256, 256);
  mctx.fillStyle = '#475569';
  mctx.fillRect(0, 0, 256, 256);
  for (let x = 0; x < 256; x += 16) {
    mctx.fillStyle = '#64748b';
    mctx.fillRect(x, 0, 8, 256);
    mctx.fillStyle = '#334155';
    mctx.fillRect(x + 8, 0, 8, 256);
  }
  const metalCorrugated = finalizeTexture(THREE, mc, maxAnisotropy, 3, 2);

  // 5. Radial soft contact shadow
  const [sc, sctx] = makeCanvas(128, 128);
  const grad = sctx.createRadialGradient(64, 64, 10, 64, 64, 60);
  grad.addColorStop(0, 'rgba(15, 23, 42, 0.55)');
  grad.addColorStop(0.55, 'rgba(15, 23, 42, 0.25)');
  grad.addColorStop(1, 'rgba(15, 23, 42, 0)');
  sctx.fillStyle = grad;
  sctx.fillRect(0, 0, 128, 128);
  const contactShadow = finalizeTexture(THREE, sc, maxAnisotropy);

  // 6. Station signs
  const signBase = createSignTexture(THREE, maxAnisotropy, '#1e293b', '#10b981', 'REFUGIO DEL VALLE', 'DESCANSO Y GUARDADO');
  const signCargo = createSignTexture(THREE, maxAnisotropy, '#1e293b', '#f59e0b', 'CENTRO DE CARGA', 'ENCARGOS Y SUMINISTROS');
  const signGas = createSignTexture(THREE, maxAnisotropy, '#0f172a', '#06b6d4', 'ESTACIÓN RUTA SUR', 'COMBUSTIBLE · SERVICIO');

  return {
    asphalt,
    gravel,
    wood,
    metalCorrugated,
    contactShadow,
    signCargo,
    signGas,
    signBase,
  };
}
