import { describe, expect, it } from 'vitest';
import { airdropLevels } from '@/audio/airdrop';
import { SPEED_OF_SOUND_MPS } from '@/audio/thunder';
import { FIRST_RELEASE, RAMP_OPEN, ROLLER_START, DOOR_CLOSED } from '@/gameplay/airdrop';
import type { AirdropSound } from '@/gameplay/aircraft-action';

function hear(time: number, loads: AirdropSound['loads'] = [], cabin = false) {
  return airdropLevels({ kind: 'airdrop', time, distanceM: 0, loads }, cabin);
}

describe('Cargo sounds', () => {
  it('starts from silence, runs the motor while moving and rattles at release', () => {
    expect(Object.values(hear(0)).every((level) => level === 0)).toBe(true);
    expect(hear(RAMP_OPEN * 0.5).motor).toBeGreaterThan(0.9);
    expect(hear(ROLLER_START).rollers).toBe(0);
    expect(hear(RAMP_OPEN + 0.02).impact).toBeGreaterThan(0.4);
    expect(hear(DOOR_CLOSED + 0.02).impact).toBeGreaterThan(0.6);
    const time = FIRST_RELEASE + 0.02;
    const released = [{ age: 0.02, distanceM: 9, pan: 0 }];
    const close = hear(time, released);
    expect(close.motor).toBe(0);
    expect(close.rollers).toBeGreaterThan(0);
    expect(close.impact).toBeGreaterThan(hear(time).impact + 0.5);
    expect(hear(time + 0.5, [{ ...released[0]!, age: 0.52 }]).impact).toBeLessThan(0.01);
    expect(hear(time, released, true).wind).toBeLessThan(close.wind);
    expect(hear(time, released)).toEqual(close);
  });

  it('delays opening sounds by range, locates them in stereo and limits simultaneous peaks', () => {
    const source = { age: 1.32, distanceM: 2, pan: 0.9 };
    const near = hear(6, [source]);
    const far = { ...source, distanceM: source.distanceM + SPEED_OF_SOUND_MPS * 0.25 };
    expect(near.billow).toBeGreaterThan(0.8);
    expect(near.pan).toBeGreaterThan(0);
    expect(hear(6, [far]).billow).toBe(0);
    expect(hear(6.25, [{ ...far, age: far.age + 0.25 }]).billow).toBeGreaterThan(0);
    const pair = hear(6, [source, { ...source, pan: -source.pan }]);
    expect(pair.pan).toBe(0);
    expect(pair.flutter).toBe(1);
    expect(pair.billow).toBe(1);
  });
});
