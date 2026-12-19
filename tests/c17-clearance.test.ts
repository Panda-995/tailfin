import * as THREE from 'three/webgpu';
import { beforeAll, expect, it } from 'vitest';
import { bindTransportControls } from '@/aircraft/transport-controls';
import { distanceToLip, RAMP_OPEN } from '@/gameplay/airdrop';
import { FLEET } from '@/config/fleet.catalog';
import { loadTestModel } from './glb';
import { gearIntersections, materialName, meshes } from './mesh-clearance';

let scene: THREE.Object3D;
const node = (name: string) => scene.getObjectByName(name)!;
const wheels = () =>
  meshes(node('Airframe')).filter(
    (mesh) => mesh.parent?.name.startsWith('Gear_') && materialName(mesh) === 'Rubber',
  );
const box = (mesh: THREE.Object3D) => new THREE.Box3().setFromObject(mesh, true);
beforeAll(async () => {
  scene = await loadTestModel('c-17');
  scene.updateMatrixWorld(true);
});

it('keeps the metric airframe dimensions and all tire contact patches on the ground', () => {
  const size = box(node('Airframe')).getSize(new THREE.Vector3());
  expect(size.z).toBeCloseTo(53, 1);
  expect(Math.abs(size.x - FLEET['c-17'].span)).toBeLessThan(0.08);
  expect(size.y).toBeCloseTo(16.8, 1);
  const contacts = wheels();
  expect(contacts.length).toBe(3);
  for (const tire of contacts) expect(box(tire).min.y).toBeCloseTo(-4.211, 2);
});

it('puts both cargo tracks on a common plane with overhead and side clearance for the packs', () => {
  const ramp = node('CargoRamp');
  const upper = node('AftDoor');
  const load = node('ReliefPallet');
  ramp.rotation.x = Number(ramp.userData['travel']);
  upper.rotation.x = Number(upper.userData['travel']);
  scene.updateMatrixWorld(true);
  const rr = meshes(ramp).find((x) => materialName(x) === 'Nickel')!;
  const hr = meshes(node('CargoHold')).find((x) => materialName(x) === 'Nickel')!;
  for (const tracks of [rr, hr]) {
    let top = -Infinity;
    const position = tracks.geometry.getAttribute('position');
    const point = new THREE.Vector3();
    for (let i = 0; i < position.count; i++) {
      point.fromBufferAttribute(position, i).applyMatrix4(tracks.matrixWorld);
      if (Math.abs(point.x) < 2.18) top = Math.max(top, point.y);
    }
    expect(top).toBeCloseTo(ramp.position.y, 3);
  }
  const distanceToHinge = Number(ramp.userData['lip']) + 0.63;
  expect(distanceToLip(0, RAMP_OPEN) - box(load).max.z).toBeGreaterThan(distanceToHinge);
  expect(box(load).min.y).toBeCloseTo(0, 3);
  expect(box(load).max.y + ramp.position.y).toBeLessThan(box(upper).min.y);
  expect(box(load).max.x + 1.159).toBeLessThan(box(ramp).max.x);
  ramp.rotation.x = upper.rotation.x = 0;
});

it(
  'keeps C-17 tires clear of the wells, doors and fuselage through the gear stroke',
  { timeout: 15000 },
  () => {
    const drive = bindTransportControls(scene);
    const body = node('Airframe');
    const hull = body.children.filter((x) => !x.name.startsWith('Gear_')).flatMap(meshes);
    const tires = wheels();
    expect(gearIntersections(scene, drive, hull, tires)).toEqual([]);
  },
);
