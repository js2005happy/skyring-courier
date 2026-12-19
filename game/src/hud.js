// Instruments and screens. The HUD keeps the three numbers a pilot actually
// flies by — altitude, speed, heading — big and lit at all times, with an
// attitude ball, throttle and fuel in the panel below, and one clear arrow
// to whatever the courier owes next: a ring, then the runway.

import { LIMITS, wrapAngle } from "./flight.js";
import { VIEW } from "./render.js";

const INK = "#eaf3ff";
const DIM = "rgba(190,212,238,0.75)";
const AMBER = "#ffc93c";
const PANEL = "rgba(13,22,38,0.72)";

export function drawHud(ctx, state) {
  const plane = state.plane;
  drawCompass(ctx, plane);
  drawTape(ctx, 26, "ALT", Math.round(plane.y), "m", plane.y, 50, "#7fd4a8");
  drawTape(ctx, VIEW.w - 118, "SPEED", Math.round(plane.speed * 3.6), "km/h",
    plane.speed * 3.6, 40, plane.speed < LIMITS.stallSpeed + 6 ? "#ff7a6b" : "#8fc7ff");
  drawPanel(ctx, state);
  drawTargetArrow(ctx, state);
  if (state.phase === "flying" && plane.speed < LIMITS.stallSpeed + 4 && !plane.grounded) {
    banner(ctx, "STALL — nose down, add power", "#ff7a6b", 150);
  }
  if (state.message && state.messageUntil > state.clock) {
    banner(ctx, state.message, state.messageColour || AMBER, 196);
  }
}

function panelBox(ctx, x, y, w, h, r = 12) {
  ctx.fillStyle = PANEL;
  ctx.strokeStyle = "rgba(150,185,225,0.4)";
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill(); ctx.stroke();
}

function drawCompass(ctx, plane) {
  const w = 460, x = VIEW.w / 2 - w / 2, y = 18;
  panelBox(ctx, x, y, w, 52);
  const headingDeg = ((plane.heading * 180 / Math.PI) % 360 + 360) % 360;
  ctx.save();
  ctx.beginPath(); ctx.rect(x + 8, y + 4, w - 16, 44); ctx.clip();
  ctx.textAlign = "center";
  for (let d = -70; d <= 70; d += 5) {
    const deg = Math.round((headingDeg + d) / 5) * 5;
    const px = VIEW.w / 2 + (deg - headingDeg) * 3.1;
    const norm = ((deg % 360) + 360) % 360;
    const major = norm % 30 === 0;
    ctx.strokeStyle = major ? INK : DIM;
    ctx.lineWidth = major ? 2 : 1;
    ctx.beginPath();
    ctx.moveTo(px, y + 36); ctx.lineTo(px, y + (major ? 22 : 29));
    ctx.stroke();
    if (major) {
      const label = { 0: "N", 90: "E", 180: "S", 270: "W" }[norm] ?? String(norm / 10).padStart(2, "0");
      ctx.fillStyle = norm === 0 ? AMBER : INK;
      ctx.font = "700 15px sans-serif";
      ctx.fillText(label, px, y + 18);
    }
  }
  ctx.restore();
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(VIEW.w / 2 - 8, y + 52); ctx.lineTo(VIEW.w / 2 + 8, y + 52); ctx.lineTo(VIEW.w / 2, y + 40);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = INK;
  ctx.font = "800 19px sans-serif";
  ctx.textAlign = "left";
  ctx.fillText(`HDG ${String(Math.round(headingDeg)).padStart(3, "0")}°`, x + w + 14, y + 34);
}

function drawTape(ctx, x, label, value, unit, raw, step, colour) {
  const y = 120, h = 300, w = 92;
  panelBox(ctx, x, y, w, h);
  ctx.save();
  ctx.beginPath(); ctx.rect(x + 4, y + 34, w - 8, h - 72); ctx.clip();
  ctx.textAlign = "right";
  const base = Math.round(raw / step) * step;
  for (let v = base - step * 5; v <= base + step * 5; v += step) {
    if (v < 0) continue;
    const py = y + h / 2 - (v - raw) * (120 / step);
    ctx.strokeStyle = DIM; ctx.lineWidth = 1.4;
    ctx.beginPath(); ctx.moveTo(x + w - 26, py); ctx.lineTo(x + w - 12, py); ctx.stroke();
    ctx.fillStyle = DIM; ctx.font = "600 13px sans-serif";
    ctx.fillText(String(v), x + w - 31, py + 4);
  }
  ctx.restore();
  ctx.fillStyle = "rgba(255,201,60,0.16)";
  ctx.fillRect(x + 4, y + h / 2 - 21, w - 8, 42);
  ctx.strokeStyle = AMBER; ctx.lineWidth = 1.6;
  ctx.strokeRect(x + 4, y + h / 2 - 21, w - 8, 42);
  ctx.fillStyle = colour;
  ctx.font = "800 25px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(String(value), x + w / 2, y + h / 2 + 9);
  ctx.fillStyle = DIM; ctx.font = "700 12px sans-serif";
  ctx.fillText(label, x + w / 2, y + 22);
  ctx.fillText(unit, x + w / 2, y + h - 14);
}

function drawPanel(ctx, state) {
  const plane = state.plane;
  const y = VIEW.h - 118, h = 100;
  panelBox(ctx, 26, y, 300, h);
  drawAttitude(ctx, 92, y + h / 2, 40, plane);
  ctx.textAlign = "left";
  ctx.fillStyle = DIM; ctx.font = "700 12px sans-serif";
  ctx.fillText("THROTTLE", 152, y + 30);
  ctx.fillText("FUEL", 152, y + 66);
  gauge(ctx, 152, y + 38, 150, plane.throttle, AMBER);
  const fuelFrac = Math.max(0, state.fuel / state.fuelMax);
  gauge(ctx, 152, y + 74, 150, fuelFrac, fuelFrac < 0.22 ? "#ff7a6b" : "#7fd4a8");

  panelBox(ctx, VIEW.w - 326, y, 300, h);
  ctx.fillStyle = DIM; ctx.font = "700 12px sans-serif";
  ctx.fillText("RINGS", VIEW.w - 302, y + 30);
  ctx.fillText("SCORE", VIEW.w - 190, y + 30);
  ctx.fillText("TIME", VIEW.w - 302, y + 72);
  ctx.fillText("CLIMB", VIEW.w - 190, y + 72);
  ctx.fillStyle = INK; ctx.font = "800 24px sans-serif";
  ctx.fillText(`${state.threaded}/${state.rings.length}`, VIEW.w - 302, y + 56);
  ctx.fillText(String(state.score), VIEW.w - 190, y + 56);
  ctx.font = "800 20px sans-serif";
  ctx.fillText(formatTime(state.clock - state.startedAt), VIEW.w - 302, y + 94);
  const climb = plane.verticalSpeed;
  ctx.fillStyle = climb >= 0 ? "#7fd4a8" : "#ffb27a";
  ctx.fillText(`${climb >= 0 ? "+" : ""}${climb.toFixed(1)} m/s`, VIEW.w - 190, y + 94);

  // Ring pips across the bottom centre: the whole course at a glance.
  const pipY = VIEW.h - 34;
  state.rings.forEach((ring, i) => {
    const px = VIEW.w / 2 + (i - (state.rings.length - 1) / 2) * 34;
    ctx.beginPath(); ctx.arc(px, pipY, 10, 0, Math.PI * 2);
    ctx.fillStyle = ring.state === "threaded" ? "#57d98a"
      : ring.state === "missed" ? "#c05044"
      : i === state.nextRing ? AMBER : "rgba(190,212,238,0.35)";
    ctx.fill();
    ctx.fillStyle = "#12203a"; ctx.font = "800 11px sans-serif"; ctx.textAlign = "center";
    ctx.fillText(String(i + 1), px, pipY + 4);
  });
}

function gauge(ctx, x, y, w, frac, colour) {
  ctx.fillStyle = "rgba(255,255,255,0.14)";
  ctx.beginPath(); ctx.roundRect(x, y, w, 11, 5); ctx.fill();
  ctx.fillStyle = colour;
  ctx.beginPath(); ctx.roundRect(x, y, Math.max(8, w * Math.min(1, frac)), 11, 5); ctx.fill();
}

function drawAttitude(ctx, cx, cy, r, plane) {
  ctx.save();
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.clip();
  ctx.translate(cx, cy);
  ctx.rotate(-plane.roll);
  const pitchPx = plane.pitch * r * 1.15;
  ctx.fillStyle = "#4a86c4";
  ctx.fillRect(-r * 1.6, -r * 1.6 + pitchPx, r * 3.2, r * 1.6);
  ctx.fillStyle = "#8a6a44";
  ctx.fillRect(-r * 1.6, pitchPx, r * 3.2, r * 1.6);
  ctx.strokeStyle = "#fff"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-r * 1.6, pitchPx); ctx.lineTo(r * 1.6, pitchPx); ctx.stroke();
  ctx.restore();
  ctx.strokeStyle = "rgba(220,235,255,0.7)"; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = AMBER; ctx.lineWidth = 3.4; ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(cx - 24, cy); ctx.lineTo(cx - 8, cy); ctx.lineTo(cx, cy + 6);
  ctx.lineTo(cx + 8, cy); ctx.lineTo(cx + 24, cy);
  ctx.stroke();
}

function drawTargetArrow(ctx, state) {
  if (state.phase !== "flying") return;
  const target = state.target;
  if (!target) return;
  const plane = state.plane;
  const bearing = Math.atan2(target.x - plane.x, target.z - plane.z);
  const rel = wrapAngle(bearing - plane.heading);
  const dist = Math.hypot(target.x - plane.x, target.z - plane.z);
  const cx = VIEW.w / 2, cy = 128;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rel);
  ctx.fillStyle = AMBER;
  ctx.beginPath();
  ctx.moveTo(0, -17); ctx.lineTo(10, 8); ctx.lineTo(0, 2); ctx.lineTo(-10, 8);
  ctx.closePath(); ctx.fill();
  ctx.restore();
  ctx.fillStyle = INK; ctx.font = "700 14px sans-serif"; ctx.textAlign = "center";
  ctx.fillText(`${target.label} · ${dist >= 1000 ? (dist / 1000).toFixed(1) + " km" : Math.round(dist) + " m"}`,
    cx, cy + 34);
}

function banner(ctx, text, colour, y) {
  ctx.font = "800 27px sans-serif";
  const w = ctx.measureText(text).width + 44;
  panelBox(ctx, VIEW.w / 2 - w / 2, y - 32, w, 46, 23);
  ctx.fillStyle = colour;
  ctx.textAlign = "center";
  ctx.fillText(text, VIEW.w / 2, y);
}

export function formatTime(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

// ---- full screens -------------------------------------------------------

export function drawTitle(ctx, state) {
  ctx.fillStyle = "rgba(10,18,34,0.42)";
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.textAlign = "center";
  ctx.fillStyle = AMBER; ctx.font = "800 21px sans-serif";
  ctx.fillText("✦  THE VALLEY POST  ✦", VIEW.w / 2, 128);
  ctx.fillStyle = "#ffffff"; ctx.font = "900 92px Georgia, serif";
  ctx.shadowColor = "rgba(0,0,0,0.45)"; ctx.shadowBlur = 18; ctx.shadowOffsetY = 4;
  ctx.fillText("Skyring Courier", VIEW.w / 2, 222);
  ctx.shadowBlur = 0; ctx.shadowOffsetY = 0;
  ctx.fillStyle = INK; ctx.font = "500 23px sans-serif";
  ctx.fillText("Thread twelve golden rings down the valley, then put her down on the strip.", VIEW.w / 2, 272);
  const lines = [
    ["↑ ↓  or  W S", "pitch — climb and dive"],
    ["← →  or  A D", "bank — banking is what turns her"],
    ["mouse", "steer by pointing; wheel works the throttle"],
    ["E / Q", "throttle up / down  ·  P pause  ·  M mute"],
  ];
  ctx.font = "600 19px sans-serif";
  lines.forEach(([key, what], i) => {
    const y = 352 + i * 36;
    ctx.fillStyle = AMBER; ctx.textAlign = "right";
    ctx.fillText(key, VIEW.w / 2 - 18, y);
    ctx.fillStyle = INK; ctx.textAlign = "left";
    ctx.fillText(what, VIEW.w / 2 + 18, y);
  });
  const pulse = 0.72 + Math.sin(state.clock * 3.4) * 0.28;
  ctx.textAlign = "center";
  ctx.fillStyle = `rgba(255,201,60,${pulse})`;
  ctx.font = "800 27px sans-serif";
  ctx.fillText("Press ENTER to take off", VIEW.w / 2, 566);
  if (state.best) {
    ctx.fillStyle = DIM; ctx.font = "600 17px sans-serif";
    ctx.fillText(`Best delivery so far: ${state.best} points`, VIEW.w / 2, 606);
  }
}

export function drawEnd(ctx, state) {
  ctx.fillStyle = "rgba(10,18,34,0.55)";
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.textAlign = "center";
  const won = state.phase === "landed";
  ctx.fillStyle = won ? "#7fe0a4" : "#ff9a8a";
  ctx.font = "900 64px Georgia, serif";
  ctx.fillText(won ? "Delivered!" : "Down in the valley", VIEW.w / 2, 196);
  ctx.fillStyle = INK; ctx.font = "500 22px sans-serif";
  wrapText(ctx, state.endReason, VIEW.w / 2, 252, 760, 30);
  const rows = [
    ["Rings threaded", `${state.threaded} of ${state.rings.length}`],
    ["Best streak", String(state.bestStreak)],
    ["Flight time", formatTime(state.finishedAt - state.startedAt)],
    ["Landing bonus", won ? String(state.landingBonus) : "—"],
    ["Final score", String(state.score)],
  ];
  rows.forEach(([label, value], i) => {
    const y = 348 + i * 42;
    ctx.fillStyle = DIM; ctx.font = "600 20px sans-serif"; ctx.textAlign = "right";
    ctx.fillText(label, VIEW.w / 2 - 24, y);
    ctx.fillStyle = i === rows.length - 1 ? AMBER : INK;
    ctx.font = i === rows.length - 1 ? "900 30px sans-serif" : "800 22px sans-serif";
    ctx.textAlign = "left";
    ctx.fillText(value, VIEW.w / 2 + 24, y);
  });
  ctx.textAlign = "center";
  ctx.fillStyle = AMBER; ctx.font = "800 25px sans-serif";
  ctx.fillText("Press ENTER to fly again", VIEW.w / 2, 606);
}

export function drawPaused(ctx) {
  ctx.fillStyle = "rgba(10,18,34,0.5)";
  ctx.fillRect(0, 0, VIEW.w, VIEW.h);
  ctx.textAlign = "center";
  ctx.fillStyle = "#fff"; ctx.font = "900 58px Georgia, serif";
  ctx.fillText("Holding pattern", VIEW.w / 2, 320);
  ctx.fillStyle = INK; ctx.font = "600 21px sans-serif";
  ctx.fillText("P or ENTER to resume · R to restart the delivery", VIEW.w / 2, 374);
}

function wrapText(ctx, text, cx, y, maxWidth, lineHeight) {
  const words = text.split(" ");
  let line = "", yy = y;
  for (const word of words) {
    if (ctx.measureText(line + " " + word).width > maxWidth && line) {
      ctx.fillText(line, cx, yy);
      line = word; yy += lineHeight;
    } else line = line ? line + " " + word : word;
  }
  if (line) ctx.fillText(line, cx, yy);
}
