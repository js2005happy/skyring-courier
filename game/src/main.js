// Skyring Courier: one delivery run down a river valley.
// Thread the twelve golden rings in order, then land on the grass strip
// beyond them before the fuel does something embarrassing. The title screen
// flies itself as an attract mode, so the valley is alive before you start.

import { freshPlane, stepPlane } from "./flight.js";
import { drawEnd, drawHud, drawPaused, drawTitle } from "./hud.js";
import { PilotInput } from "./input.js";
import { Renderer, VIEW } from "./render.js";
import { FlightAudio } from "./sound.js";
import { COURSE, allRings } from "./world.js";

const canvas = document.getElementById("sky");
const ctx = canvas.getContext("2d");
const renderer = new Renderer(ctx);
const input = new PilotInput(canvas);
const audio = new FlightAudio();

const FUEL_MAX = 100;
const state = {
  phase: "title", // title | flying | paused | landed | crashed
  plane: freshPlane(),
  rings: [],
  nextRing: 0,
  threaded: 0,
  streak: 0,
  bestStreak: 0,
  score: 0,
  fuel: FUEL_MAX,
  fuelMax: FUEL_MAX,
  clock: 0,
  startedAt: 0,
  finishedAt: 0,
  landingBonus: 0,
  message: "",
  messageColour: "",
  messageUntil: 0,
  endReason: "",
  target: null,
  best: readBest(),
  stallBeepAt: 0,
  touchdownAt: 0,
};

function readBest() {
  try { return Number(localStorage.getItem("skyring-best") || 0); } catch { return 0; }
}

function resetRun() {
  state.plane = freshPlane();
  state.rings = allRings().map((r) => ({ ...r, state: "waiting" }));
  state.nextRing = 0;
  state.threaded = 0;
  state.streak = 0;
  state.bestStreak = 0;
  state.score = 0;
  state.fuel = FUEL_MAX;
  state.landingBonus = 0;
  state.message = "";
  state.endReason = "";
  state.touchdownAt = 0;
  updateTarget();
}

function updateTarget() {
  if (state.nextRing < state.rings.length) {
    const ring = state.rings[state.nextRing];
    state.target = { x: ring.x, z: ring.z, label: `Ring ${state.nextRing + 1}` };
  } else {
    state.target = { x: 0, z: COURSE.runwayZ + 200, label: "Runway — land gently" };
  }
}

function say(text, colour = "#ffc93c", seconds = 2.4) {
  state.message = text;
  state.messageColour = colour;
  state.messageUntil = state.clock + seconds;
}

function startFlight() {
  resetRun();
  state.phase = "flying";
  state.startedAt = state.clock;
  audio.start();
  say("Thread the golden rings — follow the arrow", "#eaf3ff", 3.2);
}

// A ring is judged as the plane crosses its plane: inside the rim threads
// it (dead centre pays double), outside is a miss you cannot take back.
function judgeRings(prevZ) {
  const plane = state.plane;
  while (state.nextRing < state.rings.length) {
    const ring = state.rings[state.nextRing];
    if (!(prevZ < ring.z && plane.z >= ring.z)) break;
    const off = Math.hypot(plane.x - ring.x, plane.y - ring.y);
    if (off <= ring.radius) {
      ring.state = "threaded";
      state.threaded++;
      state.streak++;
      state.bestStreak = Math.max(state.bestStreak, state.streak);
      const centred = off < ring.radius * 0.38;
      const points = (centred ? 200 : 120) + state.streak * 15;
      state.score += points;
      renderer.burst(ring.x, ring.y, ring.z, "rgba(255,214,110,A)", centred ? 44 : 28);
      audio.ringChime(state.streak);
      say(centred ? `Dead centre! +${points}` : `Ring ${ring.index + 1} threaded  +${points}`,
        centred ? "#7fe0a4" : "#ffc93c");
    } else {
      ring.state = "missed";
      state.streak = 0;
      audio.ringMissed();
      say(`Missed ring ${ring.index + 1} — keep flying, the post must go through`, "#ff9a8a");
    }
    state.nextRing++;
    updateTarget();
    if (state.nextRing === state.rings.length) {
      say("Course complete — line up on the strip and land her gently", "#7fe0a4", 3.6);
    }
  }
}

function finishRun(won, reason) {
  state.phase = won ? "landed" : "crashed";
  state.finishedAt = state.clock;
  state.endReason = reason;
  if (won) {
    const timeBonus = Math.max(0, 600 - Math.floor(state.finishedAt - state.startedAt) * 2);
    state.landingBonus = 400 + Math.round(state.fuel) * 3 + timeBonus;
    state.score += state.landingBonus;
  }
  if (state.score > state.best) {
    state.best = state.score;
    try { localStorage.setItem("skyring-best", String(state.best)); } catch { /* private mode */ }
  }
}

function stepFlying(dt) {
  const plane = state.plane;
  const prevZ = plane.z;
  const intent = input.intent();
  if (state.fuel <= 0) intent.throttleDelta = -2; // dry tank, quiet engine
  stepPlane(plane, intent, dt);
  state.fuel = Math.max(0, state.fuel - dt * (0.55 + plane.throttle * 1.5));
  judgeRings(prevZ);

  if (plane.speed < 27 && !plane.grounded && state.clock > state.stallBeepAt) {
    audio.stallWarning();
    state.stallBeepAt = state.clock + 0.85;
  }
  if (plane.crashed) {
    audio.crash();
    renderer.burst(plane.x, plane.y + 4, plane.z, "rgba(120,110,100,A)", 40, 18);
    finishRun(false, plane.crashReason);
    return;
  }
  if (plane.grounded) {
    if (!state.touchdownAt) {
      state.touchdownAt = state.clock;
      audio.touchdown();
      renderer.burst(plane.x, plane.y, plane.z, "rgba(220,205,170,A)", 22, 10);
      say("Touchdown — roll her to a stop", "#7fe0a4");
    }
    if (plane.speed < 2.5) {
      const allRings = state.threaded === state.rings.length;
      finishRun(true, allRings
        ? "Every ring threaded and a landing the parcels barely felt. The valley post salutes you."
        : `Down safe with ${state.threaded} of ${state.rings.length} rings. The post went through — mostly.`);
    }
  }
  audio.update(plane.throttle, plane.speed, true);
}

// Attract mode behind the title: the courier flies the valley on rails.
function stepAttract(dt) {
  const plane = state.plane;
  const t = state.clock;
  plane.z += 52 * dt;
  if (plane.z > COURSE.runwayZ - 1600) { plane.z = 0; }
  plane.x = Math.sin(plane.z * 0.0009) * 380;
  plane.y = 300 + Math.sin(t * 0.35) * 55;
  plane.heading = Math.cos(plane.z * 0.0009) * 0.3;
  plane.roll = Math.cos(plane.z * 0.0009) * -0.42;
  plane.pitch = Math.cos(t * 0.35) * 0.1;
  plane.speed = 58;
  plane.throttle = 0.66;
  plane.verticalSpeed = Math.cos(t * 0.35) * 12;
}

function handleEvents() {
  for (const event of input.takeEvents()) {
    if (event === "mute") {
      say(audio.toggleMute() ? "Sound off" : "Sound on", "#eaf3ff", 1.4);
    } else if (event === "confirm") {
      if (state.phase === "title" || state.phase === "landed" || state.phase === "crashed") startFlight();
      else if (state.phase === "paused") state.phase = "flying";
    } else if (event === "pause") {
      if (state.phase === "flying") state.phase = "paused";
      else if (state.phase === "paused") state.phase = "flying";
    } else if (event === "restart") {
      if (state.phase !== "title") startFlight();
    }
  }
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  state.clock += dt;
  handleEvents();
  if (state.phase === "flying") stepFlying(dt);
  else if (state.phase === "title") stepAttract(dt);
  else audio.update(0, 0, false);

  renderer.drawScene(state, dt);
  if (state.phase !== "title") drawHud(ctx, state);
  if (state.phase === "title") drawTitle(ctx, state);
  else if (state.phase === "paused") drawPaused(ctx);
  else if (state.phase === "landed" || state.phase === "crashed") drawEnd(ctx, state);
  requestAnimationFrame(frame);
}

// ---- staged scenes for screenshots (?shot=title|flight|landing|end) ----
function stageShot(name) {
  resetRun();
  const plane = state.plane;
  if (name === "title") {
    state.phase = "title";
    plane.z = 2600; plane.x = 180; plane.y = 320; plane.roll = -0.3; plane.heading = 0.12;
  } else if (name === "flight") {
    state.phase = "flying";
    state.startedAt = state.clock - 47;
    const ring = state.rings[3];
    plane.x = ring.x - 60; plane.y = ring.y + 18; plane.z = ring.z - 620;
    plane.heading = 0.1; plane.roll = 0.34; plane.pitch = 0.05;
    plane.speed = 63; plane.throttle = 0.74; plane.verticalSpeed = 4.2;
    state.rings.forEach((r, i) => { if (i < 3) r.state = "threaded"; });
    state.nextRing = 3; state.threaded = 3; state.streak = 3; state.bestStreak = 3;
    state.score = 555; state.fuel = 78;
    updateTarget();
    say("Ring 3 threaded  +165", "#ffc93c", 60);
  } else if (name === "landing") {
    state.phase = "flying";
    state.startedAt = state.clock - 168;
    plane.x = 14; plane.y = 92; plane.z = COURSE.runwayZ - 640;
    plane.heading = -0.02; plane.roll = 0.06; plane.pitch = -0.07;
    plane.speed = 39; plane.throttle = 0.34; plane.verticalSpeed = -3.6;
    state.rings.forEach((r, i) => { r.state = i === 7 ? "missed" : "threaded"; });
    state.nextRing = state.rings.length; state.threaded = 11;
    state.bestStreak = 7; state.score = 1985; state.fuel = 34;
    updateTarget();
    say("Course complete — line up on the strip and land her gently", "#7fe0a4", 60);
  } else if (name === "end") {
    state.phase = "landed";
    state.startedAt = state.clock - 191;
    state.finishedAt = state.clock;
    plane.x = 4; plane.y = 33.2; plane.z = COURSE.runwayZ + 430;
    plane.speed = 0; plane.throttle = 0; plane.grounded = true;
    state.rings.forEach((r) => { r.state = "threaded"; });
    state.nextRing = state.rings.length; state.threaded = 12;
    state.bestStreak = 12; state.landingBonus = 812; state.score = 3017; state.fuel = 41;
    state.endReason = "Every ring threaded and a landing the parcels barely felt. The valley post salutes you.";
    updateTarget();
  }
}

resetRun();
const shot = new URLSearchParams(location.search).get("shot");
if (shot) {
  stageShot(shot);
  // A few warm-up frames so particles and pulses settle, then hold still.
  for (let i = 0; i < 30; i++) { state.clock += 1 / 30; renderer.drawScene(state, 1 / 30); }
  if (state.phase !== "title") drawHud(ctx, state);
  if (state.phase === "title") drawTitle(ctx, state);
  if (state.phase === "landed" || state.phase === "crashed") drawEnd(ctx, state);
  document.title = `shot:${shot} ready`;
} else {
  requestAnimationFrame(frame);
}
