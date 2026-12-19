// The valley the courier flies: a river plain between two ridges, a course of
// golden rings strung down it, and a grass-strip runway at the far end.
// Everything is a pure function of (x, z) so the world needs no stored map:
// z grows along the course, x is metres east of the valley centre line,
// heights are metres above sea level.

export const COURSE = {
  startZ: 0,
  ringCount: 12,
  firstRingZ: 900,
  ringSpacing: 780,
  runwayZ: 900 + 12 * 780 + 700, // a clear run after the last ring
  runwayLength: 900,
  runwayHalfWidth: 26,
  valleyHalfWidth: 2300,
};

// Small deterministic hash noise: same valley every flight, no seed file.
function hash(ix, iz) {
  let h = (ix * 374761393 + iz * 668265263) | 0;
  h = (h ^ (h >> 13)) | 0;
  h = Math.imul(h, 1274126177);
  return ((h ^ (h >> 16)) >>> 0) / 4294967295;
}

function smoothNoise(x, z, cell) {
  const ix = Math.floor(x / cell), iz = Math.floor(z / cell);
  const fx = x / cell - ix, fz = z / cell - iz;
  const sx = fx * fx * (3 - 2 * fx), sz = fz * fz * (3 - 2 * fz);
  const a = hash(ix, iz), b = hash(ix + 1, iz);
  const c = hash(ix, iz + 1), d = hash(ix + 1, iz + 1);
  return a + (b - a) * sx + (c - a) * sz + (a - b - c + d) * sx * sz;
}

// The river wanders down the valley floor; fields and the strip sit beside it.
export function riverCentreX(z) {
  return Math.sin(z * 0.00042) * 320 + Math.sin(z * 0.00113 + 1.7) * 130;
}

// Terrain height. Flat farmland near the river, foothills, then steep ridges
// on both sides so straying wide is its own punishment. The runway bench is
// flattened so a landing there is about flying, not about the ground.
export function terrainHeight(x, z) {
  const side = Math.abs(x) / COURSE.valleyHalfWidth; // 0 centre, 1 ridge crest
  const ridge = Math.pow(Math.max(0, side - 0.34) / 0.66, 2.3) * 520
    * (0.72 + smoothNoise(x, z, 850) * 0.55);
  const hills = smoothNoise(x, z, 640) * 90 * Math.min(1, side * 2.2)
    + smoothNoise(x + 5000, z, 210) * 26;
  const plain = 24 + smoothNoise(x, z + 9000, 900) * 10;
  let h = plain + hills + ridge;
  // Carve the river channel a few metres below the plain.
  const riverDist = Math.abs(x - riverCentreX(z));
  if (riverDist < 90) h = Math.min(h, 19 + (riverDist / 90) * 7);
  // Flatten the airfield bench around the runway.
  const bench = benchBlend(x, z);
  if (bench > 0) h = h * (1 - bench) + AIRFIELD_HEIGHT * bench;
  return h;
}

export const AIRFIELD_HEIGHT = 30;

function benchBlend(x, z) {
  const dz = Math.max(0, COURSE.runwayZ - 420 - z, z - (COURSE.runwayZ + COURSE.runwayLength + 260));
  const dx = Math.max(0, Math.abs(x) - 190);
  const d = Math.hypot(dx, dz);
  if (d >= 420) return 0;
  const t = 1 - d / 420;
  return t * t * (3 - 2 * t);
}

export function onRunway(x, z) {
  return Math.abs(x) <= COURSE.runwayHalfWidth
    && z >= COURSE.runwayZ && z <= COURSE.runwayZ + COURSE.runwayLength;
}

// The ring course: a lazy S down the valley, climbing and diving, each ring
// wide enough to thread at cruise and small enough to miss when sloppy.
export function ringAt(index) {
  const z = COURSE.firstRingZ + index * COURSE.ringSpacing;
  const sway = Math.sin(index * 1.35) * 430 + Math.sin(index * 0.6 + 0.8) * 160;
  const lift = 240 + Math.sin(index * 0.95 + 0.4) * 120 + (index % 3) * 34;
  return { index, x: sway, y: lift, z, radius: 62 };
}

export function allRings() {
  return Array.from({ length: COURSE.ringCount }, (_, i) => ringAt(i));
}

// Puffball clouds parked over the valley, regenerated from their slot index
// so the renderer can ask for the ones near the plane without a big array.
export function cloudAt(slot) {
  const r1 = hash(slot, 7717), r2 = hash(slot, 3313), r3 = hash(slot, 9901);
  return {
    x: (r1 - 0.5) * 2600,
    y: 520 + r2 * 320,
    z: slot * 620 + r3 * 420,
    radius: 120 + r2 * 170,
    puffs: 5 + Math.floor(r3 * 4),
    seed: slot * 17 + 3,
  };
}

// A tree is wherever the hash says one stands on low, dry ground.
export function treeAt(ix, iz) {
  if (hash(ix, iz * 3 + 11) < 0.62) return null;
  const x = ix * 90 + hash(ix, iz) * 60 - 30;
  const z = iz * 90 + hash(iz, ix) * 60 - 30;
  const h = terrainHeight(x, z);
  if (h > 190 || Math.abs(x - riverCentreX(z)) < 70) return null;
  if (benchBlend(x, z) > 0.05) return null;
  return { x, z, ground: h, size: 13 + hash(ix * 7, iz) * 12, hue: hash(ix, iz * 5) };
}
