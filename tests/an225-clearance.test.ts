import * as THREE from 'three/webgpu';
import { beforeAll, expect, it } from 'vitest';
import { bindTransportControls } from '@/aircraft/transport-controls';
import { FLEET } from '@/config/fleet.catalog';
import { loadTestModel } from './glb';
import { gearIntersections, materialName, meshes } from './mesh-clearance';

let model: THREE.Object3D;
beforeAll(async () => {
  model = await loadTestModel('an-225');
  model.updateMatrixWorld(true);
});
const box = (mesh: THREE.Object3D) => new THREE.Box3().setFromObject(mesh, true);
const tires = (body: THREE.Object3D) =>
  meshes(body).filter((mesh) => materialName(mesh) === 'Rubber');

it('keeps each flight vehicle at scale, with all thirty-two tyres on one plane', () => {
  const body = model.getObjectByName('Airframe')!.clone();
  const buran = body.getObjectByName('Buran')!;
  body.remove(buran);
  const size = box(body).getSize(new THREE.Vector3());
  expect(size.x).toBeCloseTo(FLEET['an-225'].span, 1);
  expect(size.z).toBeCloseTo(84, 1);
  expect(size.y).toBeCloseTo(18.2, 1);
  const orbiter = box(buran).getSize(new THREE.Vector3());
  expect(orbiter.z).toBeCloseTo(36.37, 1);
  expect(orbiter.x).toBeCloseTo(23.92, 1);
  const contacts = tires(body);
  expect(contacts).toHaveLength(4);
  const footprints = new Map<number, number[]>();
  for (const tire of contacts) {
    expect(box(tire).min.y).toBeCloseTo(-5.9, 2);
    const p = tire.geometry.getAttribute('position');
    const v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(tire.matrixWorld);
      if (v.y > -5.897) continue;
      const axle = Math.round(v.z * 10);
      const tread = footprints.get(axle) ?? [];
      tread.push(v.x);
      footprints.set(axle, tread);
    }
  }
  expect(footprints.size).toBe(8);
  for (const points of footprints.values()) {
    points.sort((a, b) => a - b);
    expect(points.filter((x, i) => i === 0 || x - points[i - 1]! > 0.15)).toHaveLength(4);
  }
  expect(body.children.filter((part) => part.name.startsWith('Rotor_'))).toHaveLength(6);
});

it('rests on all three saddles with no daylight between the seat and the heat shield', () => {
  const underside = meshes(model.getObjectByName('Buran')!);
  for (const key of ['Bow', 'L', 'R']) {
    const seat = model.getObjectByName('Seat' + key)!.getWorldPosition(new THREE.Vector3());
    const start = seat.clone();
    start.y -= 1;
    const hit = new THREE.Raycaster(start, new THREE.Vector3(0, 1, 0), 0, 1.4).intersectObjects(
      underside,
      false,
    )[0]!;
    expect(hit?.distance, key).toBeCloseTo(1, 2);
  }
});

it(
  'leaves the tyres clear of the pressure shell, inner wells and moving doors',
  { timeout: 25000 },
  () => {
    const scene = model.clone();
    const body = scene.getObjectByName('Airframe')!;
    const panels = body.children.filter((x) => !('retractM' in x.userData)).flatMap(meshes);
    expect(gearIntersections(scene, bindTransportControls(scene), panels, tires(body))).toEqual([]);
  },
);
