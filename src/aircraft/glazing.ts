import type { DisposableBag } from '@engine/core/disposable';
import * as THREE from 'three/webgpu';
import {
  cameraPosition,
  dot,
  float,
  max,
  normalWorld,
  normalize,
  positionWorld,
  pow,
  reflect,
  smoothstep,
  uniform,
  vec3,
} from 'three/tsl';
import type { AircraftEnvironment } from './runtime';

export function glazing(
  bag: DisposableBag,
  reflectSky: AircraftEnvironment['reflectSky'],
  reflectance = 0.091,
) {
  const glass = bag.track(
    new THREE.MeshPhysicalNodeMaterial({
      name: 'Glass',
      color: 0x152932,
      metalness: 0.17,
      roughness: 0.098,
      envMapIntensity: 0.58,
      clearcoat: 0.43,
      clearcoatRoughness: 0.089,
    }),
  );
  const cabin = uniform(0);
  const normal = normalize(normalWorld);
  const sight = normalize(cameraPosition.sub(positionWorld));
  const reflection = reflect(sight.negate(), normal);
  const incidence = max(float(0), dot(sight, normal));
  const fresnel = pow(incidence.oneMinus(), 5).mul(0.69).add(reflectance);
  const sky = reflectSky?.(positionWorld, reflection) ?? vec3(0.17, 0.24, 0.31);
  glass.emissiveNode = sky
    .mul(fresnel)
    .mul(smoothstep(-0.36, 0.08, reflection.y))
    .mul(vec3(0.78, 0.945, 1))
    .add(vec3(0.97, 0.6, 0.34).mul(cabin).mul(incidence));
  return { glass, cabin };
}
