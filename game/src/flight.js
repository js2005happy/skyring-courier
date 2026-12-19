// The little courier plane and how it flies. Deliberately forgiving arcade
// physics with the few behaviours that make flying feel like flying: bank
// turns the nose, pitching up bleeds speed, too slow is a stall, and the
// ground is exactly as hard as it looks.

import { COURSE, onRunway, terrainHeight } from "./world.js";

export const LIMITS = {
  maxRoll: 1.15,        // radians of bank
  maxPitch: 0.62,       // radians nose up/down
  stallSpeed: 23,       // m/s; below this the nose drops on its own
  cruiseSpeed: 56,
  maxSpeed: 96,
  ceiling: 1150,
};

export function freshPlane() {
  return {
    x: 0, y: 300, z: 0,          // metres; y is altitude above sea level
    heading: 0,                  // radians, 0 = down the valley (+z)
    pitch: 0, roll: 0,
    speed: 54,                   // m/s
    throttle: 0.62,              // 0..1
    verticalSpeed: 0,
    grounded: false,
    crashed: false,
    crashReason: "",
  };
}

// input: { pitch, roll, throttleDelta } each roughly -1..1 (throttle is a rate).
export function stepPlane(plane, input, dt) {
  if (plane.crashed) return;
  plane.throttle = clamp(plane.throttle + input.throttleDelta * dt * 0.55, 0, 1);

  // Controls ease toward where the pilot asks; a stalled wing stops listening.
  const authority = plane.speed < LIMITS.stallSpeed ? 0.25 : 1;
  plane.roll = approach(plane.roll, input.roll * LIMITS.maxRoll, dt * 2.6 * authority);
  plane.pitch = approach(plane.pitch, input.pitch * LIMITS.maxPitch, dt * 2.0 * authority);
  if (plane.speed < LIMITS.stallSpeed) {
    plane.pitch = approach(plane.pitch, -0.42, dt * 1.6); // the nose drops
    plane.roll += Math.sin(plane.z * 0.05) * dt * 0.35;    // and she wallows
  }

  // Bank is what turns an aeroplane; pitch trades speed for height.
  plane.heading += Math.sin(plane.roll) * dt * 0.62 * (54 / Math.max(26, plane.speed));
  const thrust = plane.throttle * 30;
  const drag = 0.0042 * plane.speed * plane.speed + Math.abs(plane.roll) * 2.2;
  const gravityAlongPath = Math.sin(plane.pitch) * 17;
  plane.speed = clamp(plane.speed + (thrust - drag - gravityAlongPath) * dt, 9, LIMITS.maxSpeed);

  const climb = Math.sin(plane.pitch) * plane.speed
    - (plane.speed < LIMITS.stallSpeed ? (LIMITS.stallSpeed - plane.speed) * 0.55 : 0);
  plane.verticalSpeed = climb;
  plane.x += Math.sin(plane.heading) * Math.cos(plane.pitch) * plane.speed * dt;
  plane.z += Math.cos(plane.heading) * Math.cos(plane.pitch) * plane.speed * dt;
  plane.y += climb * dt;
  if (plane.y > LIMITS.ceiling) { plane.y = LIMITS.ceiling; plane.pitch = Math.min(plane.pitch, 0); }
  plane.x = clamp(plane.x, -2600, 2600);

  touchGround(plane, dt);
}

// Meeting the ground: a landing if it is the strip, slow, flat and gentle;
// a crash everywhere else, with the reason kept for the debrief screen.
function touchGround(plane, dt) {
  const ground = terrainHeight(plane.x, plane.z);
  const gearHeight = 3.2;
  if (plane.y > ground + gearHeight) { plane.grounded = false; return; }
  const gentle = plane.verticalSpeed > -7.5;
  const flat = Math.abs(plane.roll) < 0.22 && Math.abs(plane.pitch) < 0.24;
  const aligned = Math.abs(wrapAngle(plane.heading)) < 0.3;
  if (onRunway(plane.x, plane.z) && gentle && flat && aligned && plane.speed < 62) {
    plane.y = ground + gearHeight;
    plane.grounded = true;
    plane.pitch = approach(plane.pitch, 0, dt * 3);
    plane.roll = approach(plane.roll, 0, dt * 3);
    plane.speed = Math.max(0, plane.speed - dt * (plane.throttle > 0.4 ? 2 : 15));
    plane.verticalSpeed = 0;
    return;
  }
  plane.crashed = true;
  plane.y = ground + gearHeight;
  plane.crashReason = !onRunway(plane.x, plane.z)
    ? (Math.abs(plane.x) > COURSE.valleyHalfWidth * 0.55
      ? "You flew into the ridge. The valley walls are not a suggestion."
      : "You put her down in a field. The parcels survived; the prop did not.")
    : !gentle ? "You arrived all at once. Flaring is the gentle part at the end."
    : !flat ? "You touched down wing-first. Level wings, then let her settle."
    : !aligned ? "You landed across the strip instead of along it."
    : "Too fast over the fence — she ran out of strip and good temper.";
}

export function wrapAngle(a) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

export function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

function approach(value, target, maxStep) {
  if (value < target) return Math.min(target, value + maxStep);
  return Math.max(target, value - maxStep);
}
