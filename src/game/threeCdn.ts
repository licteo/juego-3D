import type * as THREETypes from 'three';

export type ThreeModule = typeof THREETypes;

export interface LoadedThree {
  THREE: ThreeModule;
  RoomEnvironment: new () => THREETypes.Scene;
}

let cachedPromise: Promise<LoadedThree> | null = null;

export function loadThreeFromCdn(): Promise<LoadedThree> {
  if (!cachedPromise) {
    cachedPromise = (async () => {
      const threeUrl = 'https://cdn.jsdelivr.net/npm/three@0.172.0/build/three.module.js';
      const envUrl = 'https://cdn.jsdelivr.net/npm/three@0.172.0/examples/jsm/environments/RoomEnvironment.js';

      const [threeMod, envMod] = await Promise.all([
        import(/* @vite-ignore */ threeUrl),
        import(/* @vite-ignore */ envUrl),
      ]);

      return {
        THREE: threeMod as ThreeModule,
        RoomEnvironment: envMod.RoomEnvironment as new () => THREETypes.Scene,
      };
    })();
  }
  return cachedPromise;
}
