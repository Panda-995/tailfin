import type * as THREE from 'three/webgpu';
import { bindJetControls } from './jet-controls';
import type { AircraftRigUpdateInput } from './runtime';

export function bindTransportControls(root: THREE.Object3D) {
  const jets = bindJetControls(root, (leg) => {
    const travel: unknown = leg.userData['retractM'];
    if (typeof travel !== 'number') return;
    const { x, y } = leg.position;
    const tuck: unknown = leg.userData['tuckM'];
    return (t) => {
      leg.position.y = y + travel * t;
      if (typeof tuck === 'number') leg.position.x = x + tuck * t ** 3;
    };
  });
  const left = root.getObjectByName('ColumnL');
  const right = root.getObjectByName('ColumnR');
  const handles = root.getObjectByName('ThrustLevers');
  return (input: AircraftRigUpdateInput) => {
    jets(input);
    if (handles) handles.rotation.x = 0.3 - input.throttle * 0.69;
    if (left && right) {
      left.rotation.set(input.elevatorDeflection * 0.21, 0, -input.aileronDeflection * 0.18);
      right.quaternion.copy(left.quaternion);
    }
  };
}
