import { withBaseUrl } from '@engine/core/asset-url';
import type { DisposableBag } from '@engine/core/disposable';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { DRACO_GLTF_CONFIG, DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { type GLTF, GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

import * as THREE from 'three/webgpu';
import { disposeObject3D } from './dispose';

export interface LoadedGLB {
  readonly scene: THREE.Group;
  readonly animations: readonly THREE.AnimationClip[];
  readonly gltf: GLTF;
  /** Quick lookup of every named Object3D inside the loaded scene graph. */
  readonly byName: ReadonlyMap<string, THREE.Object3D>;
  getNode(name: string): THREE.Object3D | undefined;
}
let sharedDracoLoader: DRACOLoader | null = null;
/**
 * Returns a persistent module-level `DRACOLoader` worker pool so Draco WASM and decoder
 * workers are initialized once per browser session rather than torn down & re-spawned on
 * every scene mount.
 */
function getSharedDracoLoader(): DRACOLoader {
  if (!sharedDracoLoader) {
    const loader = new DRACOLoader();
    // Prefer Three.js's bundled Vite-hashed glTF Draco WASM decoder (~192 kB vs ~285 kB full
    // decoder) when WebAssembly is available; otherwise retain the loader's bundled JS fallback.
    if (typeof WebAssembly === 'object') {
      loader.setDecoderPath(DRACO_GLTF_CONFIG);
    }
    const cores = typeof navigator !== 'undefined' ? navigator.hardwareConcurrency || 4 : 4;
    loader.setWorkerLimit(Math.max(2, Math.min(4, Math.floor(cores / 2))));
    sharedDracoLoader = loader;
  }
  return sharedDracoLoader;
}

/**
 * Yields one animation frame to the browser so loading progress bars, CSS transitions,
 * and input remain fluid between heavy scene assembly steps.
 */
export function yieldToMain(): Promise<void> {
  return new Promise<void>((resolve) => {
    if (typeof requestAnimationFrame !== 'function') {
      setTimeout(resolve, 0);
      return;
    }
    // A covered Safari window can suspend animation frames during a browser handoff.
    const frame = requestAnimationFrame(() => {
      clearTimeout(fallback);
      resolve();
    });
    const fallback = setTimeout(() => {
      cancelAnimationFrame(frame);
      resolve();
    }, 250);
  });
}

/**
 * Asynchronously precompiles WGSL/GLSL render pipelines via `renderer.compileAsync()`
 * before clearing the loading overlay, preventing the multi-second main-thread freeze
 * that otherwise occurs on the first `render()` call.
 *
 * Never invoke concurrently on the same `WebGPURenderer` instance (`compileAsync`
 * mutates single-slot internal precompilation state). Pass `renderTarget` when
 * precompiling an offscreen/portal scene so cached pipelines match its HDR format
 * and sample count.
 */
export async function precompileSceneAsync(
  renderer: THREE.WebGPURenderer,
  scene: THREE.Scene,
  camera: THREE.Camera,
  disposables?: DisposableBag,
  renderTarget?: THREE.RenderTarget | null,
): Promise<void> {
  if (disposables?.isDisposed) return;
  await yieldToMain();
  if (disposables?.isDisposed) return;
  const previousTarget = renderTarget !== undefined ? renderer.getRenderTarget() : undefined;
  try {
    if (renderTarget !== undefined) {
      renderer.setRenderTarget(renderTarget);
    }
    await renderer.compileAsync(scene, camera);
  } catch (error) {
    // Graceful fallback: first live render will still compile any remaining pipelines.
    console.warn('[assetLoader] compileAsync fallback:', error);
  } finally {
    if (renderTarget !== undefined) {
      renderer.setRenderTarget(previousTarget ?? null);
    }
  }
}

/**
 * Loads a Draco- and/or Meshopt-compressed `.glb` model 100% offline (bundled Vite-hashed
 * Draco WASM decoder + `MeshoptDecoder`) and automatically registers all geometries,
 * materials, and textures in `disposables`.
 */
export async function loadCompressedGLB(
  url: string,
  disposables: DisposableBag,
  onProgress?: (ratio: number) => void,
): Promise<LoadedGLB> {
  const loader = new GLTFLoader();
  loader.setCrossOrigin('anonymous');
  loader.setDRACOLoader(getSharedDracoLoader());
  loader.setMeshoptDecoder(MeshoptDecoder);

  const gltf = await loader.loadAsync(withBaseUrl(url), (event) => {
    if (onProgress && event.lengthComputable && event.total > 0) {
      onProgress(Math.min(1, Math.max(0, event.loaded / event.total)));
    }
  });

  if (disposables.isDisposed) {
    disposeObject3D(gltf.scene);
  } else {
    disposables.add(() => {
      disposeObject3D(gltf.scene);
    });
  }

  const byName = new Map<string, THREE.Object3D>();
  gltf.scene.traverse((obj) => {
    if (obj.name) {
      byName.set(obj.name, obj);
    }
  });

  onProgress?.(1);

  return {
    scene: gltf.scene,
    animations: gltf.animations,
    gltf,
    byName,
    getNode: (name) => byName.get(name),
  };
}
