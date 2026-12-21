import type { TurnResponse, WeatherPreset } from '@/contracts';

/** Scene metres and seconds. Y is up, north is -Z. Right banks are positive. */
export interface MotionPose {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  yawRad: number;
  pitchRad: number;
  bankRightRad: number;
}

export interface MotionControls {
  readonly rollAxis: number;
  readonly pitchAxis: number;
  /** Request a faster manual pitch response within this vehicle's attitude limits. */
  readonly rapidPitch?: boolean;
  readonly rudderAxis: number;
  readonly throttleAxis: number;
  readonly level: boolean;
}

export interface MotionStep extends MotionControls {
  readonly actionClimbM?: number;
  readonly dt: number;
  readonly elapsed: number;
  readonly weather: WeatherPreset;
  readonly inCloud: number;
  readonly turnResponse: TurnResponse;
  readonly autoLevel: boolean;
}

export interface GuidanceStep extends MotionStep {
  readonly autopilot: boolean;
  readonly gustYawRad: number;
  readonly gustPitchRad: number;
  readonly heaveM: number;
}

/** A continuous animation clock shared by the solver, artist rig and sound. */
export interface MotionCycle {
  readonly phaseRad: number;
  readonly angularSpeedRadS?: number;
  readonly intensity: number;
}

export interface MotionReset {
  readonly pose: Readonly<MotionPose>;
  readonly trackYawRad: number;
  readonly verticalMode: 'altitude' | 'pitch';
  readonly flaps: number;
  readonly flapsTarget: number;
  readonly elevator: number;
  readonly rpm?: number;
}

/** Each flight owns its driver. The host integrates track, samples terrain, then requests height. */
export interface MotionDriver {
  readonly trackYawRad: number;
  readonly yawRad: number;
  readonly bankRightRad: number;
  readonly speedMps: number;
  readonly throttle: number;
  readonly cycle?: MotionCycle;
  readonly stalled?: boolean;
  readonly loadFactor: number;
  readonly aileron: number;
  readonly elevator: number;
  readonly rudder: number;
  readonly rpm?: number;
  readonly flapsActual?: number;
  readonly flapsTarget?: number;
  verticalMode: 'altitude' | 'pitch';
  setFlaps?(target: number): void;
  reset(state: MotionReset): void;
  /** Return the mean ground track over this step. The bank request uses the latest speed. */
  advanceTrack(
    input: GuidanceStep,
    pose: Readonly<MotionPose>,
    targetBank: () => number | null,
  ): number;
  advanceHeight(
    input: GuidanceStep,
    pose: Pick<MotionPose, 'y' | 'vy' | 'pitchRad'>,
    altitudeM: number,
  ): void;
}
