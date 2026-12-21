import { CRUISE_ALTITUDE_METERS } from '@/config/constants';
import type { FlightProfile } from '@/config/flight-profiles';
import type { MotionDriver } from '@/config/vehicle-motion';
import { GRAND_TOUR_WAYPOINTS, REGION_SPAWNS } from '@/config/regions.catalog';
import type { AltitudeState, RegionPreset } from '@/contracts';
import {
  ALTITUDE_MIN_M,
  clamp,
  flightTimeStep,
  computeAltitudeMode,
  computeEffectiveAltitudeTarget,
  createInitialTelemetry,
  damp,
  DEG_TO_RAD,
  getWeatherTurbulenceScale,
  GRAVITY,
  HARD_TERRAIN_FLOOR_M,
  MANUAL_CEILING_M,
  sampleSurroundingTerrainPeak,
  sampleTurbulence,
  selectNearestTourWaypoint,
  snapTargetAltitudeM,
  waypointIndexForRegion,
  wrapAngleRad,
  writeFlightTelemetry,
  yawRadFromHeadingDeg,
} from './flight-atmosphere';
import type {
  FlightModel,
  MotionEnvironment,
  MotionPose,
  MotionSpawn,
  MotionStep,
} from './flight-model';
const MAX_AUTOPILOT_BANK_RAD = 24 * DEG_TO_RAD;
const TERRAIN_CLEARANCE_M = 220;

export function createGuidedFlight(
  profile: FlightProfile,
  driver: MotionDriver,
  environment: MotionEnvironment,
  previous?: FlightModel,
): FlightModel {
  const {
    sampleElevation,
    getMaxElevationNear,
    initialRegion = 'swiss-alps',
    initialAutopilot = true,
    initialTargetAltM = CRUISE_ALTITUDE_METERS,
  } = environment;

  const pose: MotionPose = previous
    ? { ...previous.pose }
    : {
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        yawRad: 0,
        pitchRad: 0,
        bankRightRad: 0,
      };
  const telemetry = previous
    ? { ...previous.telemetry }
    : createInitialTelemetry(initialRegion, driver.throttle, profile.cruiseKt);
  let autopilot = previous?.autopilot ?? initialAutopilot;
  let gLoadSmoothed = telemetry.gLoad;
  const altitude = previous?.getAltitudeState();
  let selectedAltM = altitude?.selectedAltM ?? snapTargetAltitudeM(initialTargetAltM);
  let msaFloorM = altitude?.msaFloorM ?? ALTITUDE_MIN_M;
  let effectiveTargetAltM = altitude?.effectiveTargetAltM ?? selectedAltM;
  let headingHoldRad = previous?.headingHoldRad ?? null;
  let waypointIndex = telemetry.tourWaypointIndex ?? 0;

  function refreshAltitudeTarget(): void {
    const sin = Math.sin(driver.trackYawRad);
    const cos = Math.cos(driver.trackYawRad);
    const terrainPeakM = sampleSurroundingTerrainPeak(
      sampleElevation,
      getMaxElevationNear,
      pose.x,
      pose.z,
      -sin,
      -cos,
      cos,
      -sin,
    );
    const target = computeEffectiveAltitudeTarget(selectedAltM, terrainPeakM);
    msaFloorM = target.msaFloorM;
    effectiveTargetAltM = Math.max(target.effectiveTargetAltM, terrainPeakM + TERRAIN_CLEARANCE_M);
  }

  function setTargetAltitude(meters: number): number {
    driver.verticalMode = 'altitude';
    selectedAltM = snapTargetAltitudeM(meters);
    effectiveTargetAltM = Math.max(selectedAltM, msaFloorM);
    syncAltitudeTelemetry();
    return selectedAltM;
  }

  function altitudeMode(): AltitudeState['mode'] {
    if (driver.verticalMode === 'altitude')
      return computeAltitudeMode(pose.y, effectiveTargetAltM, pose.vy);
    if (Math.abs(pose.vy) < 0.5) return 'ALT';
    return pose.vy > 0 ? 'CLB' : 'DES';
  }

  function getAltitudeState(): AltitudeState {
    return {
      selectedAltM,
      effectiveTargetAltM,
      currentAltM: pose.y,
      msaFloorM,
      msaActive: msaFloorM > selectedAltM,
      mode: altitudeMode(),
    };
  }

  function syncAltitudeTelemetry(): void {
    telemetry.selectedAltM = selectedAltM;
    telemetry.msaFloorM = msaFloorM;
    telemetry.msaActive = msaFloorM > selectedAltM;
    telemetry.altMode = altitudeMode();
  }

  function syncTelemetry(groundY: number, loadFactorBase: number): void {
    pose.vx = -Math.sin(driver.trackYawRad) * driver.speedMps;
    pose.vz = -Math.cos(driver.trackYawRad) * driver.speedMps;
    pose.yawRad = driver.yawRad;
    pose.bankRightRad = driver.bankRightRad;
    const waypoint = GRAND_TOUR_WAYPOINTS[waypointIndex] ?? GRAND_TOUR_WAYPOINTS[0];
    syncAltitudeTelemetry();
    writeFlightTelemetry(telemetry, {
      posX: pose.x,
      posY: pose.y,
      posZ: pose.z,
      groundY,
      speedMps: driver.speedMps,
      verticalSpeedMps: pose.vy,
      yawRad: pose.yawRad,
      pitchRad: pose.pitchRad,
      bankRightRad: pose.bankRightRad,
      throttle: driver.throttle,
      rpm: driver.rpm ?? 0,
      loadFactorBase,
      gLoadSmoothed,
      flapsActual: driver.flapsActual ?? 0,
      weather: telemetry.weather,
      inCloud: telemetry.inCloud,
      region: telemetry.region,
      activeWaypoint:
        headingHoldRad === null
          ? (waypoint?.name ?? telemetry.activeWaypoint)
          : telemetry.activeWaypoint,
      tourWaypointIndex: headingHoldRad === null ? waypointIndex : null,
    });
    if (profile.model === 'custom') telemetry.stall = driver.stalled ?? false;
  }

  function resetKinematics(trackYawRad: number, flaps: number): void {
    pose.pitchRad = 0;
    pose.vy = 0;
    pose.bankRightRad = 0;
    driver.reset({
      pose,
      trackYawRad,
      flaps,
      flapsTarget: flaps,
      elevator: 0,
      verticalMode: 'altitude',
    });
    gLoadSmoothed = 1;
    refreshAltitudeTarget();
    telemetry.inCloud = 0;
  }

  function setRegion(region: RegionPreset): void {
    const start = REGION_SPAWNS[region];
    telemetry.region = start.id;
    headingHoldRad = null;
    waypointIndex = waypointIndexForRegion(start.id);
    pose.x = start.x;
    pose.z = start.z;
    resetKinematics(start.yaw, start.flaps);
    pose.y = effectiveTargetAltM;
    syncTelemetry(Math.max(0, sampleElevation(pose.x, pose.z)), 1);
  }

  function spawn(options: MotionSpawn): void {
    selectedAltM = snapTargetAltitudeM(options.altM);
    headingHoldRad = yawRadFromHeadingDeg(options.headingDeg);
    telemetry.activeWaypoint = options.label.trim().toUpperCase() || 'GLOBAL';
    pose.x = 0;
    pose.z = 0;
    const floor = Math.max(0, sampleElevation(0, 0)) + HARD_TERRAIN_FLOOR_M;
    resetKinematics(headingHoldRad, 0);
    // A shared flight can be outside the autopilot's selectable altitude range.
    if (options.immediate === false) pose.y = Math.max(pose.y, floor);
    else if (options.exactAltitude && Number.isFinite(options.altM)) {
      pose.y = Math.max(floor, Math.min(options.altM, MANUAL_CEILING_M));
    } else pose.y = effectiveTargetAltM;
    syncTelemetry(Math.max(0, sampleElevation(pose.x, pose.z)), 1);
  }

  function applyOriginShift(shiftX: number, shiftZ: number): void {
    if (headingHoldRad === null) {
      headingHoldRad = driver.trackYawRad;
      telemetry.activeWaypoint = 'HDG';
      telemetry.tourWaypointIndex = null;
    }
    pose.x -= shiftX;
    pose.z -= shiftZ;
    telemetry.posX = pose.x;
    telemetry.posZ = pose.z;
  }

  function setAutopilot(enabled: boolean): void {
    if (autopilot === enabled) return;
    autopilot = enabled;
    if (!enabled) return;
    driver.verticalMode = 'altitude';
    syncAltitudeTelemetry();
    if (headingHoldRad !== null) headingHoldRad = driver.trackYawRad;
    else waypointIndex = selectNearestTourWaypoint(pose.x, pose.z, driver.trackYawRad);
  }

  function setFlaps(flaps: number): void {
    driver.setFlaps?.(clamp(flaps, 0, 1));
  }

  function autopilotBank(): number | null {
    if (!autopilot) return null;
    let desiredYaw = headingHoldRad;
    if (desiredYaw === null) {
      const target = GRAND_TOUR_WAYPOINTS[waypointIndex] ?? GRAND_TOUR_WAYPOINTS[0];
      if (!target) return 0;
      const dx = target.x - pose.x;
      const dz = target.z - pose.z;
      const radius = driver.speedMps ** 2 / (GRAVITY * Math.tan(MAX_AUTOPILOT_BANK_RAD));
      if (Math.hypot(dx, dz) < Math.max(2200, radius * 0.65)) {
        waypointIndex = (waypointIndex + 1) % GRAND_TOUR_WAYPOINTS.length;
      }
      desiredYaw = Math.atan2(-dx, -dz);
    }
    const error = wrapAngleRad(desiredYaw - driver.trackYawRad);
    return clamp(-error * 0.85, -MAX_AUTOPILOT_BANK_RAD, MAX_AUTOPILOT_BANK_RAD);
  }

  function step(input: MotionStep): void {
    const dt = flightTimeStep(input.dt);
    const { elapsed, weather, inCloud, rollAxis, pitchAxis, rudderAxis, level } = input;
    telemetry.weather = weather;
    telemetry.inCloud = inCloud;
    if (dt <= 0) {
      // Captures can receive better terrain between redraws without advancing the flight.
      refreshAltitudeTarget();
      syncTelemetry(Math.max(0, sampleElevation(pose.x, pose.z)), driver.loadFactor);
      return;
    }
    if (rollAxis !== 0 || pitchAxis !== 0 || rudderAxis !== 0 || level) setAutopilot(false);
    const turbulence = (getWeatherTurbulenceScale(weather) + inCloud * 0.58) * profile.turbulence;
    const guidance = {
      ...input,
      dt,
      autopilot,
      gustYawRad: sampleTurbulence(elapsed * 0.85, 0.7) * 1.05 * DEG_TO_RAD * turbulence,
      gustPitchRad: sampleTurbulence(elapsed * 0.92, 3.1) * 0.85 * DEG_TO_RAD * turbulence,
      heaveM: sampleTurbulence(elapsed * 0.55, 2.9) * (0.35 + turbulence * 0.65),
    };
    const travelYaw = driver.advanceTrack(guidance, pose, autopilotBank);
    pose.x -= Math.sin(travelYaw) * driver.speedMps * dt;
    pose.z -= Math.cos(travelYaw) * driver.speedMps * dt;

    const groundY = Math.max(0, sampleElevation(pose.x, pose.z));
    refreshAltitudeTarget();
    driver.advanceHeight(
      guidance,
      pose,
      effectiveTargetAltM + (autopilot ? Math.max(0, input.actionClimbM ?? 0) : 0),
    );
    const loadFactorBase = driver.loadFactor;
    if (pose.y > MANUAL_CEILING_M) {
      pose.y = MANUAL_CEILING_M;
      if (pose.vy > 0) pose.vy = 0;
    }
    const hardFloor = groundY + HARD_TERRAIN_FLOOR_M;
    if (pose.y < hardFloor) {
      pose.y = hardFloor;
      if (pose.vy < 0) pose.vy = 0;
    }
    const turbG = sampleTurbulence(elapsed * 2.3, 5.4) * 0.065 * turbulence;
    gLoadSmoothed = damp(gLoadSmoothed, loadFactorBase + turbG, 6, dt);
    syncTelemetry(groundY, loadFactorBase);
  }

  if (previous) {
    // Retain the ground track, not any transient yaw from the old model's pedals.
    const track = pose.vx || pose.vz ? Math.atan2(-pose.vx, -pose.vz) : pose.yawRad;
    driver.reset({
      pose,
      trackYawRad: track,
      verticalMode: previous.verticalMode,
      flaps: telemetry.flaps,
      flapsTarget: previous.flapsTarget,
      elevator: previous.elevator,
      ...(telemetry.rpm > 0 && { rpm: telemetry.rpm }),
    });
    syncTelemetry(Math.max(0, sampleElevation(pose.x, pose.z)), driver.loadFactor);
  } else {
    setRegion(initialRegion);
  }

  return {
    pose,
    telemetry,
    ...(driver.cycle && { cycle: driver.cycle }),
    get autopilot() {
      return autopilot;
    },
    get verticalMode() {
      return driver.verticalMode;
    },
    get flapsTarget() {
      return driver.flapsTarget ?? 0;
    },
    get headingHoldRad() {
      return headingHoldRad;
    },
    get aileron() {
      return driver.aileron;
    },
    get rudder() {
      return driver.rudder;
    },
    get elevator() {
      return driver.elevator;
    },
    step,
    setRegion,
    spawn,
    applyOriginShift,
    setAutopilot,
    setFlaps,
    setTargetAltitude,
    getAltitudeState,
  };
}
