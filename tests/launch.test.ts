import { describe, expect, it } from 'vitest';
import {
  HANDOFF,
  IGNITION,
  POWER_UP,
  PULL_UP,
  RELEASE,
  RESEAT,
  RESTORE_DURATION,
  TRAIL_END,
  SPACE_ALTITUDE_M,
  LaunchCycle,
  ignition,
  sampleAscent,
} from '@/gameplay/launch';
import { launchLevels } from '@/audio/launch';
import { SPEED_OF_SOUND_MPS } from '@/audio/thunder';

describe('Orbiter cycle', () => {
  it('requires an explicit second command, even after the trail is gone', () => {
    const cycle = new LaunchCycle();
    expect(cycle.attached).toBe(true);
    expect(cycle.latch).toBe(0);
    expect(cycle.trigger()).toBe(true);
    cycle.advance(RELEASE - 0.01);
    expect(cycle.attached).toBe(true);
    expect(cycle.latch).toBeGreaterThan(0.97);
    expect(cycle.trigger()).toBe(false);
    cycle.advance(0.02);
    expect(cycle.attached).toBe(false);
    expect(cycle.airborne).toBe(true);
    cycle.advance(0);
    expect(cycle.trigger()).toBe(false);
    cycle.advance(HANDOFF - RELEASE - 0.01);
    expect(cycle.busy).toBe(false);
    expect(cycle.command).toBe('restore');
    expect(cycle.airborne).toBe(true);
    cycle.advance(TRAIL_END);
    expect(cycle.attached).toBe(false);
    cycle.observeAltitude(SPACE_ALTITUDE_M - 1);
    expect(cycle.airborne).toBe(true);
    cycle.observeAltitude(SPACE_ALTITUDE_M);
    expect(cycle.airborne).toBe(false);
    expect(cycle.trigger()).toBe(true);
    cycle.advance(RESEAT - 0.01);
    expect(cycle.attached).toBe(false);
    expect(cycle.latch).toBe(1);
    cycle.advance(0.01);
    expect(cycle.attached).toBe(true);
    expect(cycle.trigger()).toBe(false);
    cycle.advance(RESTORE_DURATION - RESEAT);
    expect(cycle.latch).toBe(0);
    expect(cycle.phase).toBe('carried');
    expect(cycle.trigger()).toBe(true);
  });

  it('lights at reduced power before either latch moves and only throttles up in free flight', () => {
    const cycle = new LaunchCycle();
    cycle.trigger();
    cycle.advance(IGNITION + 0.33);
    expect(cycle.attached).toBe(true);
    expect(cycle.latch).toBe(0);
    expect(ignition(IGNITION, 5000)).toBe(0);
    expect(ignition(cycle.time, 5000)).toBeCloseTo(0.4);
    expect(ignition(RELEASE, 5000)).toBeCloseTo(0.4);
    expect(ignition(PULL_UP, 5000)).toBe(1);
    expect(ignition(TRAIL_END, 15000)).toBe(1);
    expect(ignition(76, SPACE_ALTITUDE_M)).toBe(0);
    expect(cycle.climbM).toBeGreaterThan(0);
    cycle.advance(PULL_UP);
    expect(cycle.climbM).toBe(0);
  });

  it('inherits velocity without a kick or backwards slip, then pitches up after separation', () => {
    for (const t of [IGNITION, RELEASE]) {
      expect(sampleAscent(t)).toEqual({
        clearance: 0,
        climb: 0,
        advance: 0,
        verticalSpeed: 0,
        advanceRate: 0,
      });
    }
    const departure = sampleAscent(PULL_UP);
    expect(departure.clearance).toBeGreaterThan(10);
    expect(departure.climb).toBe(0);
    expect(departure.advance).toBeGreaterThan(0);
    expect(sampleAscent(RELEASE + 1).advanceRate).toBeLessThan(5);
    for (const t of [
      RELEASE,
      POWER_UP,
      PULL_UP,
      4.4,
      7.38,
      HANDOFF - 0.001,
      HANDOFF + 0.001,
      15,
      TRAIL_END,
    ]) {
      const h = 1e-6,
        a = sampleAscent(t - h),
        b = sampleAscent(t + h),
        p = sampleAscent(t);
      expect((b.clearance + b.climb - a.clearance - a.climb) / (2 * h)).toBeCloseTo(
        p.verticalSpeed,
        4,
      );
      expect((b.advance - a.advance) / (2 * h)).toBeCloseTo(p.advanceRate, 4);
    }
  });
});

describe('Launch audio', () => {
  function hear(time: number, rangeM = 0, cabin = false, restoring = false) {
    return launchLevels({ kind: 'launch', time, rangeM, distanceM: 0, pan: 0.7, restoring }, cabin);
  }
  it('delays the ignition sound by range, builds to full thrust and fades on handoff', () => {
    expect(hear(RELEASE + 0.026).release).toBeGreaterThan(0.5);
    expect(hear(RELEASE + 0.026).latch).toBeGreaterThan(0.5);
    expect(hear(IGNITION + 0.11, SPEED_OF_SOUND_MPS * 0.2).surge).toBe(0);
    const blast = hear(IGNITION + 0.12);
    expect(blast.surge).toBeGreaterThan(0.5);
    expect(blast.exhaust).toBeGreaterThan(0.5);
    expect(blast.pan).toBeGreaterThan(0);
    expect(blast.latch + blast.release).toBe(0);
    expect(hear(IGNITION + 0.66).rumble).toBeLessThan(hear(PULL_UP).rumble);
    expect(hear(RESEAT + 0.02, 0, false, true).rumble).toBe(0);
    expect(hear(4, 90, true).exhaust).toBeLessThan(hear(4, 90).exhaust);
    expect(hear(4, 1000).rumble).toBeLessThan(hear(4, 90).rumble);
    expect(hear(HANDOFF).rumble).toBe(0);
    expect(hear(RESEAT + 0.022, 0, false, true).latch).toBeGreaterThan(0.25);
    expect(hear(RESEAT + 0.022, 0, false, true).release).toBe(0);
  });
});
