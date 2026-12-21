import type { FixedWingProfile } from '@/config/flight-profiles';
import type { MotionDriver } from '@/config/vehicle-motion';
import { clamp, damp } from './flight-atmosphere';
import { LateralControl } from './lateral-control';
import { LongitudinalControl } from './longitudinal-control';
import { bankLoadFactor, cruisePropulsion, stepLongitudinalPropulsion } from './propulsion';

function validateProfile(profile: FixedWingProfile): void {
  const { lateral, longitudinal, rpm, throttle, pitch, speedResponse, turbulence } = profile;
  for (const envelope of [profile, profile.fullFlaps]) {
    const { minimumKt, cruiseKt, maximumKt } = envelope;
    if (!(
      minimumKt > 0 &&
      minimumKt < maximumKt &&
      minimumKt <= cruiseKt &&
      cruiseKt <= maximumKt &&
      Number.isFinite(maximumKt)
    )) {
      throw new RangeError('Invalid fixed-wing speed envelope');
    }
  }
  const positive = (n: number) => Number.isFinite(n) && n > 0;
  if (!(positive(speedResponse) && Number.isFinite(turbulence) && turbulence >= 0)) {
    throw new RangeError('Invalid speed response or turbulence scale');
  }
  if (!(Object.values(lateral).every(positive) && lateral.bank < 90)) {
    throw new RangeError('Invalid lateral response');
  }
  if (!(
    Object.values(longitudinal).every(positive) &&
    longitudinal.noseUp < 90 &&
    longitudinal.noseDown < 90
  )) {
    throw new RangeError('Invalid longitudinal response');
  }
  const trim = throttle.trim ?? throttle.idle;
  if (!(
    trim >= 0.24 &&
    trim <= 1 &&
    throttle.idle >= 0.24 &&
    throttle.range > 0 &&
    throttle.idle + throttle.range <= 1
  )) {
    throw new RangeError('Invalid throttle range');
  }
  if (!(
    Object.values(rpm).every(Number.isFinite) &&
    rpm.minimum >= 0 &&
    rpm.minimum <= rpm.initial &&
    rpm.initial <= rpm.maximum
  )) {
    throw new RangeError('Invalid RPM range');
  }
  const validPitch =
    pitch.curve === 'path'
      ? Number.isFinite(pitch.trimRad)
      : [pitch.climbDeg, pitch.descentDeg, pitch.exponent].every(positive);
  if (!validPitch) throw new RangeError('Invalid pitch response');
}

export function createFixedWingDriver(profile: FixedWingProfile): MotionDriver {
  validateProfile(profile);
  const lateral = new LateralControl();
  const longitudinal = new LongitudinalControl();
  let engine = cruisePropulsion(profile);
  let flapsTarget = 0;
  let flapsActual = 0;
  let elevator = 0;
  let load = 1;
  return {
    get yawRad() {
      return lateral.yawRad;
    },
    get trackYawRad() {
      return lateral.trackYawRad;
    },
    get bankRightRad() {
      return lateral.bankRightRad;
    },
    get aileron() {
      return lateral.aileron;
    },
    get rudder() {
      return lateral.rudder;
    },
    get elevator() {
      return elevator;
    },
    get throttle() {
      return engine.throttle;
    },
    get speedMps() {
      return engine.speedMps;
    },
    get rpm() {
      return engine.rpm;
    },
    get flapsTarget() {
      return flapsTarget;
    },
    get flapsActual() {
      return flapsActual;
    },
    get loadFactor() {
      return load;
    },
    get verticalMode() {
      return longitudinal.mode;
    },
    set verticalMode(value) {
      longitudinal.mode = value;
    },
    setFlaps(target) {
      if (Math.abs(flapsTarget - target) >= 0.001) flapsTarget = target;
    },
    reset(state) {
      engine = cruisePropulsion(profile);
      engine.rpm = state.rpm ?? engine.rpm;
      flapsTarget = state.flapsTarget;
      flapsActual = state.flaps;
      elevator = state.elevator;
      lateral.reset(state.trackYawRad, state.pose.bankRightRad);
      longitudinal.reset(state.pose, engine.speedMps, state.verticalMode);
      load = bankLoadFactor(state.pose.bankRightRad);
    },
    advanceTrack(input, pose, targetBank) {
      const { dt, autopilot, throttleAxis, rollAxis, rudderAxis, level } = input;
      flapsActual = damp(flapsActual, flapsTarget, 2.8, dt);
      load = stepLongitudinalPropulsion(profile, engine, {
        dt,
        autopilot,
        throttleAxis,
        flapsActual,
        bankRightRad: lateral.bankRightRad,
        verticalSpeedMps: pose.vy,
      });
      return lateral.step({
        dt,
        speedMps: engine.speedMps,
        rollAxis,
        rudderAxis,
        tuning: profile.lateral,
        level,
        response: input.turnResponse,
        autoLevel: input.autoLevel,
        autopilotBankRad: targetBank(),
        gustRad: input.gustYawRad,
      });
    },
    advanceHeight(input, pose, targetAltitudeM) {
      const { dt, pitchAxis, level, heaveM } = input;
      const demand = longitudinal.step(pose, {
        dt,
        pitchAxis,
        rapidPitch: input.rapidPitch,
        level,
        speedMps: engine.speedMps,
        targetAltitudeM,
        heaveM,
        pitch: profile.pitch,
        tuning: profile.longitudinal,
        response: input.turnResponse,
        autoLevel: input.autoLevel,
        gustRad: input.gustPitchRad,
      });
      elevator = damp(elevator, clamp(demand + (load - 1) * 0.45, -1, 1), 7.5, dt);
    },
  };
}
