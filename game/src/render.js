// The chase view: a software-projected valley drawn on a 2D canvas.
// The camera rides behind and above the plane; the whole world rolls a
// little against the bank so a turn feels like a turn, while the plane
// itself banks fully in frame, instruments lit on the HUD (hud.js).

import { COURSE, cloudAt, onRunway, riverCentreX, terrainHeight, treeAt } from "./world.js";

export const VIEW = { w: 1280, h: 720, focal: 780 };

const SKY_TOP = "#3d6fb4", SKY_MID = "#87b5dd", HORIZON = "#dcebf2";
const FOG = [205, 226, 238];

export class Renderer {
  constructor(ctx) {
    this.ctx = ctx;
    this.particles = [];
    this.time = 0;
  }

  // World point -> screen, or null when behind the camera.
  project(plane, x, y, z) {
    const dx = x - plane.x, dz = z - plane.z;
    const sin = Math.sin(-plane.heading), cos = Math.cos(-plane.heading);
    const camX = dx * cos - dz * sin;
    const camZ = dx * sin + dz * cos;
    if (camZ < 8) return null;
    const camY = plane.y + 17;
    const horizonY = VIEW.h * 0.46 + Math.sin(plane.pitch) * 300;
    return {
      x: VIEW.w / 2 + (camX / camZ) * VIEW.focal,
      y: horizonY - ((y - camY) / camZ) * VIEW.focal,
      depth: camZ,
      scale: VIEW.focal / camZ,
    };
  }

  drawScene(state, dt) {
    this.time += dt;
    const { ctx } = this;
    const plane = state.plane;
    this.currentPlane = plane;
    this.drawSky(plane);
    ctx.save();
    ctx.translate(VIEW.w / 2, VIEW.h * 0.46);
    ctx.rotate(-plane.roll * 0.52);
    ctx.translate(-VIEW.w / 2, -VIEW.h * 0.46);
    this.drawTerrain(plane);
    this.drawRunway(plane);
    this.drawTrees(plane);
    this.drawPlaneShadow(plane);
    this.drawRings(state);
    this.drawClouds(plane);
    this.drawParticles(dt);
    ctx.restore();
    this.drawPlane(state);
  }

  drawSky(plane) {
    const { ctx } = this;
    const horizonY = VIEW.h * 0.46 + Math.sin(plane.pitch) * 300;
    const grad = ctx.createLinearGradient(0, 0, 0, Math.max(horizonY, 60));
    grad.addColorStop(0, SKY_TOP);
    grad.addColorStop(0.62, SKY_MID);
    grad.addColorStop(1, HORIZON);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, VIEW.w, VIEW.h);
    // Late-afternoon sun, fixed over the western ridge.
    const sunX = VIEW.w * 0.78 - plane.heading * 420;
    const sunY = horizonY - 215;
    const glow = ctx.createRadialGradient(sunX, sunY, 8, sunX, sunY, 190);
    glow.addColorStop(0, "rgba(255,244,200,0.95)");
    glow.addColorStop(0.18, "rgba(255,226,150,0.55)");
    glow.addColorStop(1, "rgba(255,226,150,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(sunX - 200, sunY - 200, 400, 400);
    ctx.fillStyle = "#fff3cf";
    ctx.beginPath(); ctx.arc(sunX, sunY, 30, 0, Math.PI * 2); ctx.fill();
  }

  // Terrain as a projected heightfield grid in camera space, far rows first.
  drawTerrain(plane) {
    const { ctx } = this;
    const rows = [];
    for (let d = 55; d < 6800; d *= 1.16) rows.push(d);
    const cols = [];
    for (let l = -3400; l <= 3400; l += 200) cols.push(l);
    const sinH = Math.sin(plane.heading), cosH = Math.cos(plane.heading);
    const grid = rows.map((depth) => cols.map((lat) => {
      const wx = plane.x + lat * cosH + depth * sinH;
      const wz = plane.z - lat * sinH + depth * cosH;
      const h = terrainHeight(wx, wz);
      return { wx, wz, h, p: this.project(plane, wx, h, wz) };
    }));
    for (let r = rows.length - 2; r >= 0; r--) {
      for (let c = 0; c < cols.length - 1; c++) {
        const a = grid[r][c], b = grid[r][c + 1], d2 = grid[r + 1][c + 1], e = grid[r + 1][c];
        if (!a.p || !b.p || !d2.p || !e.p) continue;
        const hAvg = (a.h + b.h + d2.h + e.h) / 4;
        ctx.fillStyle = this.groundColour(a, hAvg, rows[r]);
        ctx.strokeStyle = ctx.fillStyle;
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(a.p.x, a.p.y); ctx.lineTo(b.p.x, b.p.y);
        ctx.lineTo(d2.p.x, d2.p.y); ctx.lineTo(e.p.x, e.p.y);
        ctx.closePath(); ctx.fill(); ctx.stroke();
      }
    }
  }

  groundColour(cell, h, depth) {
    let rgb;
    const riverDist = Math.abs(cell.wx - riverCentreX(cell.wz));
    if (h < 27 && riverDist < 62) rgb = [74, 138, 178];                    // the river
    else if (h > 540) rgb = [238, 242, 246];                              // snow caps
    else if (h > 330) rgb = [122, 116, 110];                              // bare rock
    else if (h > 190) rgb = [92, 118, 84];                                // pine slopes
    else if (h > 95) rgb = [116, 148, 88];                                // foothill pasture
    else {
      // Patchwork fields on the plain, one tone per surveyed square.
      const patch = Math.abs(Math.sin(Math.floor(cell.wx / 300) * 12.9898
        + Math.floor(cell.wz / 300) * 78.233)) % 1;
      rgb = patch < 0.34 ? [148, 178, 96] : patch < 0.62 ? [196, 186, 110]
        : patch < 0.85 ? [120, 164, 92] : [168, 150, 96];
    }
    // Simple slope shading from the cell's own height against its neighbour.
    const shade = 0.92 + Math.min(0.16, Math.max(-0.14, (cell.h - h) * 0.004));
    const fog = Math.min(0.6, depth / 6800 * 0.78);
    const mix = (v, f) => Math.round(v * shade * (1 - fog) + f * fog);
    return `rgb(${mix(rgb[0], FOG[0])},${mix(rgb[1], FOG[1])},${mix(rgb[2], FOG[2])})`;
  }

  drawRunway(plane) {
    const { ctx } = this;
    const z0 = COURSE.runwayZ, z1 = z0 + COURSE.runwayLength;
    if (plane.z > z1 + 400 || z0 - plane.z > 6500) return;
    const hw = COURSE.runwayHalfWidth;
    const corners = [[-hw, z0], [hw, z0], [hw, z1], [-hw, z1]]
      .map(([x, z]) => this.project(plane, x, terrainHeight(x, z) + 0.4, z));
    if (corners.some((p) => !p)) return;
    ctx.fillStyle = "#4c4f55";
    poly(ctx, corners); ctx.fill();
    // Threshold piano keys and the centreline, so the strip reads at distance.
    ctx.fillStyle = "#eef1f4";
    for (let i = -2; i <= 2; i++) {
      const a = this.project(plane, i * 9 - 2.6, 30.6, z0 + 14);
      const b = this.project(plane, i * 9 + 2.6, 30.6, z0 + 66);
      if (a && b) ctx.fillRect(a.x, b.y, Math.max(1.5, b.x - a.x), Math.max(1.5, a.y - b.y));
    }
    for (let z = z0 + 110; z < z1 - 60; z += 90) {
      const a = this.project(plane, -1.4, 30.6, z);
      const b = this.project(plane, 1.4, 30.6, z + 44);
      if (a && b) ctx.fillRect(a.x, b.y, Math.max(1, b.x - a.x), Math.max(1, a.y - b.y));
    }
    // Edge lights and a windsock: the airfield is awake and expecting you.
    for (let z = z0; z <= z1; z += 112) {
      for (const side of [-hw - 5, hw + 5]) {
        const p = this.project(plane, side, 31.6, z);
        if (!p) continue;
        ctx.fillStyle = "#ffd977";
        ctx.beginPath(); ctx.arc(p.x, p.y, Math.max(1.2, p.scale * 1.1), 0, Math.PI * 2); ctx.fill();
      }
    }
    const sockBase = this.project(plane, hw + 42, 30, z0 + 60);
    const sockTop = this.project(plane, hw + 42, 44, z0 + 60);
    if (sockBase && sockTop) {
      ctx.strokeStyle = "#d8dee6"; ctx.lineWidth = Math.max(1, sockBase.scale);
      ctx.beginPath(); ctx.moveTo(sockBase.x, sockBase.y); ctx.lineTo(sockTop.x, sockTop.y); ctx.stroke();
      ctx.fillStyle = "#e8763a";
      const flutter = Math.sin(this.time * 6) * sockTop.scale * 2;
      ctx.beginPath();
      ctx.moveTo(sockTop.x, sockTop.y);
      ctx.lineTo(sockTop.x + sockTop.scale * 13, sockTop.y + flutter);
      ctx.lineTo(sockTop.x, sockTop.y + sockTop.scale * 3.4);
      ctx.closePath(); ctx.fill();
    }
    // Two hangars and the beacon hut beside the strip.
    this.drawBuilding(plane, -hw - 95, z0 + 240, 62, 17, 90, "#8a5a44", "#5d3d2e");
    this.drawBuilding(plane, -hw - 95, z0 + 420, 52, 14, 70, "#7d8894", "#525c66");
    this.drawBuilding(plane, hw + 80, z0 + 150, 26, 10, 30, "#c8bfa8", "#8a7a5c");
  }

  drawBuilding(plane, x, z, w, h, len, wall, roof) {
    const { ctx } = this;
    const g = terrainHeight(x, z);
    const f1 = this.project(plane, x - w / 2, g, z);
    const f2 = this.project(plane, x + w / 2, g, z);
    const t1 = this.project(plane, x - w / 2, g + h, z);
    const t2 = this.project(plane, x + w / 2, g + h, z);
    const b2 = this.project(plane, x + w / 2, g + h, z + len);
    if (!f1 || !f2 || !t1 || !t2 || !b2) return;
    ctx.fillStyle = wall;
    poly(ctx, [f1, f2, t2, t1]); ctx.fill();
    ctx.fillStyle = roof;
    poly(ctx, [t1, t2, b2]); ctx.fill();
    ctx.fillStyle = "rgba(30,36,48,0.85)";
    const doorW = (f2.x - f1.x) * 0.55, doorH = (f1.y - t1.y) * 0.72;
    ctx.fillRect((f1.x + f2.x) / 2 - doorW / 2, f1.y - doorH, doorW, doorH);
  }

  drawTrees(plane) {
    const { ctx } = this;
    const step = 90;
    const iz0 = Math.floor((plane.z - 100) / step), iz1 = iz0 + 42;
    const ix0 = Math.floor((plane.x - 1500) / step);
    const drawn = [];
    for (let iz = iz1; iz >= iz0; iz--) {
      for (let ix = ix0; ix < ix0 + 34; ix++) {
        const tree = treeAt(ix, iz);
        if (!tree) continue;
        const p = this.project(plane, tree.x, tree.ground, tree.z);
        if (!p || p.depth > 3800) continue;
        drawn.push({ p, tree });
      }
    }
    for (const { p, tree } of drawn) {
      const s = tree.size * p.scale;
      if (s < 1.4) continue;
      ctx.fillStyle = tree.hue < 0.5 ? "#3d6b3a" : "#527a35";
      ctx.beginPath();
      ctx.moveTo(p.x, p.y - s * 1.7);
      ctx.lineTo(p.x - s * 0.55, p.y);
      ctx.lineTo(p.x + s * 0.55, p.y);
      ctx.closePath(); ctx.fill();
      ctx.fillStyle = "rgba(70,48,30,0.9)";
      ctx.fillRect(p.x - Math.max(0.6, s * 0.06), p.y - s * 0.22, Math.max(1.2, s * 0.12), s * 0.22);
    }
  }

  drawPlaneShadow(plane) {
    const ground = terrainHeight(plane.x, plane.z);
    const p = this.project(plane, plane.x, ground + 0.5, plane.z);
    if (!p) return;
    const height = Math.max(0, plane.y - ground);
    const alpha = Math.max(0, 0.34 - height / 900);
    if (alpha <= 0.01) return;
    const { ctx } = this;
    ctx.fillStyle = `rgba(20,30,24,${alpha})`;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y, 26 * p.scale * 3, 7 * p.scale * 3, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  drawRings(state) {
    const { ctx } = this;
    const plane = state.plane;
    const sorted = [...state.rings].sort((a, b) => b.z - a.z);
    for (const ring of sorted) {
      const p = this.project(plane, ring.x, ring.y, ring.z);
      if (!p || p.depth > 6200) continue;
      const r = ring.radius * p.scale;
      if (r < 2) continue;
      const isNext = state.nextRing === ring.index && state.phase === "flying";
      const pulse = isNext ? 1 + Math.sin(this.time * 4.2) * 0.045 : 1;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.scale(pulse, pulse);
      if (isNext) {
        ctx.shadowColor = "rgba(255,190,60,0.9)";
        ctx.shadowBlur = 26;
      }
      ctx.lineWidth = Math.max(2, r * 0.075);
      ctx.strokeStyle = ring.state === "threaded" ? "rgba(96,220,140,0.75)"
        : ring.state === "missed" ? "rgba(210,90,80,0.55)"
        : isNext ? "#ffc93c" : "rgba(255,214,110,0.8)";
      ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.lineWidth = Math.max(1, r * 0.028);
      ctx.strokeStyle = "rgba(255,255,255,0.85)";
      ctx.beginPath(); ctx.arc(0, 0, r * 0.9, 0, Math.PI * 2); ctx.stroke();
      // Lanterns around the rim, lit on the ring you owe a visit.
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2 + this.time * (isNext ? 0.7 : 0.08);
        ctx.fillStyle = isNext ? "#fff2c4" : "rgba(255,240,200,0.75)";
        ctx.beginPath();
        ctx.arc(Math.cos(a) * r, Math.sin(a) * r, Math.max(1.4, r * 0.045), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
      if (isNext && p.depth > 260) {
        ctx.fillStyle = "rgba(255,240,200,0.95)";
        ctx.font = `700 ${Math.max(13, Math.min(26, r * 0.34))}px sans-serif`;
        ctx.textAlign = "center";
        ctx.fillText(`${Math.round(p.depth)} m`, p.x, p.y - r - 12);
      }
    }
  }

  drawClouds(plane) {
    const { ctx } = this;
    const first = Math.max(0, Math.floor((plane.z - 400) / 620));
    for (let slot = first + 12; slot >= first; slot--) {
      const cloud = cloudAt(slot);
      const drift = (this.time * 4 + slot * 37) % 300;
      const p = this.project(plane, cloud.x + drift - 150, cloud.y, cloud.z);
      if (!p || p.depth > 7000) continue;
      const r = cloud.radius * p.scale;
      if (r < 6) continue;
      ctx.fillStyle = "rgba(255,255,255,0.82)";
      for (let i = 0; i < cloud.puffs; i++) {
        const off = (i - (cloud.puffs - 1) / 2) * r * 0.52;
        const wob = Math.sin(cloud.seed + i * 2.3) * r * 0.13;
        ctx.beginPath();
        ctx.ellipse(p.x + off, p.y + wob, r * (0.52 - Math.abs(i - 2) * 0.05), r * 0.3, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = "rgba(190,205,225,0.35)";
      ctx.beginPath();
      ctx.ellipse(p.x, p.y + r * 0.18, r * 1.15, r * 0.2, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  burst(x, y, z, colour, count = 26, speed = 26) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2, b = Math.random() * Math.PI - Math.PI / 2;
      this.particles.push({
        x, y, z,
        vx: Math.cos(a) * Math.cos(b) * speed * (0.4 + Math.random()),
        vy: Math.sin(b) * speed * (0.4 + Math.random()),
        vz: Math.sin(a) * Math.cos(b) * speed * 0.5,
        life: 0.9 + Math.random() * 0.7, age: 0, colour,
      });
    }
  }

  drawParticles(dt) {
    const { ctx } = this;
    this.particles = this.particles.filter((pt) => (pt.age += dt) < pt.life);
    // Particles need the plane to project; the caller stashes it per frame.
    const plane = this.currentPlane;
    if (!plane) return;
    for (const pt of this.particles) {
      pt.x += pt.vx * dt; pt.y += pt.vy * dt; pt.z += pt.vz * dt;
      pt.vy -= 9 * dt;
      const p = this.project(plane, pt.x, pt.y, pt.z);
      if (!p) continue;
      const fade = 1 - pt.age / pt.life;
      ctx.fillStyle = pt.colour.replace("A", String(fade * 0.9));
      ctx.beginPath();
      ctx.arc(p.x, p.y, Math.max(1.2, 3.2 * p.scale * fade), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // The courier herself, seen from just behind the tail: cream wings with
  // red tips, a parcel crate strapped aft, scarf streaming in the slipstream.
  drawPlane(state) {
    const { ctx } = this;
    const plane = state.plane;
    const bob = Math.sin(this.time * 7) * 1.6 * (plane.speed / 120);
    const cx = VIEW.w / 2, cy = VIEW.h * 0.66 + bob + plane.pitch * 46;
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(plane.roll * 0.92);
    const s = 1.34;
    ctx.scale(s, s);
    // Tailplane and fin.
    ctx.fillStyle = "#c33d2e";
    ctx.beginPath();
    ctx.moveTo(-58, 26); ctx.lineTo(58, 26); ctx.lineTo(44, 40); ctx.lineTo(-44, 40);
    ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-6, 30); ctx.lineTo(0, -34); ctx.lineTo(14, 28);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#f3e5c8";
    ctx.beginPath(); ctx.arc(3, -6, 7, 0, Math.PI * 2); ctx.fill();
    // Main wing, one piece across, red tips, ailerons deflecting with roll.
    const flex = Math.sin(this.time * 9) * 1.4;
    ctx.fillStyle = "#f3e5c8";
    ctx.beginPath();
    ctx.moveTo(-172, -8 + flex); ctx.lineTo(-40, -18); ctx.lineTo(40, -18); ctx.lineTo(172, -8 - flex);
    ctx.lineTo(164, 10 - flex); ctx.lineTo(38, 3); ctx.lineTo(-38, 3); ctx.lineTo(-164, 10 + flex);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#c33d2e";
    ctx.fillRect(-172, -8 + flex, 32, 16);
    ctx.fillRect(140, -8 - flex, 32, 16);
    ctx.fillStyle = "rgba(120,90,50,0.55)";
    ctx.fillRect(-150, 2 + flex * 0.6, 74, 3.4);
    ctx.fillRect(76, 2 - flex * 0.6, 74, 3.4);
    // Fuselage tapering to the tail, parcel crate and cockpit glass.
    const body = ctx.createLinearGradient(0, -26, 0, 44);
    body.addColorStop(0, "#e8d9b8"); body.addColorStop(0.55, "#cbb489");
    body.addColorStop(1, "#9a7d54");
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(-24, -22);
    ctx.quadraticCurveTo(0, -34, 24, -22);
    ctx.quadraticCurveTo(30, 16, 10, 40);
    ctx.lineTo(-10, 40);
    ctx.quadraticCurveTo(-30, 16, -24, -22);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#8a5a34";
    ctx.fillRect(-15, 14, 30, 22);
    ctx.strokeStyle = "#5d3d20"; ctx.lineWidth = 2;
    ctx.strokeRect(-15, 14, 30, 22);
    ctx.beginPath(); ctx.moveTo(-15, 25); ctx.lineTo(15, 25); ctx.stroke();
    ctx.fillStyle = "#bfe3f2";
    ctx.beginPath(); ctx.ellipse(0, -14, 15, 11, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.75)";
    ctx.beginPath(); ctx.ellipse(-5, -18, 6, 4, -0.5, 0, Math.PI * 2); ctx.fill();
    // Pilot's head and the famous scarf.
    ctx.fillStyle = "#7a4a2b";
    ctx.beginPath(); ctx.arc(0, -13, 7.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "#2e7f86"; ctx.lineWidth = 5; ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(4, -8);
    ctx.quadraticCurveTo(18 + Math.sin(this.time * 11) * 4, 0, 26 + Math.sin(this.time * 13) * 6, 14);
    ctx.stroke();
    // Propeller blur peeking past the cowling — from behind, mostly the
    // spinning tips show either side of the nose.
    const propR = 40 + plane.throttle * 7;
    ctx.fillStyle = `rgba(40,42,52,${0.07 + plane.throttle * 0.09})`;
    ctx.beginPath(); ctx.ellipse(0, -30, propR, propR * 0.9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(40,42,52,0.28)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(0, -30, propR, propR * 0.9, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.fillStyle = "#c33d2e";
    ctx.beginPath(); ctx.arc(0, -30, 5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

function poly(ctx, points) {
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) ctx.lineTo(points[i].x, points[i].y);
  ctx.closePath();
}

export { onRunway };
